const {
  normalizarUrlAcceso,
  validarAccesoDirecto,
  filtrarAccesosDirectos,
} = require("../../src/utils/accesos_directos_logic");

describe("AccesosDirectosLogic", () => {
  describe("normalizarUrlAcceso", () => {
    test("acepta https:// y http:// válidos", () => {
      expect(normalizarUrlAcceso("https://contras.ai.studio/")).toBe("https://contras.ai.studio/");
      expect(normalizarUrlAcceso("http://localhost:8080/test")).toBe("http://localhost:8080/test");
    });

    test("antepone https:// cuando falta esquema", () => {
      expect(normalizarUrlAcceso("notion.so/mi-pagina")).toBe("https://notion.so/mi-pagina");
    });

    test("rechaza esquemas inseguros y URLs inválidas", () => {
      expect(normalizarUrlAcceso("javascript:alert(1)")).toBe("");
      expect(normalizarUrlAcceso("data:text/html,<script>")).toBe("");
      expect(normalizarUrlAcceso("solo-texto")).toBe("");
      expect(normalizarUrlAcceso("")).toBe("");
    });
  });

  describe("validarAccesoDirecto", () => {
    test("valida campos obligatorios y normaliza valores", () => {
      const res = validarAccesoDirecto({
        titulo: "  Mi Bóveda  ",
        descripcion: "  Acceso rápido  ",
        url: "contras.ai.studio",
      });
      expect(res.ok).toBe(true);
      expect(res.data).toEqual({
        titulo: "Mi Bóveda",
        descripcion: "Acceso rápido",
        url: "https://contras.ai.studio/",
      });
    });

    test("permite descripción vacía pero exige título y URL válida", () => {
      expect(validarAccesoDirecto({ titulo: "", descripcion: "", url: "https://a.com" }).ok).toBe(false);
      expect(validarAccesoDirecto({ titulo: "Test", descripcion: "", url: "" }).ok).toBe(false);
      expect(validarAccesoDirecto({ titulo: "Test", descripcion: "", url: "https://a.com" }).ok).toBe(true);
    });
  });

  describe("filtrarAccesosDirectos", () => {
    const lista = [
      {
        titulo: "ClaveFuerte — Bóveda Personal de Contraseñas",
        descripcion: "Acceso cifrado a tus credenciales.",
        categoria: "Contraseñas",
        url: "https://contras.ai.studio/",
      },
      {
        titulo: "Notion Hub",
        descripcion: "Base principal de documentación",
        categoria: "Mis accesos",
        url: "https://notion.so",
      },
    ];

    test("filtra sin distinguir mayúsculas ni tildes", () => {
      expect(filtrarAccesosDirectos(lista, "boveda")).toHaveLength(1);
      expect(filtrarAccesosDirectos(lista, "DOCUMENTACION")).toHaveLength(1);
      expect(filtrarAccesosDirectos(lista, "contrasenas")).toHaveLength(1);
      expect(filtrarAccesosDirectos(lista, "")).toHaveLength(2);
      expect(filtrarAccesosDirectos(lista, "inexistente")).toHaveLength(0);
    });
  });
});
