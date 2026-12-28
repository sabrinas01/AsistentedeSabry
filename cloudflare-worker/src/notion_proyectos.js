/**
 * Módulo Proyectos: lectura y escritura de las bases "Proyectos" y
 * "Tareas de proyectos" (página "Mis proyectos" de Notion).
 *
 * - Los IDs tienen valores por defecto (mismo patrón que Accesos directos) y se
 *   pueden sobrescribir con secrets/vars del Worker.
 * - Crear un proyecto desde una plantilla de Notion usa la API de plantillas,
 *   que exige Notion-Version 2025-09-03 y un parent de tipo data_source_id.
 * - Regla de subtareas: cuando todas las subtareas de una tarea quedan en
 *   "Listo", la tarea padre pasa sola a "Listo".
 */

import { notionFetch, queryAllPages } from "./notion_write.js";

export const DEFAULT_DB_PROYECTOS = "384a38bb7a6e80629a2de3b914508498";
export const DEFAULT_DS_PROYECTOS = "384a38bb-7a6e-80ec-bb05-000b9cc17b9a";
export const DEFAULT_DB_TAREAS_PROYECTOS = "444a38bb7a6e81b7b93ccea524782855";

export const NOTION_VERSION_PLANTILLAS = "2025-09-03";

export const ESTADOS_PROYECTO = ["Sin empezar", "En espera", "En curso", "Listo"];
export const ESTADOS_TAREA = ["Sin empezar", "En curso", "Listo"];
export const PRIORIDADES = ["Alta", "Media", "Baja"];

// Plantillas conocidas (respaldo si la API de plantillas no responde).
export const PLANTILLAS_RESPALDO = [
  { id: "3b3a38bb-7a6e-80d3-a919-ddc838c29ca8", nombre: "Nuevo proyecto ágil" },
  { id: "3d9a38bb-7a6e-8034-9800-f9b2d0199f4d", nombre: "Nuevo proyecto ágil vacio" },
  { id: "384a38bb-7a6e-80a7-ab87-c2f37986d6b4", nombre: "Nuevo proyecto desde 0" },
];

function ids(env) {
  return {
    dbProyectos: env.NOTION_DB_PROYECTOS || DEFAULT_DB_PROYECTOS,
    dsProyectos: env.NOTION_DS_PROYECTOS || DEFAULT_DS_PROYECTOS,
    dbTareas: env.NOTION_DB_TAREAS_PROYECTOS || DEFAULT_DB_TAREAS_PROYECTOS,
  };
}

function titulo(prop, fallback = "") {
  const arr = prop?.title || [];
  return arr.map((t) => t.plain_text || "").join("").trim() || fallback;
}

function relIds(prop) {
  return (prop?.relation || []).map((r) => r.id).filter(Boolean);
}

function normId(id) {
  return String(id || "").replace(/-/g, "").toLowerCase();
}

function textoProp(valor, max = 2000) {
  return [{ text: { content: String(valor || "").slice(0, max) } }];
}

/** Convierte una página de "Proyectos" al formato que usa el frontend. */
export function mapearProyecto(p) {
  const pr = p.properties || {};
  return {
    id: p.id,
    url: p.url || "",
    nombre: titulo(pr["Nombre del proyecto"], "Proyecto sin nombre"),
    estado: pr.Estado?.status?.name || "Sin empezar",
    prioridad: pr.Prioridad?.select?.name || "",
    equipo: (pr.Equipo?.multi_select || []).map((o) => o.name).filter(Boolean),
    fecha_inicio: pr["Fecha de inicio"]?.date?.start || "",
    fecha_fin: pr["Fecha de finalización"]?.date?.start || "",
  };
}

/** Convierte una página de "Tareas de proyectos" al formato del frontend. */
export function mapearTarea(p) {
  const pr = p.properties || {};
  const estado = pr.Estado?.status?.name || "Sin empezar";
  return {
    id: p.id,
    url: p.url || "",
    nombre: titulo(pr.Tarea, "Tarea sin nombre"),
    estado,
    grupo_estado: estado === "Listo" ? "complete" : "",
    prioridad: pr.Prioridad?.select?.name || "",
    fecha: pr.Fecha?.date?.start || "",
    proyecto_id: relIds(pr.Proyecto)[0] || "",
    padre_id: relIds(pr["Tarea padre"])[0] || "",
    subtareas_ids: relIds(pr.Subtareas),
  };
}

/**
 * Tareas que entran a la bandeja del Planificador: estado Sin empezar o En curso.
 * Una tarea con subtareas no entra; entran sus subtareas.
 */
export function tareasParaBandeja(tareas, proyectos = []) {
  const nombrePorId = new Map(proyectos.map((p) => [normId(p.id), p.nombre]));
  const porId = new Map(tareas.map((t) => [normId(t.id), t]));
  return tareas
    .filter((t) => (t.estado === "Sin empezar" || t.estado === "En curso"))
    .filter((t) => !(t.subtareas_ids && t.subtareas_ids.length))
    .map((t) => {
      const padre = t.padre_id ? porId.get(normId(t.padre_id)) : null;
      const proyectoId = t.proyecto_id || (padre && padre.proyecto_id) || "";
      return {
        ...t,
        proyecto_id: proyectoId,
        proyecto_nombre: nombrePorId.get(normId(proyectoId)) || "Sin proyecto",
        padre_nombre: padre ? padre.nombre : "",
      };
    });
}

async function listarPlantillas(env, fetchFn) {
  const { dsProyectos } = ids(env);
  try {
    const data = await notionFetch(env, `/data_sources/${dsProyectos}/templates?page_size=50`, "GET", null, fetchFn, NOTION_VERSION_PLANTILLAS);
    const lista = (data.templates || []).map((t) => ({ id: t.id, nombre: t.name || "Plantilla", por_defecto: Boolean(t.is_default) }));
    return lista.length ? lista : PLANTILLAS_RESPALDO;
  } catch (_e) {
    return PLANTILLAS_RESPALDO;
  }
}

export async function syncProyectos(env, fetchFn = fetch) {
  const { dbProyectos, dbTareas } = ids(env);
  const [projRaw, tareasRaw, plantillas] = await Promise.all([
    queryAllPages(env, dbProyectos, { sorts: [{ timestamp: "created_time", direction: "descending" }] }, fetchFn),
    queryAllPages(env, dbTareas, { sorts: [{ timestamp: "created_time", direction: "ascending" }] }, fetchFn),
    listarPlantillas(env, fetchFn),
  ]);
  const proyectosData = projRaw.map(mapearProyecto);
  const tareasProyectosData = tareasRaw.map(mapearTarea);
  return {
    proyectosData,
    tareasProyectosData,
    proyectosPlantillas: plantillas,
    proyectosOpciones: { estadosProyecto: ESTADOS_PROYECTO, estadosTarea: ESTADOS_TAREA, prioridades: PRIORIDADES },
  };
}

/** Datos para la bandeja del Planificador (se usan dentro de syncPlanificador). */
export async function syncTareasParaPlanificador(env, fetchFn = fetch) {
  const { dbProyectos, dbTareas } = ids(env);
  const [projRaw, tareasRaw] = await Promise.all([
    queryAllPages(env, dbProyectos, {}, fetchFn),
    queryAllPages(env, dbTareas, {}, fetchFn),
  ]);
  const proyectos = projRaw.map(mapearProyecto);
  const tareas = tareasRaw.map(mapearTarea);
  return { tareas, bandeja: tareasParaBandeja(tareas, proyectos) };
}

function propsProyecto(datos, parcial) {
  const props = {};
  if (!parcial || datos.nombre !== undefined) {
    const nombre = String(datos.nombre || "").trim();
    if (!nombre) throw new Error("Falta el nombre del proyecto.");
    props["Nombre del proyecto"] = { title: textoProp(nombre, 200) };
  }
  if (datos.estado !== undefined) {
    if (!ESTADOS_PROYECTO.includes(datos.estado)) throw new Error(`Estado de proyecto inválido: '${datos.estado}'.`);
    props.Estado = { status: { name: datos.estado } };
  }
  if (datos.prioridad !== undefined) {
    if (datos.prioridad && !PRIORIDADES.includes(datos.prioridad)) throw new Error(`Prioridad inválida: '${datos.prioridad}'.`);
    props.Prioridad = { select: datos.prioridad ? { name: datos.prioridad } : null };
  }
  if (datos.equipo !== undefined) {
    const lista = Array.isArray(datos.equipo) ? datos.equipo : (datos.equipo ? [datos.equipo] : []);
    props.Equipo = { multi_select: lista.map((n) => ({ name: String(n) })) };
  }
  if (datos.fecha_inicio !== undefined) props["Fecha de inicio"] = { date: datos.fecha_inicio ? { start: datos.fecha_inicio } : null };
  if (datos.fecha_fin !== undefined) props["Fecha de finalización"] = { date: datos.fecha_fin ? { start: datos.fecha_fin } : null };
  return props;
}

function propsTarea(datos, parcial) {
  const props = {};
  if (!parcial || datos.nombre !== undefined) {
    const nombre = String(datos.nombre || "").trim();
    if (!nombre) throw new Error("Falta el nombre de la tarea.");
    props.Tarea = { title: textoProp(nombre, 200) };
  }
  if (datos.estado !== undefined) {
    if (!ESTADOS_TAREA.includes(datos.estado)) throw new Error(`Estado de tarea inválido: '${datos.estado}'.`);
    props.Estado = { status: { name: datos.estado } };
  }
  if (datos.prioridad !== undefined) {
    if (datos.prioridad && !PRIORIDADES.includes(datos.prioridad)) throw new Error(`Prioridad inválida: '${datos.prioridad}'.`);
    props.Prioridad = { select: datos.prioridad ? { name: datos.prioridad } : null };
  }
  if (datos.fecha !== undefined) props.Fecha = { date: datos.fecha ? { start: datos.fecha } : null };
  if (datos.proyecto_id !== undefined) props.Proyecto = { relation: datos.proyecto_id ? [{ id: datos.proyecto_id }] : [] };
  if (datos.padre_id !== undefined) props["Tarea padre"] = { relation: datos.padre_id ? [{ id: datos.padre_id }] : [] };
  return props;
}

/**
 * Si la tarea tiene una tarea padre y todas las subtareas de esa padre están
 * en "Listo", la padre pasa a "Listo". Devuelve el id de la padre cerrada o "".
 */
export async function cerrarPadreSiCorresponde(env, tareaId, fetchFn = fetch) {
  const tarea = await notionFetch(env, `/pages/${tareaId}`, "GET", null, fetchFn);
  const padreId = relIds(tarea.properties?.["Tarea padre"])[0];
  if (!padreId) return "";
  const padre = await notionFetch(env, `/pages/${padreId}`, "GET", null, fetchFn);
  if (padre.properties?.Estado?.status?.name === "Listo") return "";
  const subIds = relIds(padre.properties?.Subtareas);
  if (!subIds.length) return "";
  for (const sid of subIds) {
    const sub = normId(sid) === normId(tareaId) ? tarea : await notionFetch(env, `/pages/${sid}`, "GET", null, fetchFn);
    if (sub.properties?.Estado?.status?.name !== "Listo") return "";
  }
  await notionFetch(env, `/pages/${padreId}`, "PATCH", { properties: { Estado: { status: { name: "Listo" } } } }, fetchFn);
  return padreId;
}

/** Cambia el estado de una tarea desde el Planificador (bloque completado o reabierto). */
export async function actualizarEstadoTareaDesdePlanificador(env, tareaId, completado, estadoAnterior, fetchFn = fetch) {
  const estado = completado ? "Listo" : (ESTADOS_TAREA.includes(estadoAnterior) && estadoAnterior !== "Listo" ? estadoAnterior : "Sin empezar");
  await notionFetch(env, `/pages/${tareaId}`, "PATCH", { properties: { Estado: { status: { name: estado } } } }, fetchFn);
  const padreCerrada = completado ? await cerrarPadreSiCorresponde(env, tareaId, fetchFn) : "";
  return { estado, padreCerrada };
}

export const ACCIONES_PROYECTOS = new Set([
  "crear_proyecto",
  "actualizar_proyecto",
  "crear_tarea_proyecto",
  "actualizar_tarea_proyecto",
]);

export async function ejecutarAccionProyectos(env, accion, datos = {}, fetchFn = fetch) {
  const { dbTareas, dsProyectos } = ids(env);
  const pid = String(datos.page_id || "").trim();
  switch (accion) {
    case "crear_proyecto": {
      const props = propsProyecto({ estado: "Sin empezar", ...datos }, false);
      const body = {
        parent: { type: "data_source_id", data_source_id: dsProyectos },
        properties: props,
      };
      const plantillaId = String(datos.plantilla_id || "").trim();
      if (plantillaId) {
        body.template = { type: "template_id", template_id: plantillaId, timezone: "America/Argentina/San_Juan" };
      }
      const res = await notionFetch(env, "/pages", "POST", body, fetchFn, NOTION_VERSION_PLANTILLAS);
      return { ok: true, id: res.id, accion, proyecto: mapearProyecto(res) };
    }
    case "actualizar_proyecto": {
      if (!pid) throw new Error("Falta page_id.");
      const props = propsProyecto(datos, true);
      const res = await notionFetch(env, `/pages/${pid}`, "PATCH", { properties: props }, fetchFn);
      return { ok: true, id: pid, accion, proyecto: mapearProyecto(res) };
    }
    case "crear_tarea_proyecto": {
      const props = propsTarea({ estado: "Sin empezar", ...datos }, false);
      const res = await notionFetch(env, "/pages", "POST", { parent: { database_id: dbTareas }, properties: props }, fetchFn);
      return { ok: true, id: res.id, accion, tarea: mapearTarea(res) };
    }
    case "actualizar_tarea_proyecto": {
      if (!pid) throw new Error("Falta page_id.");
      const props = propsTarea(datos, true);
      const res = await notionFetch(env, `/pages/${pid}`, "PATCH", { properties: props }, fetchFn);
      const padreCerrada = datos.estado === "Listo" ? await cerrarPadreSiCorresponde(env, pid, fetchFn) : "";
      return { ok: true, id: pid, accion, tarea: mapearTarea(res), padre_cerrada: padreCerrada };
    }
    default:
      throw new Error(`Acción desconocida: '${accion}'.`);
  }
}
