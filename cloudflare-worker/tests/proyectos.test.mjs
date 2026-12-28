import test from "node:test";
import assert from "node:assert/strict";
import {
  mapearProyecto,
  mapearTarea,
  tareasParaBandeja,
  syncProyectos,
  ejecutarAccionProyectos,
  actualizarEstadoTareaDesdePlanificador,
  DEFAULT_DS_PROYECTOS,
} from "../src/notion_proyectos.js";

const env = { NOTION_API_KEY: "test" };

function pagProyecto(id, nombre, estado, prioridad = null) {
  return {
    id,
    url: `https://www.notion.so/${id}`,
    properties: {
      "Nombre del proyecto": { title: [{ plain_text: nombre }] },
      Estado: { status: { name: estado } },
      Prioridad: { select: prioridad ? { name: prioridad } : null },
      Equipo: { multi_select: [] },
      "Fecha de inicio": { date: null },
      "Fecha de finalización": { date: null },
    },
  };
}

function pagTarea(id, nombre, estado, { proyecto = "", padre = "", subs = [], prioridad = null } = {}) {
  return {
    id,
    properties: {
      Tarea: { title: [{ plain_text: nombre }] },
      Estado: { status: { name: estado } },
      Prioridad: { select: prioridad ? { name: prioridad } : null },
      Fecha: { date: null },
      Proyecto: { relation: proyecto ? [{ id: proyecto }] : [] },
      "Tarea padre": { relation: padre ? [{ id: padre }] : [] },
      Subtareas: { relation: subs.map((s) => ({ id: s })) },
    },
  };
}

function mockFetch(handler) {
  const llamadas = [];
  const fn = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    llamadas.push({ url, method: init.method, body, version: init.headers?.["Notion-Version"] });
    const out = handler(url, init.method, body);
    return { ok: true, status: 200, json: async () => out };
  };
  fn.llamadas = llamadas;
  return fn;
}

test("mapea proyectos y tareas con sus relaciones", () => {
  const p = mapearProyecto(pagProyecto("p1", "Sitio web", "En curso", "Alta"));
  assert.equal(p.nombre, "Sitio web");
  assert.equal(p.estado, "En curso");
  assert.equal(p.prioridad, "Alta");
  const t = mapearTarea(pagTarea("t1", "GA4", "Listo", { proyecto: "p1" }));
  assert.equal(t.proyecto_id, "p1");
  assert.equal(t.grupo_estado, "complete");
});

test("bandeja: solo Sin empezar y En curso, y una tarea con subtareas cede su lugar a las subtareas", () => {
  const proyectos = [mapearProyecto(pagProyecto("p1", "Sitio web", "En curso"))];
  const tareas = [
    pagTarea("t1", "GA4", "Sin empezar", { proyecto: "p1" }),
    pagTarea("t2", "Historias", "En curso", { proyecto: "p1", subs: ["s1", "s2"] }),
    pagTarea("s1", "HU contacto", "Listo", { padre: "t2" }),
    pagTarea("s2", "HU servicios", "Sin empezar", { padre: "t2" }),
    pagTarea("t3", "Vieja", "Listo", { proyecto: "p1" }),
  ].map(mapearTarea);
  const bandeja = tareasParaBandeja(tareas, proyectos);
  assert.deepEqual(bandeja.map((t) => t.id), ["t1", "s2"]);
  const sub = bandeja.find((t) => t.id === "s2");
  assert.equal(sub.proyecto_nombre, "Sitio web");
  assert.equal(sub.padre_nombre, "Historias");
});

test("syncProyectos devuelve proyectos, tareas y plantillas", async () => {
  const fetchFn = mockFetch((url) => {
    if (url.includes("/templates")) return { templates: [{ id: "tpl1", name: "Nuevo proyecto ágil", is_default: false }] };
    if (url.includes("384a38bb7a6e80629a2de3b914508498")) return { results: [pagProyecto("p1", "Fliga", "Sin empezar")], has_more: false };
    return { results: [pagTarea("t1", "PRD", "Sin empezar", { proyecto: "p1" })], has_more: false };
  });
  const data = await syncProyectos(env, fetchFn);
  assert.equal(data.proyectosData.length, 1);
  assert.equal(data.tareasProyectosData.length, 1);
  assert.equal(data.proyectosPlantillas[0].id, "tpl1");
});

test("crear_proyecto usa la API de plantillas con parent data_source_id", async () => {
  const fetchFn = mockFetch(() => pagProyecto("nuevo", "Portfolio AF", "Sin empezar", "Alta"));
  const res = await ejecutarAccionProyectos(env, "crear_proyecto", { nombre: "Portfolio AF", prioridad: "Alta", plantilla_id: "tpl1" }, fetchFn);
  assert.equal(res.ok, true);
  const llamada = fetchFn.llamadas[0];
  assert.equal(llamada.version, "2025-09-03");
  assert.deepEqual(llamada.body.parent, { type: "data_source_id", data_source_id: DEFAULT_DS_PROYECTOS });
  assert.equal(llamada.body.template.template_id, "tpl1");
  assert.equal(llamada.body.properties.Estado.status.name, "Sin empezar");
});

test("rechaza estados y prioridades que no existen en Notion", async () => {
  const fetchFn = mockFetch(() => ({}));
  await assert.rejects(() => ejecutarAccionProyectos(env, "actualizar_tarea_proyecto", { page_id: "t1", estado: "Hecha" }, fetchFn));
  await assert.rejects(() => ejecutarAccionProyectos(env, "crear_tarea_proyecto", { nombre: "x", prioridad: "Urgente" }, fetchFn));
});

test("completar un bloque pasa la tarea a Listo y cierra la padre si todas las subtareas están listas", async () => {
  const estados = { s1: "Listo", s2: "Sin empezar", t2: "En curso" };
  const fetchFn = mockFetch((url, method, body) => {
    const id = url.split("/pages/")[1];
    if (method === "PATCH") {
      estados[id] = body.properties.Estado.status.name;
      return {};
    }
    if (id === "t2") return pagTarea("t2", "Historias", estados.t2, { subs: ["s1", "s2"] });
    return pagTarea(id, id, estados[id], { padre: "t2" });
  });
  const res = await actualizarEstadoTareaDesdePlanificador(env, "s2", true, "Sin empezar", fetchFn);
  assert.equal(res.estado, "Listo");
  assert.equal(res.padreCerrada, "t2");
  assert.equal(estados.t2, "Listo");
});

test("reabrir un bloque devuelve la tarea a su estado anterior", async () => {
  const fetchFn = mockFetch(() => ({}));
  const res = await actualizarEstadoTareaDesdePlanificador(env, "t1", false, "En curso", fetchFn);
  assert.equal(res.estado, "En curso");
  assert.equal(fetchFn.llamadas.length, 1);
});
