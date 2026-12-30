import test from "node:test";
import assert from "node:assert/strict";
import {
  leerConfigCalendarios,
  parsearIcs,
  recortarIcs,
  validarRango,
  aIsoArgentina,
  obtenerEventosIcs,
} from "../src/calendarios_ics.js";

const CAL = { id: "principal", nombre: "Principal", grupo: "Google · personal", color: "#4c8dff" };

const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Test//ES",
  "BEGIN:VEVENT",
  "UID:simple-1",
  "DTSTART:20261229T120000Z",
  "DTEND:20261229T130000Z",
  "SUMMARY:Reunión simple",
  "LOCATION:Pocito",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:dia-1",
  "DTSTART;VALUE=DATE:20261231",
  "DTEND;VALUE=DATE:20270101",
  "SUMMARY:Feriado",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:semanal-1",
  "DTSTART:20261201T140000Z",
  "DTEND:20261201T150000Z",
  "RRULE:FREQ=WEEKLY;COUNT=6",
  "EXDATE:20261215T140000Z",
  "SUMMARY:Clase semanal",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:semanal-1",
  "RECURRENCE-ID:20261222T140000Z",
  "DTSTART:20261222T180000Z",
  "DTEND:20261222T190000Z",
  "SUMMARY:Clase semanal (movida)",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:cancelado-1",
  "STATUS:CANCELLED",
  "DTSTART:20261229T200000Z",
  "DTEND:20261229T210000Z",
  "SUMMARY:No debería verse",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

test("aIsoArgentina pasa un instante UTC a hora de San Juan", () => {
  assert.equal(aIsoArgentina(new Date("2026-12-29T12:00:00Z")), "2026-12-29T09:00:00-03:00");
});

test("leerConfigCalendarios descarta entradas inválidas y repetidas", () => {
  const env = {
    ICS_CALENDARS: JSON.stringify([
      { id: "principal", nombre: "Principal", color: "#4c8dff", url: "https://calendar.google.com/x/basic.ics" },
      { id: "principal", url: "https://otro.example/x.ics" },
      { id: "sin-https", url: "http://inseguro.example/x.ics" },
      { id: "outlook1", url: "webcal://outlook.live.com/owa/calendar/x/calendar.ics", color: "rojo" },
      { id: "Mal Id!", url: "https://x.example/a.ics" },
    ]),
  };
  const cals = leerConfigCalendarios(env);
  assert.deepEqual(cals.map((c) => c.id), ["principal", "outlook1"]);
  assert.equal(cals[1].url.startsWith("https://"), true);
  assert.equal(cals[1].color, "#8e8e93");
});

test("leerConfigCalendarios tolera secreto vacío o con JSON roto", () => {
  assert.deepEqual(leerConfigCalendarios({}), []);
  assert.deepEqual(leerConfigCalendarios({ ICS_CALENDARS: "{roto" }), []);
});

test("validarRango exige formato, orden y máximo de días", () => {
  assert.equal(validarRango("2026-12-01", "2026-12-31").ok, true);
  assert.equal(validarRango("2026-12-31", "2026-12-01").ok, false);
  assert.equal(validarRango("2026-12", "2026-12-31").ok, false);
  assert.equal(validarRango("2026-01-01", "2026-12-31").ok, false);
});

test("parsearIcs: evento simple, día completo, recurrencia con EXDATE y excepción, cancelado afuera", () => {
  const evs = parsearIcs(ICS, CAL, "2026-12-01", "2026-12-31");
  const nombres = evs.map((e) => `${e.inicio}|${e.nombre}`);
  assert.deepEqual(nombres, [
    "2026-12-01T11:00:00-03:00|Clase semanal",
    "2026-12-08T11:00:00-03:00|Clase semanal",
    "2026-12-22T15:00:00-03:00|Clase semanal (movida)",
    "2026-12-29T09:00:00-03:00|Reunión simple",
    "2026-12-29T11:00:00-03:00|Clase semanal",
    "2026-12-31|Feriado",
  ]);
  const feriado = evs.find((e) => e.nombre === "Feriado");
  assert.equal(feriado.todo_el_dia, true);
  assert.equal(feriado.fin, "2026-12-31");
  const simple = evs.find((e) => e.nombre === "Reunión simple");
  assert.equal(simple.lugar, "Pocito");
  assert.equal(simple.calendario, "principal");
  assert.equal(simple.fuente, "ics");
});

test("parsearIcs respeta el rango pedido", () => {
  const evs = parsearIcs(ICS, CAL, "2026-12-29", "2026-12-29");
  assert.deepEqual(evs.map((e) => e.nombre), ["Reunión simple", "Clase semanal"]);
});

function kvFalso() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, v); },
  };
}

test("obtenerEventosIcs usa caché KV y un calendario roto no corta a los demás", async () => {
  const kv = kvFalso();
  const env = {
    ASISTENTE_KV: kv,
    ICS_CALENDARS: JSON.stringify([
      { id: "principal", nombre: "Principal", color: "#4c8dff", url: "https://ok.example/a.ics" },
      { id: "outlook1", nombre: "Outlook 1", color: "#00aaff", url: "https://falla.example/b.ics" },
    ]),
  };
  let llamadas = 0;
  const fetchFn = async (url) => {
    llamadas++;
    if (url.includes("falla")) return new Response("no", { status: 404 });
    return new Response(ICS, { status: 200 });
  };
  const r1 = await obtenerEventosIcs(env, "2026-12-29", "2026-12-29", fetchFn);
  assert.equal(r1.eventos.length, 2);
  assert.deepEqual(r1.calendarios.map((c) => c.ok), [true, false]);
  assert.match(r1.calendarios[1].error, /404/);
  assert.equal(r1.calendarios[0].url, undefined, "el enlace secreto no viaja al navegador");
  await obtenerEventosIcs(env, "2026-12-29", "2026-12-29", fetchFn);
  assert.equal(llamadas, 3, "el segundo pedido del calendario sano sale de KV");
});

test("parsearIcs ubica bien un TZID IANA que vino sin su VTIMEZONE", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    "UID:g1",
    "DTSTART;TZID=America/Argentina/Buenos_Aires:20261230T170000",
    "DTEND;TZID=America/Argentina/Buenos_Aires:20261230T180000",
    "SUMMARY:Con zona",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const evs = parsearIcs(ics, CAL, "2026-12-30", "2026-12-30");
  assert.equal(evs[0].inicio, "2026-12-30T17:00:00-03:00");
  assert.equal(evs[0].fin, "2026-12-30T18:00:00-03:00");
});

test("analizarConfigCalendarios tolera coma final y comillas tipográficas, y explica lo descartado", async () => {
  const { analizarConfigCalendarios } = await import("../src/calendarios_ics.js");
  const raw = '[\n {“id”:“principal”,“url”:“https://a.example/x.ics”},\n {"id":"salud","url":"PEGAR_ENLACE"},\n]';
  const r = analizarConfigCalendarios({ ICS_CALENDARS: raw });
  assert.equal(r.error, "");
  assert.deepEqual(r.calendarios.map((c) => c.id), ["principal"]);
  assert.deepEqual(r.errores, [{ posicion: 2, id: "salud", motivo: "falta pegar el enlace" }]);
  assert.match(analizarConfigCalendarios({}).error, /Falta el secreto/);
  assert.match(analizarConfigCalendarios({ ICS_CALENDARS: "[{roto" }).error, /no es un JSON válido/);
});

test("recortarIcs descarta lo que no puede caer en el rango y conserva lo dudoso", () => {
  const ev = (uid, ...lineas) => ["BEGIN:VEVENT", "UID:" + uid, ...lineas, "END:VEVENT"];
  const texto = [
    "BEGIN:VCALENDAR",
    ...ev("viejo", "DTSTART:20200101T120000Z", "DTEND:20200101T130000Z"),
    ...ev("futuro", "DTSTART:20300101T120000Z", "DTEND:20300101T130000Z"),
    ...ev("en-rango", "DTSTART:20261229T120000Z", "DTEND:20261229T130000Z"),
    ...ev("largo", "DTSTART;VALUE=DATE:20261101", "DTEND;VALUE=DATE:20270301"),
    ...ev("serie-terminada", "DTSTART:20200101T120000Z", "RRULE:FREQ=WEEKLY;UNTIL=20210101T000000Z"),
    ...ev("serie-vigente", "DTSTART:20200101T120000Z", "RRULE:FREQ=WEEKLY"),
    ...ev("serie-plegada", "DTSTART:20200101T120000Z", "RRULE:FREQ=WEEKLY;", " UNTIL=20210101T000000Z"),
    ...ev("excepcion-movida-fuera", "RECURRENCE-ID:20261229T120000Z", "DTSTART:20300101T120000Z"),
    "BEGIN:VTIMEZONE",
    "TZID:Prueba/Zona",
    "END:VTIMEZONE",
    "END:VCALENDAR",
  ].join("\r\n");

  const out = recortarIcs(texto, "2026-12-28", "2026-12-30");
  const uids = [...out.matchAll(/^UID:(.+?)\r?$/gm)].map((m) => m[1]);
  assert.deepEqual(uids, ["en-rango", "largo", "serie-vigente", "excepcion-movida-fuera"]);
  assert.match(out, /BEGIN:VTIMEZONE/);
  assert.match(out, /END:VCALENDAR$/);
});
