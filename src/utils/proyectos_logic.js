/**
 * Lógica pura del módulo Proyectos (agrupar proyectos por estado, armar el
 * tablero de tareas por proyecto y prioridad, avance de subtareas y validación
 * de formularios). Compatible con navegador (window.ProyectosLogic) y Jest.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ProyectosLogic = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  const ESTADOS_PROYECTO = ["Sin empezar", "En espera", "En curso", "Listo"];
  const ESTADOS_TAREA = ["Sin empezar", "En curso", "Listo"];
  const PRIORIDADES = ["Alta", "Media", "Baja"];
  const GRUPOS_PRIORIDAD = ["Alta", "Media", "Baja", "Sin prioridad"];
  const SIN_PROYECTO = "Sin proyecto";

  function _norm(id) {
    return String(id || "").replace(/-/g, "").toLowerCase();
  }

  function _lista(x) {
    return Array.isArray(x) ? x.filter(Boolean) : [];
  }

  /** Devuelve [{ estado, proyectos }] en el orden fijo de estados. */
  function agruparProyectosPorEstado(proyectos) {
    const lista = _lista(proyectos);
    return ESTADOS_PROYECTO.map((estado) => ({
      estado,
      proyectos: lista.filter((p) => (ESTADOS_PROYECTO.includes(p.estado) ? p.estado : "Sin empezar") === estado),
    }));
  }

  /** Avance de un proyecto: tareas de primer nivel listas sobre el total. */
  function avanceProyecto(proyectoId, tareas) {
    const propias = _lista(tareas).filter((t) => _norm(t.proyecto_id) === _norm(proyectoId) && !t.padre_id);
    const listas = propias.filter((t) => t.estado === "Listo").length;
    return { listas, total: propias.length, porcentaje: propias.length ? Math.round((100 * listas) / propias.length) : 0 };
  }

  /** Subtareas de una tarea y cuántas están listas. */
  function subtareasDe(tareaId, tareas) {
    const subs = _lista(tareas).filter((t) => _norm(t.padre_id) === _norm(tareaId));
    return { subtareas: subs, listas: subs.filter((t) => t.estado === "Listo").length, total: subs.length };
  }

  /**
   * Tablero: una columna por proyecto (más "Sin proyecto" si hace falta), con
   * las tareas de primer nivel agrupadas por prioridad. Por defecto oculta las
   * tareas listas y muestra solo proyectos En curso y En espera.
   */
  function construirTablero(proyectos, tareas, { ocultarListas = true, estadosProyecto = ["En curso", "En espera"] } = {}) {
    const listaP = _lista(proyectos);
    const listaT = _lista(tareas);
    const filtrados = estadosProyecto && estadosProyecto.length
      ? listaP.filter((p) => estadosProyecto.includes(p.estado))
      : listaP;
    const columnas = filtrados.map((p) => ({ id: p.id, nombre: p.nombre, estado: p.estado, url: p.url || "" }));
    const idsVisibles = new Set(columnas.map((c) => _norm(c.id)));
    const idsExistentes = new Set(listaP.map((p) => _norm(p.id)));
    const sueltas = listaT.filter((t) => !t.padre_id && (!t.proyecto_id || !idsExistentes.has(_norm(t.proyecto_id))));
    if (sueltas.length) columnas.push({ id: "", nombre: SIN_PROYECTO, estado: "", url: "" });

    return columnas.map((col) => {
      const propias = listaT.filter((t) => {
        if (t.padre_id) return false;
        if (!col.id) return !t.proyecto_id || !idsExistentes.has(_norm(t.proyecto_id));
        return _norm(t.proyecto_id) === _norm(col.id);
      });
      const visibles = ocultarListas ? propias.filter((t) => t.estado !== "Listo") : propias;
      const grupos = GRUPOS_PRIORIDAD.map((prioridad) => ({
        prioridad,
        tareas: visibles
          .filter((t) => (PRIORIDADES.includes(t.prioridad) ? t.prioridad : "Sin prioridad") === prioridad)
          .map((t) => ({ ...t, sub: subtareasDe(t.id, listaT) })),
      })).filter((g) => g.tareas.length);
      return {
        ...col,
        grupos,
        listasOcultas: ocultarListas ? propias.length - visibles.length : 0,
        visible: !col.id || idsVisibles.has(_norm(col.id)),
      };
    });
  }

  function _fechaValida(f) {
    return !f || /^\d{4}-\d{2}-\d{2}$/.test(String(f));
  }

  function validarProyecto(datos) {
    const d = datos || {};
    const errors = {};
    const nombre = String(d.nombre || "").trim();
    if (!nombre) errors.nombre = "Escribí el nombre del proyecto.";
    if (nombre.length > 200) errors.nombre = "El nombre puede tener hasta 200 caracteres.";
    if (d.estado && !ESTADOS_PROYECTO.includes(d.estado)) errors.estado = "Elegí un estado válido.";
    if (d.prioridad && !PRIORIDADES.includes(d.prioridad)) errors.prioridad = "Elegí una prioridad válida.";
    if (!_fechaValida(d.fecha_inicio) || !_fechaValida(d.fecha_fin)) errors.fechas = "Revisá el formato de las fechas.";
    if (d.fecha_inicio && d.fecha_fin && d.fecha_fin < d.fecha_inicio) errors.fechas = "La fecha de finalización no puede ser anterior a la de inicio.";
    const ok = Object.keys(errors).length === 0;
    return {
      ok,
      errors,
      data: ok ? {
        nombre,
        estado: d.estado || "Sin empezar",
        prioridad: d.prioridad || "",
        equipo: d.equipo ? [].concat(d.equipo).filter(Boolean) : [],
        fecha_inicio: d.fecha_inicio || "",
        fecha_fin: d.fecha_fin || "",
        plantilla_id: d.plantilla_id || "",
      } : null,
    };
  }

  function validarTarea(datos) {
    const d = datos || {};
    const errors = {};
    const nombre = String(d.nombre || "").trim();
    if (!nombre) errors.nombre = "Escribí el nombre de la tarea.";
    if (nombre.length > 200) errors.nombre = "El nombre puede tener hasta 200 caracteres.";
    if (d.estado && !ESTADOS_TAREA.includes(d.estado)) errors.estado = "Elegí un estado válido.";
    if (d.prioridad && !PRIORIDADES.includes(d.prioridad)) errors.prioridad = "Elegí una prioridad válida.";
    if (!_fechaValida(d.fecha)) errors.fecha = "Revisá el formato de la fecha.";
    const ok = Object.keys(errors).length === 0;
    return {
      ok,
      errors,
      data: ok ? {
        nombre,
        estado: d.estado || "Sin empezar",
        prioridad: d.prioridad || "",
        fecha: d.fecha || "",
        proyecto_id: d.proyecto_id || "",
        padre_id: d.padre_id || "",
      } : null,
    };
  }

  function formatearFecha(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  }

  function textoFechasProyecto(p) {
    const ini = formatearFecha(p && p.fecha_inicio);
    const fin = formatearFecha(p && p.fecha_fin);
    if (ini && fin) return `${ini} → ${fin}`;
    if (ini) return `Desde ${ini}`;
    if (fin) return `Hasta ${fin}`;
    return "Sin fechas";
  }

  return {
    ESTADOS_PROYECTO,
    ESTADOS_TAREA,
    PRIORIDADES,
    GRUPOS_PRIORIDAD,
    SIN_PROYECTO,
    agruparProyectosPorEstado,
    avanceProyecto,
    subtareasDe,
    construirTablero,
    validarProyecto,
    validarTarea,
    formatearFecha,
    textoFechasProyecto,
  };
});
