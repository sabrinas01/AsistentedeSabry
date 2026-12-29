/**
 * Web Push nativo (VAPID + RFC 8291 aes128gcm) en Cloudflare Workers usando Web Crypto API.
 * Permite enviar notificaciones a Android PWA incluso con la app y navegador cerrados.
 */

import { sincronizarModulo } from "./notion_sync.js";
import { debeRecordarRegistro, INICIO_MIN, UMBRAL_MIN } from "./registro_pendiente.js";
import { evaluarAreasPendientesWorker } from "./ai_assistant.js";

function toB64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64Url(str) {
  const norm = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 ? "=".repeat(4 - (norm.length % 4)) : "";
  const bin = atob(norm + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function obtenerVapidKeys(env) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK) {
    return {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateJwk: typeof env.VAPID_PRIVATE_JWK === "string" ? JSON.parse(env.VAPID_PRIVATE_JWK) : env.VAPID_PRIVATE_JWK,
    };
  }
  const raw = await env.ASISTENTE_KV.get("push:vapid_keys");
  if (raw) return JSON.parse(raw);

  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const keys = { publicKey: toB64Url(pubRaw), privateJwk: privJwk };
  await env.ASISTENTE_KV.put("push:vapid_keys", JSON.stringify(keys));
  return keys;
}

async function crearVapidAuthHeader(endpoint, keys, subject = "mailto:asistente@sabry.app") {
  const url = new URL(endpoint);
  const aud = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const enc = new TextEncoder();
  const headerB64 = toB64Url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const bodyB64 = toB64Url(enc.encode(JSON.stringify({ aud, exp, sub: subject })));
  const unsigned = `${headerB64}.${bodyB64}`;

  const privKey = await crypto.subtle.importKey(
    "jwk",
    keys.privateJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privKey, enc.encode(unsigned));
  const jwt = `${unsigned}.${toB64Url(new Uint8Array(sigBuf))}`;
  return `vapid t=${jwt}, k=${keys.publicKey}`;
}

async function hkdfSha256(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, { name: "HKDF" }, false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/**
 * Cifra un payload JSON según RFC 8291 (aes128gcm) para Web Push.
 */
async function cifrarWebPushPayload(subscription, payloadObj) {
  const enc = new TextEncoder();
  const plaintext = enc.encode(JSON.stringify(payloadObj));
  const uaPublicBytes = fromB64Url(subscription.keys.p256dh);
  const authSecret = fromB64Url(subscription.keys.auth);

  const asKeyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", asKeyPair.publicKey));
  const uaPublicKey = await crypto.subtle.importKey("raw", uaPublicBytes, { name: "ECDH", namedCurve: "P-256" }, false, []);

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaPublicKey }, asKeyPair.privateKey, 256)
  );

  const keyInfo = concatBytes(enc.encode("WebPush: info\0"), uaPublicBytes, asPublicBytes);
  const ikm = await hkdfSha256(authSecret, ecdhSecret, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdfSha256(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdfSha256(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const paddedPlaintext = concatBytes(plaintext, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, paddedPlaintext));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const header = concatBytes(salt, rs, new Uint8Array([asPublicBytes.length]), asPublicBytes);
  return concatBytes(header, ciphertext);
}

export async function enviarWebPush(env, subscription, payloadObj, fetchFn = fetch) {
  if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
    return { ok: false, status: 400, error: "Suscripción Web Push incompleta." };
  }
  const keys = await obtenerVapidKeys(env);
  const authHeader = await crearVapidAuthHeader(subscription.endpoint, keys);
  const bodyBytes = await cifrarWebPushPayload(subscription, payloadObj);

  const resp = await fetchFn(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      TTL: "86400",
      Urgency: "normal",
    },
    body: bodyBytes,
  });

  if (resp.status === 201 || resp.status === 200 || resp.status === 202) {
    return { ok: true, status: resp.status };
  }
  return { ok: false, status: resp.status, expired: resp.status === 404 || resp.status === 410 };
}

export async function handleGetVapidPublicKey(env) {
  const keys = await obtenerVapidKeys(env);
  return { status: 200, data: { ok: true, publicKey: keys.publicKey } };
}

export async function handlePushSubscribe(request, env, session) {
  const body = await request.json().catch(() => ({}));
  const sub = body.subscription;
  if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return { status: 400, data: { ok: false, error: "Suscripción Web Push inválida." } };
  }

  const key = `push:subs:${session.email}`;
  const raw = await env.ASISTENTE_KV.get(key);
  const lista = raw ? JSON.parse(raw) : [];
  const filtered = lista.filter((item) => item.deviceId !== session.deviceId && item.subscription?.endpoint !== sub.endpoint);
  filtered.push({
    deviceId: session.deviceId,
    deviceName: body.deviceName || "Android PWA",
    subscription: sub,
    updatedAt: new Date().toISOString(),
  });
  await env.ASISTENTE_KV.put(key, JSON.stringify(filtered));

  if (body.prefs && typeof body.prefs === "object") {
    await env.ASISTENTE_KV.put(`push:prefs:${session.email}`, JSON.stringify(body.prefs));
  }
  return { status: 200, data: { ok: true, count: filtered.length } };
}

export async function handlePushUnsubscribe(env, session) {
  const key = `push:subs:${session.email}`;
  const raw = await env.ASISTENTE_KV.get(key);
  const lista = raw ? JSON.parse(raw) : [];
  const next = lista.filter((item) => item.deviceId !== session.deviceId);
  await env.ASISTENTE_KV.put(key, JSON.stringify(next));
  return { status: 200, data: { ok: true, count: next.length } };
}

export async function handlePushPrefs(request, env, session) {
  const body = await request.json().catch(() => ({}));
  if (!body.prefs || typeof body.prefs !== "object") {
    return { status: 400, data: { ok: false, error: "Faltan preferencias válidas." } };
  }
  await env.ASISTENTE_KV.put(`push:prefs:${session.email}`, JSON.stringify(body.prefs));
  return { status: 200, data: { ok: true } };
}

export async function handlePushTest(env, session, fetchFn = fetch) {
  const key = `push:subs:${session.email}`;
  const raw = await env.ASISTENTE_KV.get(key);
  const lista = raw ? JSON.parse(raw) : [];
  if (lista.length === 0) {
    return { status: 400, data: { ok: false, error: "No hay dispositivos suscriptos aún. Activá el interruptor primero." } };
  }

  const target = lista.find((x) => x.deviceId === session.deviceId) || lista[0];
  const res = await enviarWebPush(env, target.subscription, {
    title: "🔔 Prueba de Notificación Somática",
    body: "¡Todo listo! Vas a recibir alertas en este dispositivo incluso con la app cerrada.",
    tag: "asistente-push-test",
    cat: "Biológicas",
    url: "./inicio.html?abrir=notificaciones",
  }, fetchFn);

  if (!res.ok) {
    return { status: 502, data: { ok: false, error: `El servicio Push respondió HTTP ${res.status}.` } };
  }
  return { status: 200, data: { ok: true } };
}

function ahoraArgentina(now = new Date()) {
  const artMs = now.getTime() - 3 * 3600 * 1000;
  const d = new Date(artMs);
  const p = (n) => String(n).padStart(2, "0");
  const iso = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  const min = d.getUTCHours() * 60 + d.getUTCMinutes();
  return { iso, min };
}

function evaluarSinPausaWorker(bloques) {
  const validos = (bloques || [])
    .filter((b) => Number.isFinite(Number(b.inicio_min)) && Number.isFinite(Number(b.fin_min)))
    .map((b) => {
      const t = `${b.titulo || ""} ${b.origen || ""}`.toLowerCase();
      const esPausa = t.includes("pausa") || t.includes("descanso") || t.includes("dormir") || t.includes("almuerzo") || t.includes("cena") || t.includes("ocio") || t.includes("libre");
      return { ini: Number(b.inicio_min), fin: Number(b.fin_min), esPausa };
    })
    .filter((b) => b.fin > b.ini)
    .sort((a, b) => (a.ini - b.ini) || (a.esPausa ? -1 : 1));

  let streak = 0;
  let tramoIni = null;
  let tramoFin = null;
  let cursor = 0;
  let max = 0;
  let bestIni = null;
  let bestFin = null;

  for (const b of validos) {
    if (b.esPausa) {
      streak = 0; tramoIni = null; tramoFin = null; cursor = Math.max(cursor, b.fin);
      continue;
    }
    const effIni = Math.max(b.ini, cursor);
    if (b.fin > effIni) {
      streak += b.fin - effIni;
      if (tramoIni === null) tramoIni = b.ini;
      tramoFin = Math.max(tramoFin || 0, b.fin);
      cursor = Math.max(cursor, b.fin);
      if (streak > max) { max = streak; bestIni = tramoIni; bestFin = tramoFin; }
    }
  }
  return { alerta: max >= 120, maxContinuoMin: max, tramoInicioMin: bestIni, tramoFinMin: bestFin };
}

function fmtMin(m) {
  const v = Math.max(0, Math.min(1440, Math.round(Number(m) || 0)));
  if (v === 1440) return "00:00";
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}

export async function ejecutarCronNotificaciones(env, fetchFn = fetch, now = new Date()) {
  const email = String(env.ALLOWED_EMAIL || "").trim().toLowerCase();
  if (!email) return;

  const subsRaw = await env.ASISTENTE_KV.get(`push:subs:${email}`);
  const subs = subsRaw ? JSON.parse(subsRaw) : [];
  if (subs.length === 0) return;

  const prefsRaw = await env.ASISTENTE_KV.get(`push:prefs:${email}`);
  const prefs = prefsRaw ? JSON.parse(prefsRaw) : {
    blindajeNocturno: true, focoProfundo: false, sobrecargaVFC: true,
    transicionHormonal: true, proteccionLutea: true, hidratacion: true, tensionCervical: true, loteCompasivo: true,
  };

  const { iso: hoyIso, min: ahoraMin } = ahoraArgentina(now);
  // Blindaje Nocturno (01:30–06:00 AM ART)
  if (prefs.blindajeNocturno !== false && ahoraMin >= 90 && ahoraMin < 360) return;

  const sentKey = `push:sent:${email}:${hoyIso}`;
  const sentRaw = await env.ASISTENTE_KV.get(sentKey);
  const sent = sentRaw ? JSON.parse(sentRaw) : {};
  const mensajes = [];

  // 1. Alerta >= 2h sin pausa en planificador (Biológicas)
  if (prefs.sobrecargaVFC !== false) {
    try {
      const plan = await sincronizarModulo(env, "planificador", fetchFn);
      const bloquesHoy = (plan?.data?.inicioTimeBlocks || []).filter((b) => b.fecha === hoyIso);
      const res = evaluarSinPausaWorker(bloquesHoy);
      if (res.alerta) {
        const firma = `pausa:${res.maxContinuoMin}:${res.tramoFinMin}`;
        if (!sent[firma]) {
          sent[firma] = true;
          mensajes.push({
            title: "2h+ continuas sin pausa detectadas",
            body: `Tramo ${fmtMin(res.tramoInicioMin)} a ${fmtMin(res.tramoFinMin)} · Tocá para abrir el Centro de Notificaciones.`,
            tag: "somatic-sin-pausa",
            cat: "Biológicas",
            url: "./inicio.html?abrir=notificaciones",
          });
        }
      }
    } catch (_e) {}
  }

  // 2. Hábitos disponibles hoy (si Modo Foco Profundo NO está activo)
  if (!prefs.focoProfundo && ahoraMin >= 600 && !sent["habitos-hoy"]) {
    try {
      const hab = await sincronizarModulo(env, "habitos-y-disciplina", fetchFn);
      const activos = (hab?.data?.habitosRegistros || []).filter((h) => String(h.estado || "").toLowerCase() === "activo");
      const pend = activos.filter((h) => !String(h.historial_fechas || "").includes(hoyIso) && h.ultima_fecha !== hoyIso);
      if (pend.length > 0) {
        sent["habitos-hoy"] = true;
        mensajes.push({
          title: `Tenés ${pend.length} hábito${pend.length > 1 ? "s" : ""} disponible${pend.length > 1 ? "s" : ""} hoy`,
          body: "Tocá para verlos en tu Centro de Notificaciones Somáticas.",
          tag: "somatic-habitos",
          cat: "Hábitos",
          url: "./inicio.html?abrir=notificaciones",
        });
      }
    } catch (_e) {}
  }

  // 3. Ventanas de Lote Compasivo (09:30, 14:00, 19:30) para Hidratación
  const enVentana = (ahoraMin >= 570 && ahoraMin < 585) || (ahoraMin >= 840 && ahoraMin < 855) || (ahoraMin >= 1170 && ahoraMin < 1185);
  if (prefs.hidratacion !== false && enVentana) {
    const winKey = `hidra:${Math.floor(ahoraMin / 60)}`;
    if (!sent[winKey]) {
      sent[winKey] = true;
      mensajes.push({
        title: "Hidratación & enraizamiento",
        body: "Tomá un vaso de agua y soltá los hombros 30 segundos.",
        tag: "somatic-hidratacion",
        cat: "Biológicas",
        url: "./inicio.html?abrir=notificaciones",
      });
    }
  }

  // 4. Cervical y energía: con Lote Compasivo salen en las mismas ventanas; sin él, por intervalo desde las 10:00
  const avisarCada = (clave, intervaloMin, mensaje) => {
    const conLote = prefs.loteCompasivo !== false;
    if (conLote ? !enVentana : ahoraMin < 600) return;
    const firma = `${clave}:${conLote ? Math.floor(ahoraMin / 60) : Math.floor((ahoraMin - 600) / intervaloMin)}`;
    if (sent[firma]) return;
    sent[firma] = true;
    mensajes.push({ ...mensaje, cat: "Biológicas" });
  };

  if (prefs.tensionCervical !== false) {
    avisarCada("cervical", 90, {
      title: "Pausa cervical & postura",
      body: "Soltá hombros, girá el cuello suave y estirá la espalda 1 minuto.",
      tag: "somatic-cervical",
      url: "./inicio.html?abrir=notificaciones",
    });
  }

  if (prefs.energiaRecarga !== false) {
    avisarCada("energia", Number(prefs.energiaIntervaloHoras) === 5 ? 300 : 240, {
      title: "⚡ Registrar energía y factor de recarga",
      body: "¿Cómo está tu energía ahora y qué factor te ayuda a recargar?",
      tag: "somatic-energia",
      url: "./salud.html#modal-energia",
    });
  }

  // 5. Completar el Planificador (como mucho un aviso cada 3 h)
  const firmaRegistro = `registro:${Math.floor((ahoraMin - INICIO_MIN) / UMBRAL_MIN)}`;
  if (!sent[firmaRegistro]) {
    try {
      const plan = await sincronizarModulo(env, "planificador", fetchFn);
      const bloquesHoy = (plan?.data?.inicioTimeBlocks || []).filter((b) => b.fecha === hoyIso);
      if (debeRecordarRegistro(bloquesHoy, ahoraMin, hoyIso)) {
        sent[firmaRegistro] = true;
        mensajes.push({
          title: "¿En qué estuviste?",
          body: "Hace más de 3 horas que no cargás nada en el Planificador.",
          tag: "somatic-registro",
          cat: "Hábitos",
          url: "./planificador.html?abrir=asistente",
        });
      }
    } catch (_e) {}
  }

  const ahoraMs = now.getTime();
  if (mensajes.length > 0) {
    await env.ASISTENTE_KV.put(`push:last_somatic:${email}`, String(ahoraMs), { expirationTtl: 86400 });
  } else {
    // Chequeo horario del Asistente IA (respetando convivencia: 15m cooldown, 60m freq, Focus KV, Posponer, 30m chat)
    try {
      const [focusRaw, postponeRaw, lastChatRaw, lastSomaticRaw, lastAiRaw] = await Promise.all([
        env.ASISTENTE_KV.get(`ai:focus:${email}`),
        env.ASISTENTE_KV.get(`ai:postpone:${email}`),
        env.ASISTENTE_KV.get(`ai:last_chat:${email}`),
        env.ASISTENTE_KV.get(`push:last_somatic:${email}`),
        env.ASISTENTE_KV.get(`ai:last_push:${email}`),
      ]);
      const focus = focusRaw ? JSON.parse(focusRaw) : { activo: false };
      const postpone = postponeRaw ? JSON.parse(postponeRaw) : { hastaMs: 0 };
      const lastChatMs = Number(lastChatRaw) || 0;
      const lastSomaticMs = Number(lastSomaticRaw) || 0;
      const lastAiMs = Number(lastAiRaw) || 0;

      const bloqueado =
        Boolean(focus.activo)
        || (postpone.hastaMs && ahoraMs < Number(postpone.hastaMs))
        || (lastChatMs && (ahoraMs - lastChatMs) < 30 * 60000)
        || (lastSomaticMs && (ahoraMs - lastSomaticMs) < 15 * 60000)
        || (lastAiMs && (ahoraMs - lastAiMs) < 60 * 60000);

      if (!bloqueado) {
        const pendientes = await evaluarAreasPendientesWorker(env, email, fetchFn, now);
        if (pendientes.length > 0) {
          const area = pendientes[0];
          mensajes.push({
            title: `🤖 Chequeo: ${area.nombre}`,
            body: `Tenés ${area.motivos[0] || "pendientes"}. Tocá para responder en 1 minuto.`,
            tag: `ai-chequeo-${area.id}`,
            cat: "Asistente IA",
            url: `./inicio.html?abrir=asistente&area=${encodeURIComponent(area.id)}`,
          });
          await env.ASISTENTE_KV.put(`ai:last_push:${email}`, String(ahoraMs), { expirationTtl: 86400 });
        }
      }
    } catch (_e) {}
  }

  if (mensajes.length === 0) return;

  const subsVivas = [];
  for (const item of subs) {
    let viva = true;
    for (const msg of mensajes) {
      const r = await enviarWebPush(env, item.subscription, msg, fetchFn);
      if (r.expired) { viva = false; break; }
    }
    if (viva) subsVivas.push(item);
  }

  if (subsVivas.length !== subs.length) {
    await env.ASISTENTE_KV.put(`push:subs:${email}`, JSON.stringify(subsVivas));
  }
  await env.ASISTENTE_KV.put(sentKey, JSON.stringify(sent), { expirationTtl: 86400 });
}
