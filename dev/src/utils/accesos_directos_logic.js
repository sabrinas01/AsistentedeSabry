/**
 * Lógica pura para el módulo Accesos Directos (validación, normalización de URL y filtrado).
 * Compatible con navegador (window) y tests unitarios en Node/Jest (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AccesosDirectosLogic = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  function _normalizarTexto(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  /**
   * Normaliza y valida una URL para un acceso directo.
   * Acepta http:// y https:// (si no tiene esquema, antepone https://).
   * Rechaza esquemas inseguros (javascript:, data:, vbscript:, etc.).
   */
  function normalizarUrlAcceso(rawUrl) {
    const raw = String(rawUrl || "").trim();
    if (!raw) return "";
    if (/^(javascript|data|vbscript|file):/i.test(raw)) return "";

    const conEsquema = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(conEsquema);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
      if (!parsed.hostname || !parsed.hostname.includes(".")) {
        // Permitir localhost con o sin puerto
        if (parsed.hostname !== "localhost") return "";
      }
      return parsed.toString();
    } catch (_e) {
      return "";
    }
  }

  /**
   * Valida los 3 campos del formulario Nuevo Acceso: Título, Descripción y URL.
   * Devuelve { ok, errors, data }.
   */
  function validarAccesoDirecto(input = {}) {
    const titulo = String(input.titulo || "").trim();
    const descripcion = String(input.descripcion || "").trim();
    const urlNormalizada = normalizarUrlAcceso(input.url);
    const errors = {};

    if (!titulo) {
      errors.titulo = "Ingresá un título para el acceso directo.";
    } else if (titulo.length > 120) {
      errors.titulo = "El título no puede superar los 120 caracteres.";
    }

    if (descripcion.length > 300) {
      errors.descripcion = "La descripción no puede superar los 300 caracteres.";
    }

    if (!String(input.url || "").trim()) {
      errors.url = "Ingresá la URL del acceso directo.";
    } else if (!urlNormalizada) {
      errors.url = "Ingresá una URL válida (ej. https://ejemplo.com).";
    }

    const ok = Object.keys(errors).length === 0;
    return {
      ok,
      errors,
      data: ok
        ? {
            titulo,
            descripcion,
            url: urlNormalizada,
          }
        : null,
    };
  }

  /**
   * Filtra una lista de accesos directos por título, descripción, categoría o URL
   * de forma insensible a mayúsculas y tildes.
   */
  function filtrarAccesosDirectos(accesos, query) {
    const lista = Array.isArray(accesos) ? accesos : [];
    const q = _normalizarTexto(query);
    if (!q) return lista;

    return lista.filter((item) => {
      if (!item) return false;
      const campos = [item.titulo, item.descripcion, item.categoria, item.url]
        .map(_normalizarTexto)
        .join(" ");
      return campos.includes(q);
    });
  }

  return {
    normalizarUrlAcceso,
    validarAccesoDirecto,
    filtrarAccesosDirectos,
  };
});
