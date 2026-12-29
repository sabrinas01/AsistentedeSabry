/**
 * Motor de Asistente IA (Gemini + Chequeo Horario por Área) en Cloudflare Workers.
 * - Evalúa las 12 áreas activas (excluyendo Inicio y Accesos directos).
 * - Respeta reglas de convivencia Push, Modo Focus (en KV), Posponer y Blindaje Nocturno.
 * - Expone /api/ai/status, /api/ai/chat, /api/ai/postpone y /api/ai/focus.
 * - Propone escrituras a Notion en formato estructurado para confirmación en 1 clic.
 */

import { sincronizarModulo } from "./notion_sync.js";

export const AREAS_WORKER = [
  { id: "habitos-y-disciplina", nombre: "Hábitos y disciplina", href: "habitos-y-disciplina.html", esMetaDiaria: true },
  { id: "gestion-emocional", nombre: "Gestión emocional", href: "gestion-emocional.html", esMetaDiaria: true },
  { id: "recordatorios-diarios", nombre: "Recordatorios diarios", href: "recordatorios-diarios.html", esMetaDiaria: false },
  { id: "recordatorios-varios", nombre: "Recordatorios varios", href: "recordatorios-varios.html", esMetaDiaria: false },
  { id: "agenda-personal", nombre: "Agenda personal", href: "agenda-personal.html", esMetaDiaria: false },
  { id: "planificador", nombre: "Planificador", href: "planificador.html", esMetaDiaria: false },
  { id: "proyectos", nombre: "Proyectos", href: "proyectos.html", esMetaDiaria: false },
  { id: "finanzas", nombre: "Finanzas", href: "finanzas.html", esMetaDiaria: false },
  { id: "salud", nombre: "Salud", href: "salud.html", esMetaDiaria: false },
  { id: "ocio", nombre: "Ocio", href: "ocio.html", esMetaDiaria: false },
  { id: "relaciones-y-limites", nombre: "Relaciones y límites", href: "relaciones-y-limites.html", esMetaDiaria: false },
  { id: "desarrollo-personal", nombre: "Desarrollo personal", href: "desarrollo-personal.html", esMetaDiaria: false },
];

const SETENTA_Y_DOS_HS_MS = 72 * 3600 * 1000;

function hoyIsoART(now = new Date()) {
  const d = new Date(now.getTime() - 3 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

export async function registrarActividadArea(env, email, modulo, ahoraMs = Date.now()) {
  if (!env.ASISTENTE_KV || !email || !modulo) return;
  const norm = modulo === "index" ? "recordatorios-diarios" : modulo;
  if (norm === "inicio" || norm === "accesos-directos") return;
  const key = `ai:activity:${email}`;
  const raw = await env.ASISTENTE_KV.get(key);
  const mapa = raw ? JSON.parse(raw) : {};
  mapa[norm] = ahoraMs;
  await env.ASISTENTE_KV.put(key, JSON.stringify(mapa));
}

export async function evaluarAreasPendientesWorker(env, email, fetchFn = fetch, now = new Date()) {
  const ahoraMs = now.getTime();
  const hoyIso = hoyIsoART(now);
  const actRaw = env.ASISTENTE_KV ? await env.ASISTENTE_KV.get(`ai:activity:${email}`) : null;
  const actividad = actRaw ? JSON.parse(actRaw) : {};

  const resumenes = {};

  // Consultamos en vivo las 3 áreas de pulso diario más crítico; el resto usa actividad + 72h
  try {
    const hab = await sincronizarModulo(env, "habitos-y-disciplina", fetchFn);
    const activos = (hab?.data?.habitosRegistros || []).filter((h) => String(h.estado || "").toLowerCase() === "activo");
    const sinTildar = activos.filter((h) => !String(h.historial_fechas || "").includes(hoyIso) && h.ultima_fecha !== hoyIso);
    resumenes["habitos-y-disciplina"] = {
      habitosSinTildarCount: sinTildar.length,
      pendientesCount: sinTildar.length,
      ultimoRegistroMs: actividad["habitos-y-disciplina"] || null,
      primerItem: sinTildar[0] ? { id: sinTildar[0].id, nombre: sinTildar[0].nombre, historial_fechas: sinTildar[0].historial_fechas || "" } : null,
    };
  } catch (_e) {}

  try {
    const emo = await sincronizarModulo(env, "gestion-emocional", fetchFn);
    const regs = emo?.data?.emocionalRegistros || [];
    const huboHoy = regs.some((r) => String(r.fecha || "").startsWith(hoyIso));
    const ultimoRegMs = regs[0]?.fecha ? Date.parse(regs[0].fecha) : (actividad["gestion-emocional"] || null);
    resumenes["gestion-emocional"] = {
      pendientesCount: huboHoy ? 0 : 1,
      ultimoRegistroMs: Number.isFinite(ultimoRegMs) ? ultimoRegMs : null,
    };
  } catch (_e) {}

  try {
    const rd = await sincronizarModulo(env, "recordatorios-diarios", fetchFn);
    const tareasHoy = rd?.data?.tareasDiariasHoy || [];
    const sinEmpezar = tareasHoy.filter((t) => String(t.estado || "").toLowerCase() === "sin empezar");
    resumenes["recordatorios-diarios"] = {
      pendientesCount: sinEmpezar.length,
      ultimoRegistroMs: actividad["recordatorios-diarios"] || null,
      primerItem: sinEmpezar[0] ? { id: sinEmpezar[0].id, nombre: sinEmpezar[0].nombre } : null,
    };
  } catch (_e) {}

  const pendientes = [];
  for (const area of AREAS_WORKER) {
    const info = resumenes[area.id] || {};
    const pendientesCount = Number(info.pendientesCount) || 0;
    const habitosSinTildarCount = Number(info.habitosSinTildarCount) || 0;
    const ultimoMs = info.ultimoRegistroMs ?? actividad[area.id] ?? null;
    const sin72h = ultimoMs === null || (Number.isFinite(Number(ultimoMs)) && (ahoraMs - Number(ultimoMs)) >= SETENTA_Y_DOS_HS_MS);

    if (pendientesCount > 0 || habitosSinTildarCount > 0 || sin72h) {
      const motivos = [];
      if (habitosSinTildarCount > 0) motivos.push(`${habitosSinTildarCount} hábito(s) sin tildar hoy`);
      if (pendientesCount > 0) motivos.push(`${pendientesCount} pendiente(s) abierto(s)`);
      if (sin72h) motivos.push("más de 72h sin registro");
      pendientes.push({ ...area, pendientesCount, habitosSinTildarCount, ultimoRegistroMs: ultimoMs, sinActividad72h: sin72h, motivos, primerItem: info.primerItem || null });
    }
  }

  pendientes.sort((a, b) => {
    if (a.esMetaDiaria !== b.esMetaDiaria) return a.esMetaDiaria ? -1 : 1;
    const ua = a.ultimoRegistroMs === null ? -Infinity : Number(a.ultimoRegistroMs);
    const ub = b.ultimoRegistroMs === null ? -Infinity : Number(b.ultimoRegistroMs);
    if (ua !== ub) return ua - ub;
    return (b.pendientesCount + b.habitosSinTildarCount) - (a.pendientesCount + a.habitosSinTildarCount);
  });

  return pendientes;
}

export async function handleAiStatus(env, session, fetchFn = fetch) {
  const email = session.email;
  const [pendientes, focusRaw, postponeRaw] = await Promise.all([
    evaluarAreasPendientesWorker(env, email, fetchFn),
    env.ASISTENTE_KV.get(`ai:focus:${email}`),
    env.ASISTENTE_KV.get(`ai:postpone:${email}`),
  ]);
  const focus = focusRaw ? JSON.parse(focusRaw) : { activo: false };
  const postpone = postponeRaw ? JSON.parse(postponeRaw) : { hastaMs: 0 };
  return {
    status: 200,
    data: {
      ok: true,
      areasPendientes: pendientes,
      areaPrioritaria: pendientes[0] || null,
      modoFocusActivo: Boolean(focus.activo),
      pospuestoHastaMs: Number(postpone.hastaMs) || 0,
    },
  };
}

export async function handleAiFocus(request, env, session) {
  const body = await request.json().catch(() => ({}));
  const activo = Boolean(body.activo);
  const preset = String(body.preset || "").trim();
  await env.ASISTENTE_KV.put(`ai:focus:${session.email}`, JSON.stringify({ activo, preset, updatedAt: Date.now() }));
  return { status: 200, data: { ok: true, activo, preset } };
}

export async function handleAiPostpone(request, env, session) {
  const body = await request.json().catch(() => ({}));
  const horas = Math.max(1, Math.min(8, Number(body.horas) || 1));
  const hastaMs = Date.now() + horas * 3600 * 1000;
  await env.ASISTENTE_KV.put(`ai:postpone:${session.email}`, JSON.stringify({ hastaMs, horas }));
  return { status: 200, data: { ok: true, hastaMs, horas } };
}

export async function handleAiChat(request, env, session, fetchFn = fetch) {
  if (!env.GEMINI_API_KEY) {
    return {
      status: 503,
      data: { ok: false, error: "Falta configurar el secret GEMINI_API_KEY en Cloudflare Workers." },
    };
  }

  const body = await request.json().catch(() => ({}));
  const message = String(body.message || "").trim();
  const areaActual = body.area || null;
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

  if (!message) {
    return { status: 400, data: { ok: false, error: "Escribí un mensaje para el asistente." } };
  }

  const hoyIso = hoyIsoART(new Date());
  const systemPrompt = [
    "Sos el Asistente IA personal de Sabrina en AsistenteSabry (tono cálido, claro, sin culpa, en español rioplatense).",
    `Fecha actual (ART): ${hoyIso}.`,
    "Chequeás las 12 áreas del sistema: Hábitos y disciplina, Gestión emocional, Recordatorios diarios, Recordatorios varios, Agenda personal, Planificador, Proyectos, Finanzas, Salud, Ocio, Relaciones y límites, Desarrollo personal (excluyendo Inicio y Accesos directos).",
    "Reglas:",
    "1. Hacé 1 sola pregunta puntual por área para ayudar a destrabar o registrar.",
    "2. Si Sabrina pide o confirma registrar/actualizar algo en Notion (ej. marcar hábito, registrar emoción/calma, gasto/ingreso, tarea, recordatorio), NO inventes IDs ni ejecutes solo: devolvé un JSON exacto con 'reply' y 'proposedAction' para que ella confirme con 1 clic.",
    "3. Acciones soportadas en proposedAction.accion: actualizar_recordatorio_diario, actualizar_recordatorio_varios, actualizar_evento, crear_evento, crear_ingreso, crear_egreso, crear_registro_emocional, actualizar_habito_disciplina, crear_pendiente_salud, crear_energia_salud, crear_desarrollo_personal.",
    'Formato obligatorio de respuesta (JSON puro sin texto extra): {"reply":"texto corto para Sabry","proposedAction":null | {"resumen":"qué se va a guardar en Notion","accion":"nombre_accion","datos":{}}}',
    areaActual ? `Área prioritaria actual: ${areaActual.nombre} (${(areaActual.motivos || []).join(", ")}).` : "",
  ].filter(Boolean).join("\n");

  const contents = [
    ...history.map((h) => ({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: String(h.text || "") }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetchFn(geminiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 600, responseMimeType: "application/json" },
    }),
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => "");
    return { status: 502, data: { ok: false, error: `Gemini respondió HTTP ${res.status}: ${errTxt.slice(0, 160)}` } };
  }

  const json = await res.json().catch(() => ({}));
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";

  await env.ASISTENTE_KV.put(`ai:last_chat:${session.email}`, String(Date.now()), { expirationTtl: 86400 });

  let reply = rawText;
  let proposedAction = null;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === "object") {
      reply = String(parsed.reply || rawText).trim();
      if (parsed.proposedAction && parsed.proposedAction.accion && parsed.proposedAction.resumen) {
        proposedAction = parsed.proposedAction;
      }
    }
  } catch (_e) {
    // fallback texto plano
  }

  return { status: 200, data: { ok: true, reply, proposedAction } };
}
