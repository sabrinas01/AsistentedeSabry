/**
 * Smoke test de proyectos.html: carga el HTML real y los scripts del módulo en
 * jsdom, inyecta datos como lo haría realtime_bridge y verifica que las dos
 * vistas y los modales se rendericen sin errores.
 */
const fs = require("fs");
const path = require("path");
const { TextEncoder, TextDecoder } = require("util");
global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;
const { JSDOM } = require("jsdom");

const RAIZ = path.join(__dirname, "..", "..");

function cargarPagina() {
  const html = fs.readFileSync(path.join(RAIZ, "proyectos.html"), "utf8")
    .replace(/<script src="[^"]+"><\/script>/g, "");
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://localhost/proyectos.html" });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(RAIZ, "src/utils/proyectos_logic.js"), "utf8"));
  w.eval(fs.readFileSync(path.join(RAIZ, "src/utils/proyectos_page.js"), "utf8"));
  w.eval(`
    proyectosData.push(
      { id: "p1", nombre: "Sitio web AF", estado: "En curso", prioridad: "Alta", equipo: [], url: "https://www.notion.so/p1" },
      { id: "p2", nombre: "Fliga", estado: "Sin empezar", prioridad: "", equipo: [] }
    );
    tareasProyectosData.push(
      { id: "t1", nombre: "agregar GA4", estado: "Sin empezar", prioridad: "Alta", proyecto_id: "p1" },
      { id: "t2", nombre: "historias", estado: "En curso", prioridad: "Media", proyecto_id: "p1" },
      { id: "s1", nombre: "HU contacto", estado: "Listo", padre_id: "t2" }
    );
    proyectosPlantillas.push({ id: "tpl1", nombre: "Nuevo proyecto ágil" });
  `);
  return w;
}

describe("proyectos.html", () => {
  test("el sidebar marca Proyectos como activo", () => {
    const html = fs.readFileSync(path.join(RAIZ, "proyectos.html"), "utf8");
    expect(html).toMatch(/<a href="proyectos.html" class="[^"]*text-\[#ff5f52\]/);
  });

  test("renderiza la vista por estado con las 4 columnas", () => {
    const w = cargarPagina();
    w.renderizarProyectos();
    const cols = w.document.querySelectorAll("#proy-columnas-estado > section");
    expect(cols.length).toBe(4);
    expect(w.document.getElementById("proy-columnas-estado").textContent).toContain("Sitio web AF");
    expect(w.document.getElementById("proy-columnas-estado").textContent).toContain("0/2 tareas");
  });

  test("renderiza el tablero agrupado por prioridad con subtareas", () => {
    const w = cargarPagina();
    w.cambiarVistaProyectos("tablero");
    const tablero = w.document.getElementById("proy-tablero");
    expect(tablero.querySelectorAll("section").length).toBe(1);
    expect(tablero.textContent).toContain("Alta");
    expect(tablero.textContent).toContain("1/1 subtareas");
  });

  test("abre el modal de nuevo proyecto con las plantillas y el de tarea con subtareas", () => {
    const w = cargarPagina();
    w.renderizarProyectos();
    w.abrirModalProyecto();
    expect(w.document.querySelectorAll('input[name="proy-plantilla"]').length).toBe(2);
    w.abrirModalTarea("t2");
    expect(w.document.getElementById("tarea-subtareas-wrap").classList.contains("hidden")).toBe(false);
    expect(w.document.getElementById("tarea-subtareas").textContent).toContain("HU contacto");
  });
});
