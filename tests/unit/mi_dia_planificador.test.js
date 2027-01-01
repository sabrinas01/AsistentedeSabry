const fs = require("fs");
const path = require("path");
const { construirMiDiaTB, construirPayloadTimeBlock } = require("../../src/utils/time_blocking_logic.js");

const leer = (ruta) => fs.readFileSync(path.join(__dirname, "../..", ruta), "utf8");
const bloque = (id, ini, fin, extra = {}) => ({ id, titulo: id, inicio_min: ini, fin_min: fin, ...extra });
const resumen = (filas) => filas.map((f) => `${f.tipo}:${f.inicio_min}-${f.fin_min}`);

describe("construirMiDiaTB", () => {
  const bloques = [bloque("tarde", 900, 960), bloque("gym", 480, 540), bloque("almuerzo", 780, 840)];

  test("hoy: huecos desde las 00:00 hasta ahora y lo que viene aparte", () => {
    const { filas, masTarde } = construirMiDiaTB(bloques, 0, 13 * 60 + 5);
    expect(resumen(filas)).toEqual(["hueco:0-480", "bloque:480-540", "hueco:540-780", "bloque:780-840"]);
    expect(filas[3].actual).toBe(true);
    expect(masTarde.map((f) => f.bloque.id)).toEqual(["tarde"]);
  });

  test("hoy sin bloques: un único hueco hasta el último cuarto de hora cumplido", () => {
    expect(resumen(construirMiDiaTB([], 0, 607).filas)).toEqual(["hueco:0-600"]);
    expect(construirMiDiaTB([], 0, 10).filas).toEqual([]);
  });

  test("ayer: el día completo", () => {
    const { filas, masTarde } = construirMiDiaTB([bloque("a", 480, 540)], -1, 60);
    expect(resumen(filas)).toEqual(["hueco:0-480", "bloque:480-540", "hueco:540-1440"]);
    expect(masTarde).toEqual([]);
  });

  test("mañana: solo lo planificado", () => {
    expect(resumen(construirMiDiaTB(bloques, 1, 900).filas)).toEqual(["bloque:480-540", "bloque:780-840", "bloque:900-960"]);
  });

  test("solapados y horarios fuera de la grilla de 15 minutos no generan huecos falsos", () => {
    const datos = [bloque("largo", 0, 600), bloque("dentro", 60, 120), bloque("raro", 605, 625), bloque("x", 700, 720, { _eliminado: true })];
    expect(resumen(construirMiDiaTB(datos, 0, 660).filas)).toEqual(["bloque:0-600", "bloque:60-120", "bloque:605-625", "hueco:630-660"]);
  });

  test("lo anotado en un hueco se guarda como hecho", () => {
    expect(construirPayloadTimeBlock({ titulo: "Leí", fecha: "2027-01-01", inicio_min: 0, fin_min: 60, completado: true }).payload.completado).toBe(true);
  });
});

describe("planificador.html en celular", () => {
  const html = leer("planificador.html");
  const doc = new DOMParser().parseFromString(html, "text/html");

  test("abre en Mi día y las pestañas son Mi día, Pendientes y 2 minutos", () => {
    expect(doc.getElementById("widget-time-blocking").dataset.mobileView).toBe("dia");
    expect([...doc.querySelectorAll("#tb-mobile-tabs [role=tab]")].map((t) => t.textContent.trim())).toEqual(["Mi día", "Pendientes", "2 minutos"]);
    expect(doc.getElementById("tb-ver-grilla").textContent.trim()).toBe("Ver grilla");
    expect(doc.getElementById("tb-volver-midia")).not.toBeNull();
  });

  test("el panel de acciones contiene las 5 acciones", () => {
    const textos = [...doc.querySelectorAll("#tb-acciones > button")].map((b) => b.textContent);
    expect(textos).toHaveLength(5);
    ["Nuevo bloque manual", "Contame tu día", "Hs que dormí", "Salida no agendada", "Resumen semanal"].forEach((accion) => {
      expect(textos.some((t) => t.includes(accion))).toBe(true);
    });
  });
});

test("en celular el aviso flotante de pausa no tapa el Planificador", () => {
  expect(leer("src/styles/input.css")).toMatch(/body\.pagina-planificador #ss-toast-pausa \{\s*display: none;/);
});
