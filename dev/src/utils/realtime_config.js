/**
 * Configuración de entornos (Production vs Develop) para la API en tiempo real
 * de Cloudflare Workers y Google Identity Services.
 */
(function (root) {
  const DEFAULTS = {
    production: {
      apiBase: "https://asistente-sabry-api-prod.sabridev01.workers.dev",
      googleClientId: "1096859900767-gqdteim6cai8gsa8qsoc3kgtufdbi16o.apps.googleusercontent.com",
    },
    develop: {
      apiBase: "https://asistente-sabry-api-dev.sabridev01.workers.dev",
      googleClientId: "1096859900767-gqdteim6cai8gsa8qsoc3kgtufdbi16o.apps.googleusercontent.com",
    },
  };

  function detectarEntorno() {
    if (typeof window !== "undefined" && window.location) {
      const host = window.location.hostname || "";
      const path = typeof window.location.pathname === "string" ? window.location.pathname : "";
      if (host === "localhost" || host === "127.0.0.1" || path.includes("/dev/")) {
        return "develop";
      }
    }
    return "production";
  }

  function esApiBasePermitida(urlStr, env) {
    const raw = String(urlStr || "").trim().replace(/\/+$/, "");
    if (!raw) return false;
    try {
      const u = new URL(raw);
      if (u.protocol === "https:" && (u.hostname === "asistente-sabry-api-prod.sabridev01.workers.dev" || u.hostname === "asistente-sabry-api-dev.sabridev01.workers.dev")) {
        return true;
      }
      if (env === "develop" && u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
        return true;
      }
    } catch (_e) {}
    return false;
  }

  function obtenerConfigEntorno() {
    const env = detectarEntorno();
    const base = DEFAULTS[env] || DEFAULTS.production;
    let lsApi = "";
    let lsClient = "";
    try {
      const candApi = localStorage.getItem(`asistente_sabry:api_base_${env}`) || "";
      if (esApiBasePermitida(candApi, env)) lsApi = candApi;
      lsClient = localStorage.getItem("asistente_sabry:google_client_id") || "";
    } catch (_e) {}
    const override = (typeof window !== "undefined" && window.ASISTENTE_CONFIG) || {};
    return {
      env,
      apiBase: (override.apiBase || lsApi || base.apiBase || "").replace(/\/+$/, ""),
      googleClientId: override.googleClientId || lsClient || base.googleClientId || "",
    };
  }

  const api = { DEFAULTS, detectarEntorno, esApiBasePermitida, obtenerConfigEntorno };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.AsistenteConfig = api;
})(typeof window !== "undefined" ? window : globalThis);
