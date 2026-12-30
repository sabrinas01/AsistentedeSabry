/**
 * Calendarios externos por enlace ICS (Google Calendar y Outlook) para la
 * Agenda personal unificada.
 *
 * Cada calendario se configura en el secreto ICS_CALENDARS del Worker como
 * un JSON con esta forma (los enlaces son secretos: nunca van al repo ni al
 * navegador, solo viajan los eventos ya leídos):
 *
 *   [
 *     {"id":"principal","nombre":"Principal","grupo":"Google · personal","color":"#4c8dff","url":"https://calendar.google.com/calendar/ical/.../basic.ics"},
 *     {"id":"outlook1","nombre":"Outlook 1","grupo":"Outlook","color":"#00aaff","url":"https://outlook.live.com/owa/calendar/.../calendar.ics"}
 *   ]
 *
 * Solo lectura: el Worker baja cada enlace, lo guarda en KV durante
 * CACHE_TTL_SEGUNDOS y expande eventos recurrentes con ical.js (MPL-2.0).
 */

import ICAL from "ical.js";

export const CACHE_TTL_SEGUNDOS = 900; // 15 minutos, mismo ritmo que el cron
export const MAX_DIAS_RANGO = 62;
const MAX_OCURRENCIAS_POR_EVENTO = 1500;
const OFFSET_ARGENTINA_MIN = -180; // America/Argentina/San_Juan, UTC-03:00 sin horario de verano
const COLOR_DEFAULT = "#8e8e93";

const RE_ISO_DIA = /^\d{4}-\d{2}-\d{2}$/;
const RE_COLOR = /^#[0-9a-fA-F]{6}$/;
const RE_ID = /^[a-z0-9_-]{1,40}$/;

/**
 * Limpia errores típicos de un JSON armado a mano (en el Bloc de notas o
 * pegado desde el celular): comillas tipográficas, coma después del último
 * elemento y caracteres invisibles al principio.
 */
export function normalizarJsonManual(texto) {
  return String(texto || "")
    .replace(/^\uFEFF/, "")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([\]}])/g, "$1")
    .trim();
}

/**
 * Lee y valida ICS_CALENDARS. Devuelve los calendarios válidos y, para los
 * descartados, el motivo (sin el enlace, que es secreto), así la agenda puede
 * avisar qué corregir en vez de quedar vacía sin explicación.
 */
export function analizarConfigCalendarios(env) {
  const raw = env && env.ICS_CALENDARS;
  if (!raw) return { calendarios: [], errores: [], error: "Falta el secreto ICS_CALENDARS en este Worker." };
  let lista;
  try {
    lista = typeof raw === "string" ? JSON.parse(normalizarJsonManual(raw)) : raw;
  } catch (e) {
    return { calendarios: [], errores: [], error: `ICS_CALENDARS no es un JSON válido (${(e && e.message) || "error de formato"}).` };
  }
  if (!Array.isArray(lista)) {
    return { calendarios: [], errores: [], error: "ICS_CALENDARS tiene que empezar con [ y terminar con ]." };
  }
  const vistos = new Set();
  const out = [];
  const errores = [];
  lista.forEach((c, i) => {
    const pos = i + 1;
    if (!c || typeof c !== "object") {
      errores.push({ posicion: pos, id: "", motivo: "no es un objeto { ... }" });
      return;
    }
    const id = String(c.id || "").trim().toLowerCase();
    const url = String(c.url || "").trim().replace(/^webcal:\/\//i, "https://");
    if (!RE_ID.test(id)) {
      errores.push({ posicion: pos, id, motivo: "el id tiene que ser en minúsculas, sin espacios ni acentos" });
      return;
    }
    if (id === "notion") {
      errores.push({ posicion: pos, id, motivo: "el id notion está reservado" });
      return;
    }
    if (vistos.has(id)) {
      errores.push({ posicion: pos, id, motivo: "el id está repetido" });
      return;
    }
    let u;
    try {
      u = new URL(url);
    } catch (_e) {
      errores.push({ posicion: pos, id, motivo: url.includes("PEGAR_ENLACE") || !url ? "falta pegar el enlace" : "el enlace no es una dirección válida" });
      return;
    }
    if (u.protocol !== "https:") {
      errores.push({ posicion: pos, id, motivo: "el enlace tiene que empezar con https://" });
      return;
    }
    vistos.add(id);
    out.push({
      id,
      nombre: String(c.nombre || id).slice(0, 60),
      grupo: String(c.grupo || "Otros").slice(0, 60),
      color: RE_COLOR.test(String(c.color || "")) ? c.color : COLOR_DEFAULT,
      oculto_por_defecto: Boolean(c.oculto_por_defecto),
      url: u.toString(),
    });
  });
  return { calendarios: out, errores, error: "" };
}

export function leerConfigCalendarios(env) {
  return analizarConfigCalendarios(env).calendarios;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

/** Date (instante UTC) → "YYYY-MM-DDTHH:MM:00-03:00" en hora de Argentina. */
export function aIsoArgentina(date) {
  const local = new Date(date.getTime() + OFFSET_ARGENTINA_MIN * 60000);
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:00-03:00`;
}

function fechaDeIcal(t) {
  return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
}

/** Instante UTC (ms) del comienzo de un día "YYYY-MM-DD" en Argentina. */
function inicioDiaArgentinaMs(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - OFFSET_ARGENTINA_MIN * 60000;
}

function sumarDiasIso(iso, dias) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/**
 * Valida el rango pedido por el navegador. `hasta` es inclusivo.
 */
export function validarRango(desde, hasta) {
  if (!RE_ISO_DIA.test(String(desde || "")) || !RE_ISO_DIA.test(String(hasta || ""))) {
    return { ok: false, error: "Rango inválido: usá desde y hasta con formato AAAA-MM-DD." };
  }
  const dias = (inicioDiaArgentinaMs(hasta) - inicioDiaArgentinaMs(desde)) / 86400000;
  if (dias < 0) return { ok: false, error: "'hasta' no puede ser anterior a 'desde'." };
  if (dias > MAX_DIAS_RANGO) return { ok: false, error: `El rango no puede superar ${MAX_DIAS_RANGO} días.` };
  return { ok: true };
}

function armarEvento(cal, uid, titulo, lugar, inicio, fin) {
  const todoElDia = inicio.isDate;
  let inicioStr;
  let finStr;
  if (todoElDia) {
    inicioStr = fechaDeIcal(inicio);
    // DTEND de un evento de día completo es exclusivo: se muestra el último día real.
    finStr = fin ? sumarDiasIso(fechaDeIcal(fin), -1) : inicioStr;
    if (finStr < inicioStr) finStr = inicioStr;
  } else {
    inicioStr = aIsoArgentina(inicio.toJSDate());
    finStr = fin ? aIsoArgentina(fin.toJSDate()) : inicioStr;
  }
  return {
    id: `${cal.id}:${uid}:${inicioStr}`,
    calendario: cal.id,
    nombre: titulo || "(sin título)",
    lugar: lugar || "",
    inicio: inicioStr,
    fin: finStr,
    todo_el_dia: todoElDia,
    fuente: "ics",
  };
}

/** ¿El evento [ini, fin) toca el rango [desdeMs, hastaMs)? */
function seSolapa(inicio, fin, desdeMs, hastaMs) {
  let iniMs;
  let finMs;
  if (inicio.isDate) {
    iniMs = inicioDiaArgentinaMs(fechaDeIcal(inicio));
    finMs = fin ? inicioDiaArgentinaMs(fechaDeIcal(fin)) : iniMs + 86400000;
  } else {
    iniMs = inicio.toJSDate().getTime();
    finMs = fin ? fin.toJSDate().getTime() : iniMs;
  }
  if (finMs <= iniMs) finMs = iniMs + 1;
  return iniMs < hastaMs && finMs > desdeMs;
}

/** Diferencia en minutos entre una zona IANA y UTC en un instante dado. */
function offsetZonaMin(tzid, instanteMs) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: tzid,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(instanteMs));
  const v = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  const comoUtc = Date.UTC(Number(v.year), Number(v.month) - 1, Number(v.day), Number(v.hour), Number(v.minute));
  return Math.round((comoUtc - instanteMs) / 60000);
}

function formatoOffset(min) {
  const signo = min < 0 ? "-" : "+";
  const abs = Math.abs(min);
  return `${signo}${pad(Math.floor(abs / 60))}${pad(abs % 60)}`;
}

/**
 * Algunos ICS usan TZID=America/... sin incluir su VTIMEZONE. Sin esto,
 * ical.js las toma como hora flotante y el evento se corre de horario.
 * Se registra una zona de offset fijo, calculado para el rango pedido.
 */
function registrarZonasFaltantes(texto, instanteMs) {
  const tzids = new Set();
  for (const m of texto.matchAll(/TZID=("?)([^";:\r\n]+)\1/g)) tzids.add(m[2]);
  for (const tzid of tzids) {
    if (ICAL.TimezoneService.has(tzid)) continue;
    let min;
    try {
      min = offsetZonaMin(tzid, instanteMs);
    } catch (_e) {
      continue; // no es una zona IANA conocida
    }
    const off = formatoOffset(min);
    const vtz = [
      "BEGIN:VTIMEZONE",
      `TZID:${tzid}`,
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      `TZOFFSETFROM:${off}`,
      `TZOFFSETTO:${off}`,
      "END:STANDARD",
      "END:VTIMEZONE",
    ].join("\r\n");
    try {
      ICAL.TimezoneService.register(new ICAL.Component(ICAL.parse(vtz)));
    } catch (_e) {
      /* se ignora */
    }
  }
}

/**
 * Quita, antes de pasar por ical.js, los VEVENT que no pueden caer en el
 * rango: interpretar años de historial supera el límite de CPU del Worker.
 * Solo compara fechas como texto y ante la duda conserva el evento.
 */
export function recortarIcs(texto, desde, hasta) {
  const margen = 2; // cubre diferencias de zona horaria
  const min = sumarDiasIso(desde, -margen).replace(/-/g, "");
  const max = sumarDiasIso(hasta, margen).replace(/-/g, "");

  const partes = texto.split(/^BEGIN:VEVENT\r?\n/m);
  if (partes.length === 1) return texto;

  let out = partes[0];
  for (let i = 1; i < partes.length; i++) {
    const fin = partes[i].indexOf("END:VEVENT");
    if (fin === -1) return texto; // archivo raro: no se toca
    const corte = partes[i].indexOf("\n", fin);
    const cierre = corte === -1 ? partes[i].length : corte + 1;
    if (puedeCaerEnRango(partes[i].slice(0, fin), min, max)) out += "BEGIN:VEVENT\r\n" + partes[i].slice(0, cierre);
    out += partes[i].slice(cierre); // lo que sigue al evento (VTIMEZONE, fin del calendario)
  }
  return out;
}

function fechaTexto(cuerpo, propiedad) {
  const m = cuerpo.match(new RegExp("^" + propiedad + "(?:;[^:\\r\\n]*)?:(\\d{8})", "m"));
  return m ? m[1] : "";
}

function isoDeTexto(f) {
  return [f.slice(0, 4), f.slice(4, 6), f.slice(6, 8)].join("-");
}

function puedeCaerEnRango(bloque, min, max) {
  const cuerpo = bloque.replace(/\r?\n[ \t]/g, ""); // une líneas partidas
  const inicio = fechaTexto(cuerpo, "DTSTART");
  if (!inicio || /^DURATION/m.test(cuerpo) || /RANGE=THISANDFUTURE/.test(cuerpo)) return true;
  const fin = fechaTexto(cuerpo, "DTEND") || inicio;
  const seSolapaTexto = inicio <= max && fin >= min;

  // Una excepción importa si la repetición original o su nueva fecha caen cerca.
  const original = fechaTexto(cuerpo, "RECURRENCE-ID");
  if (original) return seSolapaTexto || (original >= min && original <= max);

  if (/^RDATE/m.test(cuerpo)) return true;
  if (/^RRULE/m.test(cuerpo)) {
    if (inicio > max) return false;
    const hastaRegla = cuerpo.match(/^RRULE:.*?UNTIL=(\d{8})/m);
    if (!hastaRegla) return true;
    const dias = Math.round((Date.parse(isoDeTexto(fin)) - Date.parse(isoDeTexto(inicio))) / 86400000);
    return sumarDiasIso(isoDeTexto(hastaRegla[1]), dias).replace(/-/g, "") >= min;
  }
  return seSolapaTexto;
}

/**
 * Convierte el texto de un .ics en eventos dentro de [desde, hasta]
 * (días en hora de Argentina, ambos inclusive). Expande recurrencias y
 * respeta excepciones (RECURRENCE-ID) y fechas excluidas (EXDATE).
 */
export function parsearIcs(textoCompleto, cal, desde, hasta) {
  const texto = recortarIcs(textoCompleto, desde, hasta);
  const comp = new ICAL.Component(ICAL.parse(texto));
  for (const tz of comp.getAllSubcomponents("vtimezone")) {
    try {
      ICAL.TimezoneService.register(tz);
    } catch (_e) {
      /* zona inválida: ical.js cae a UTC */
    }
  }
  const desdeMs = inicioDiaArgentinaMs(desde);
  const hastaMs = inicioDiaArgentinaMs(sumarDiasIso(hasta, 1));
  registrarZonasFaltantes(texto, desdeMs);

  const vevents = comp.getAllSubcomponents("vevent");
  const maestros = new Map();
  const excepciones = [];
  for (const ve of vevents) {
    const status = String(ve.getFirstPropertyValue("status") || "").toUpperCase();
    if (status === "CANCELLED" && !ve.hasProperty("recurrence-id")) continue;
    if (ve.hasProperty("recurrence-id")) excepciones.push(ve);
    else maestros.set(String(ve.getFirstPropertyValue("uid") || Math.random()), new ICAL.Event(ve));
  }
  for (const ex of excepciones) {
    const m = maestros.get(String(ex.getFirstPropertyValue("uid") || ""));
    if (m) m.relateException(ex);
    else maestros.set(`${ex.getFirstPropertyValue("uid")}#${ex.getFirstPropertyValue("recurrence-id")}`, new ICAL.Event(ex));
  }

  const out = [];
  for (const [uid, ev] of maestros) {
    if (!ev.startDate) continue;
    if (!ev.isRecurring()) {
      if (seSolapa(ev.startDate, ev.endDate, desdeMs, hastaMs)) {
        out.push(armarEvento(cal, uid, ev.summary, ev.location, ev.startDate, ev.endDate));
      }
      continue;
    }
    const it = ev.iterator();
    let n = 0;
    let next;
    while ((next = it.next()) && n < MAX_OCURRENCIAS_POR_EVENTO) {
      n++;
      if (next.toJSDate().getTime() >= hastaMs) break;
      const det = ev.getOccurrenceDetails(next);
      const item = det.item;
      const statusOc = String(item.component.getFirstPropertyValue("status") || "").toUpperCase();
      if (statusOc === "CANCELLED") continue;
      if (!seSolapa(det.startDate, det.endDate, desdeMs, hastaMs)) continue;
      out.push(armarEvento(cal, uid, item.summary, item.location, det.startDate, det.endDate));
    }
  }
  out.sort((a, b) => (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0));
  return out;
}

async function bajarIcs(env, cal, fetchFn) {
  const kv = env.ASISTENTE_KV;
  const clave = `ics:v1:${cal.id}`;
  if (kv) {
    const enCache = await kv.get(clave);
    if (enCache) return { texto: enCache, desdeCache: true };
  }
  const resp = await fetchFn(cal.url, { headers: { Accept: "text/calendar" } });
  if (!resp.ok) {
    const err = new Error(`El enlace respondió ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  const texto = await resp.text();
  if (!/BEGIN:VCALENDAR/i.test(texto)) throw new Error("El enlace no devolvió un calendario ICS.");
  if (kv) await kv.put(clave, texto, { expirationTtl: CACHE_TTL_SEGUNDOS });
  return { texto, desdeCache: false };
}

/**
 * Eventos de todos los calendarios ICS en el rango. Un calendario que falla
 * no corta a los demás: queda con ok:false y su error.
 */
export async function obtenerEventosIcs(env, desde, hasta, fetchFn = fetch) {
  const config = analizarConfigCalendarios(env);
  const cals = config.calendarios;
  const resultados = await Promise.all(
    cals.map(async (cal) => {
      try {
        const { texto } = await bajarIcs(env, cal, fetchFn);
        return { cal, eventos: parsearIcs(texto, cal, desde, hasta), error: "" };
      } catch (err) {
        return { cal, eventos: [], error: (err && err.message) || "No se pudo leer el calendario." };
      }
    })
  );
  return {
    calendarios: resultados.map(({ cal, error }) => ({
      id: cal.id,
      nombre: cal.nombre,
      grupo: cal.grupo,
      color: cal.color,
      oculto_por_defecto: cal.oculto_por_defecto,
      ok: !error,
      error,
    })),
    eventos: resultados.flatMap((r) => r.eventos),
    config: { error: config.error, errores: config.errores, validos: cals.length },
  };
}
