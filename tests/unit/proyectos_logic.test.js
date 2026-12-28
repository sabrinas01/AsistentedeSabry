const L = require("../../src/utils/proyectos_logic");

const proyectos = [
  { id: "p1", nombre: "Sitio web", estado: "En curso" },
  { id: "p2", nombre: "Tribu del papel", estado: "En espera" },
  { id: "p3", nombre: "NFA", estado: "Listo" },
  { id: "p4", nombre: "Fliga", estado: "Sin empezar" },
];

const tareas = [
  { id: "t1", nombre: "GA4", estado: "Sin empezar", prioridad: "Alta", proyecto_id: "p1" },
  { id: "t2", nombre: "Historias", estado: "En curso", prioridad: "Media", proyecto_id: "p1" },
  { id: "s1", nombre: "HU contacto", estado: "Listo", padre_id: "t2" },
  { id: "s2", nombre: "HU servicios", estado: "Sin empezar", padre_id: "t2" },
  { id: "t3", nombre: "Mejoras", estado: "Listo", prioridad: "Media", proyecto_id: "p1" },
  { id: "t4", nombre: "PRD", estado: "Sin empezar", proyecto_id: "p2" },
  { id: "t5", nombre: "Actualizar template", estado: "Sin empezar" },
];

describe("ProyectosLogic", () => {
  test("agrupa los proyectos en las 4 columnas de estado, en orden fijo", () => {
    const g = L.agruparProyectosPorEstado(proyectos);
    expect(g.map((c) => c.estado)).toEqual(["Sin empezar", "En espera", "En curso", "Listo"]);
    expect(g[2].proyectos.map((p) => p.id)).toEqual(["p1"]);
  });

  test("el avance cuenta solo tareas de primer nivel", () => {
    expect(L.avanceProyecto("p1", tareas)).toEqual({ listas: 1, total: 3, porcentaje: 33 });
    expect(L.avanceProyecto("p4", tareas)).toEqual({ listas: 0, total: 0, porcentaje: 0 });
  });

  test("el tablero agrupa por prioridad, oculta listas y suma la columna Sin proyecto", () => {
    const t = L.construirTablero(proyectos, tareas);
    expect(t.map((c) => c.nombre)).toEqual(["Sitio web", "Tribu del papel", "Sin proyecto"]);
    const web = t[0];
    expect(web.grupos.map((g) => g.prioridad)).toEqual(["Alta", "Media"]);
    expect(web.listasOcultas).toBe(1);
    const historias = web.grupos[1].tareas[0];
    expect(historias.sub).toMatchObject({ listas: 1, total: 2 });
    expect(t[1].grupos[0].prioridad).toBe("Sin prioridad");
  });

  test("el tablero puede mostrar todos los proyectos y las tareas listas", () => {
    const t = L.construirTablero(proyectos, tareas, { ocultarListas: false, estadosProyecto: [] });
    expect(t.length).toBe(5);
    expect(t[0].listasOcultas).toBe(0);
  });

  test("valida proyecto: nombre obligatorio y fechas en orden", () => {
    expect(L.validarProyecto({ nombre: "" }).ok).toBe(false);
    expect(L.validarProyecto({ nombre: "X", fecha_inicio: "2026-12-28", fecha_fin: "2026-12-01" }).errors.fechas).toBeTruthy();
    const ok = L.validarProyecto({ nombre: " Portfolio ", prioridad: "Alta", plantilla_id: "tpl" });
    expect(ok.ok).toBe(true);
    expect(ok.data).toMatchObject({ nombre: "Portfolio", estado: "Sin empezar", plantilla_id: "tpl" });
  });

  test("valida tarea: rechaza estados que no existen en Notion", () => {
    expect(L.validarTarea({ nombre: "x", estado: "Hecha" }).ok).toBe(false);
    expect(L.validarTarea({ nombre: "x", estado: "Listo", padre_id: "t2" }).data.padre_id).toBe("t2");
  });

  test("formatea fechas del proyecto", () => {
    expect(L.textoFechasProyecto({ fecha_inicio: "2025-04-09", fecha_fin: "2025-04-30" })).toBe("09/04/2025 → 30/04/2025");
    expect(L.textoFechasProyecto({})).toBe("Sin fechas");
  });
});
