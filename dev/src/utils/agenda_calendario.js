/**
 * Agenda unificada (agenda-personal.html): junta los eventos de Notion
 * ("Eventos y Recordatorios únicos") con los calendarios externos por enlace
 * ICS (Google Calendar y Outlook) que lee el Worker en /api/agenda/calendario.
 *
 * La lógica pura (fechas, filtros, celdas del mes) está separada del DOM para
 * testearla con Jest (tests/unit/agenda_calendario.test.js). Solo lectura:
 * los eventos externos no se editan desde la app.
 */
(function (root) {
  const OCULTOS_KEY = "asistente_sabry:agenda_calendarios_ocultos_v1";
  const CACHE_KEY_PREFIX = "asistente_sabry:agenda_calendario_v1:";
  const NOTION_CAL = {
    id: "notion",
    nombre: "Eventos y Recordatorios únicos",
    grupo: "Notion",
    color: "#ff5f52",
    oculto_por_defecto: false,
    ok: true,
    error: "",
  };
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const RE_COLOR = /^#[0-9a-fA-F]{6}$/;

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  /** Día de hoy (AAAA-MM-DD) en hora de Argentina (UTC-03:00, sin horario de verano). */
  function hoyArgentinaIso(ahoraMs = Date.now()) {
    const d = new Date(ahoraMs - 3 * 3600000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }

  function sumarDias(iso, dias) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + dias));
    return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
  }

  /** 0 = lunes … 6 = domingo. */
  function diaSemanaLunes(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  }

  /** Primer y último día de la grilla del mes (semanas completas de lunes a domingo). */
  function rangoGrillaMes(anio, mes) {
    const primero = `${anio}-${pad(mes)}-01`;
    const desde = sumarDias(primero, -diaSemanaLunes(primero));
    const ultimo = sumarDias(mes === 12 ? `${anio + 1}-01-01` : `${anio}-${pad(mes + 1)}-01`, -1);
    const hasta = sumarDias(ultimo, 6 - diaSemanaLunes(ultimo));
    return { desde, hasta };
  }

  function tituloMes(anio, mes) {
    const n = MESES[mes - 1] || "";
    return `${n.charAt(0).toUpperCase()}${n.slice(1)} ${anio}`;
  }

  function fechaDe(valor) {
    return String(valor || "").slice(0, 10);
  }

  function esTodoElDia(valor) {
    return Boolean(valor) && !String(valor).includes("T");
  }

  /**
   * Pasa la respuesta del Worker a una sola lista de eventos con la misma forma:
   * { id, calendario, nombre, inicio, fin, todo_el_dia, lugar, fuente, original }.
   */
  function normalizarEventos(resp) {
    const r = resp || {};
    const notion = (r.eventosNotion || []).map((e) => ({
      id: e.id || "",
      calendario: "notion",
      nombre: e.nombre || "Evento",
      inicio: e.fecha_inicio || "",
      fin: e.fecha_fin || "",
      todo_el_dia: esTodoElDia(e.fecha_inicio),
      lugar: "",
      fuente: "notion",
      original: e,
    }));
    const ics = (r.eventosIcs || []).map((e) => ({
      id: e.id || "",
      calendario: e.calendario || "",
      nombre: e.nombre || "(sin título)",
      inicio: e.inicio || "",
      fin: e.fin || "",
      todo_el_dia: Boolean(e.todo_el_dia),
      lugar: e.lugar || "",
      fuente: "ics",
      original: e,
    }));
    return notion.concat(ics).filter((e) => e.inicio);
  }

  /** Notion primero, después los calendarios ICS en el orden del secreto. */
  function calendariosDisponibles(resp) {
    const r = resp || {};
    const notion = { ...NOTION_CAL, ok: !r.notion || r.notion.ok !== false, error: (r.notion && r.notion.error) || "" };
    const otros = (r.calendarios || []).map((c) => ({
      id: String(c.id || ""),
      nombre: c.nombre || c.id || "Calendario",
      grupo: c.grupo || "Otros",
      color: RE_COLOR.test(String(c.color || "")) ? c.color : "#8e8e93",
      oculto_por_defecto: Boolean(c.oculto_por_defecto),
      ok: c.ok !== false,
      error: c.error || "",
    }));
    return [notion].concat(otros.filter((c) => c.id && c.id !== "notion"));
  }

  /**
   * Aviso para la usuaria cuando el secreto ICS_CALENDARS falta, está mal
   * armado o tiene calendarios descartados (el Worker dice cuál y por qué).
   */
  function textoAvisoConfig(resp) {
    const c = resp && resp.configCalendarios;
    if (!c) return "";
    if (c.error) return `Google y Outlook no se muestran: ${c.error}`;
    const errs = Array.isArray(c.errores) ? c.errores : [];
    if (!errs.length) return "";
    const detalle = errs
      .slice(0, 4)
      .map((e) => `calendario ${e.posicion}${e.id ? ` (${e.id})` : ""}: ${e.motivo}`)
      .join("; ");
    return `Revisá ICS_CALENDARS. ${errs.length === 1 ? "Un calendario quedó afuera" : `${errs.length} calendarios quedaron afuera`}: ${detalle}.`;
  }

  /** Días (AAAA-MM-DD) que ocupa un evento; los de varios días se repiten en cada uno. */
  function diasQueCubre(ev) {
    const ini = fechaDe(ev.inicio);
    let fin = fechaDe(ev.fin) || ini;
    if (!ini) return [];
    if (fin < ini) fin = ini;
    const out = [];
    let d = ini;
    while (d <= fin && out.length < 62) {
      out.push(d);
      d = sumarDias(d, 1);
    }
    return out;
  }

  function estaVisible(ev, ocultos) {
    return !(ocultos && ocultos.has && ocultos.has(ev.calendario));
  }

  /** Eventos de un día, visibles: primero los de día completo, después por hora. */
  function eventosDelDia(eventos, diaIso, ocultos) {
    return (eventos || [])
      .filter((ev) => estaVisible(ev, ocultos) && diasQueCubre(ev).includes(diaIso))
      .sort((a, b) => {
        if (a.todo_el_dia !== b.todo_el_dia) return a.todo_el_dia ? -1 : 1;
        return a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0;
      });
  }

  function horaDe(valor) {
    const m = String(valor || "").match(/T(\d{2}:\d{2})/);
    return m ? m[1] : "";
  }

  /** "Todo el día", "09:00 a 10:00" o "09:00". */
  function horaTexto(ev) {
    if (ev.todo_el_dia) return "Todo el día";
    const ini = horaDe(ev.inicio);
    const fin = horaDe(ev.fin);
    if (ini && fin && fin !== ini && fechaDe(ev.fin) === fechaDe(ev.inicio)) return `${ini} a ${fin}`;
    return ini || "Todo el día";
  }

  /** Celdas de la grilla del mes con los colores (máximo 3) de sus eventos visibles. */
  function construirCeldasMes(anio, mes, eventos, ocultos, calendarios, hoyIso) {
    const { desde, hasta } = rangoGrillaMes(anio, mes);
    const colores = {};
    (calendarios || []).forEach((c) => {
      colores[c.id] = c.color;
    });
    const prefijoMes = `${anio}-${pad(mes)}`;
    const celdas = [];
    for (let d = desde; d <= hasta; d = sumarDias(d, 1)) {
      const del = eventosDelDia(eventos, d, ocultos);
      const vistos = [];
      del.forEach((ev) => {
        const c = colores[ev.calendario] || "#8e8e93";
        if (!vistos.includes(c)) vistos.push(c);
      });
      celdas.push({
        iso: d,
        dia: Number(d.slice(8, 10)),
        enMes: d.startsWith(prefijoMes),
        esHoy: d === hoyIso,
        cantidad: del.length,
        colores: vistos.slice(0, 3),
      });
    }
    return celdas;
  }

  function leerOcultos(calendarios) {
    let guardado = null;
    try {
      const raw = localStorage.getItem(OCULTOS_KEY);
      guardado = raw ? JSON.parse(raw) : null;
    } catch (_e) {
      guardado = null;
    }
    const set = new Set(Array.isArray(guardado) ? guardado : []);
    if (!Array.isArray(guardado)) {
      (calendarios || []).forEach((c) => {
        if (c.oculto_por_defecto) set.add(c.id);
      });
    }
    return set;
  }

  function guardarOcultos(set) {
    try {
      localStorage.setItem(OCULTOS_KEY, JSON.stringify(Array.from(set)));
    } catch (_e) {
      /* sin almacenamiento: el filtro vale solo para esta visita */
    }
  }

  // ------------------------------------------------------------------ //
  // Red                                                                 //
  // ------------------------------------------------------------------ //

  async function pedirRango(desde, hasta, fetchFn) {
    const cfg = root.AsistenteConfig && root.AsistenteConfig.obtenerConfigEntorno ? root.AsistenteConfig.obtenerConfigEntorno() : {};
    const ses = root.AsistenteRT && root.AsistenteRT.sesionVigente ? root.AsistenteRT.sesionVigente() : null;
    const cacheKey = `${CACHE_KEY_PREFIX}${desde}_${hasta}`;
    const leerCache = () => {
      try {
        const raw = localStorage.getItem(cacheKey);
        return raw ? JSON.parse(raw) : null;
      } catch (_e) {
        return null;
      }
    };
    if (!cfg.apiBase || !ses || !ses.sessionToken) {
      const c = leerCache();
      return c ? { ...c, desdeCache: true } : { ok: false, sinSesion: true, error: "Iniciá sesión para ver tus otros calendarios." };
    }
    try {
      const url = `${cfg.apiBase}/api/agenda/calendario?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`;
      const resp = await (fetchFn || fetch)(url, { headers: { Authorization: `Bearer ${ses.sessionToken}` } });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.ok) throw new Error(json.error || `Error HTTP ${resp.status}`);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(json));
      } catch (_e) {
        /* caché llena: se sigue sin guardar */
      }
      return json;
    } catch (err) {
      const c = leerCache();
      if (c) return { ...c, desdeCache: true };
      return { ok: false, error: (err && err.message) || "No se pudieron leer los calendarios." };
    }
  }

  // ------------------------------------------------------------------ //
  // DOM                                                                 //
  // ------------------------------------------------------------------ //

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function filaEvento(ev, cal) {
    const color = (cal && cal.color) || "#8e8e93";
    const meta = [cal ? cal.nombre : "", ev.lugar].filter(Boolean).map(esc).join(" · ");
    return `<div class="ag-fila">
        <span class="ag-hora">${esc(horaTexto(ev))}</span>
        <div class="ag-cuerpo" style="border-left-color:${esc(color)}">
          <p class="ag-titulo">${esc(ev.nombre)}</p>
          ${meta ? `<p class="ag-meta">${meta}</p>` : ""}
        </div>
      </div>`;
  }

  const estado = {
    lista: { resp: null, eventos: [] },
    mes: { anio: 0, mes: 0, resp: null, eventos: [], sel: "" },
    calendarios: [NOTION_CAL],
    ocultos: new Set(),
    vista: "lista",
  };

  function mapaCalendarios() {
    const m = {};
    estado.calendarios.forEach((c) => {
      m[c.id] = c;
    });
    return m;
  }

  function renderChips() {
    const cont = document.getElementById("ag-chips");
    if (!cont) return;
    cont.innerHTML = estado.calendarios
      .map((c) => {
        const off = estado.ocultos.has(c.id);
        const aviso = c.ok ? "" : ` · no se pudo leer`;
        return `<button type="button" class="ag-chip${off ? " ag-chip-off" : ""}" aria-pressed="${off ? "false" : "true"}"
            data-cal="${esc(c.id)}" title="${esc(c.grupo)}${c.ok ? "" : `: ${esc(c.error)}`}">
            <span class="ag-punto" style="background:${off ? "#3f3f46" : esc(c.color)}"></span>${esc(c.nombre)}${esc(aviso)}
          </button>`;
      })
      .join("");
    cont.querySelectorAll("button[data-cal]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.getAttribute("data-cal");
        if (estado.ocultos.has(id)) estado.ocultos.delete(id);
        else estado.ocultos.add(id);
        guardarOcultos(estado.ocultos);
        renderTodo();
      });
    });
  }

  /** Eventos de otros calendarios dentro de cada tarjeta Ayer / Hoy / Mañana. */
  function renderListas() {
    const hoy = hoyArgentinaIso();
    const dias = { "eventos-ayer": sumarDias(hoy, -1), "eventos-hoy": hoy, "eventos-manana": sumarDias(hoy, 1) };
    const cals = mapaCalendarios();
    const notionOculto = estado.ocultos.has("notion");
    Object.keys(dias).forEach((prefijo) => {
      const listaNotion = document.getElementById(`list-${prefijo}`);
      if (listaNotion) listaNotion.style.display = notionOculto ? "none" : "";
      const cont = document.getElementById(`ext-${prefijo}`);
      if (!cont) return;
      const externos = eventosDelDia(estado.lista.eventos, dias[prefijo], estado.ocultos).filter((e) => e.fuente === "ics");
      if (!externos.length) {
        cont.innerHTML = "";
        return;
      }
      cont.innerHTML = `<p class="ag-subtitulo">Otros calendarios · ${externos.length}</p>${externos.map((e) => filaEvento(e, cals[e.calendario])).join("")}`;
    });
  }

  function renderMes() {
    const titulo = document.getElementById("cal-titulo");
    const grid = document.getElementById("cal-grid");
    if (!grid) return;
    const { anio, mes } = estado.mes;
    if (titulo) titulo.textContent = tituloMes(anio, mes);
    const hoy = hoyArgentinaIso();
    const celdas = construirCeldasMes(anio, mes, estado.mes.eventos, estado.ocultos, estado.calendarios, hoy);
    if (!estado.mes.sel || !celdas.some((c) => c.iso === estado.mes.sel)) {
      estado.mes.sel = celdas.some((c) => c.iso === hoy) ? hoy : `${anio}-${pad(mes)}-01`;
    }
    grid.innerHTML = celdas
      .map((c) => {
        const clases = ["ag-celda", c.enMes ? "" : "ag-celda-fuera", c.esHoy ? "ag-celda-hoy" : "", c.iso === estado.mes.sel ? "ag-celda-sel" : ""]
          .filter(Boolean)
          .join(" ");
        const puntos = c.colores.map((col) => `<span class="ag-punto" style="background:${esc(col)}"></span>`).join("");
        return `<button type="button" class="${clases}" data-dia="${c.iso}" aria-label="${c.dia} de ${MESES[Number(c.iso.slice(5, 7)) - 1]}, ${c.cantidad} eventos">
            <span>${c.dia}</span><span class="ag-puntos">${puntos}</span></button>`;
      })
      .join("");
    grid.querySelectorAll("button[data-dia]").forEach((b) => {
      b.addEventListener("click", () => {
        estado.mes.sel = b.getAttribute("data-dia");
        renderMes();
      });
    });
    renderDetalleDia();
  }

  function renderDetalleDia() {
    const cont = document.getElementById("cal-detalle");
    if (!cont) return;
    const sel = estado.mes.sel;
    const [, m, d] = sel.split("-").map(Number);
    const cals = mapaCalendarios();
    const items = eventosDelDia(estado.mes.eventos, sel, estado.ocultos);
    cont.innerHTML = `<h3 class="ag-detalle-titulo">${d} de ${MESES[m - 1]}</h3>${
      items.length ? items.map((e) => filaEvento(e, cals[e.calendario])).join("") : `<p class="ag-meta">Sin eventos ese día en los calendarios que tenés prendidos.</p>`
    }`;
  }

  function mostrarAviso(id, texto) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = texto || "";
    el.style.display = texto ? "" : "none";
  }

  function actualizarCalendarios(resp) {
    if (!resp || !resp.ok) return;
    estado.calendarios = calendariosDisponibles(resp);
    // La primera vez que llegan los calendarios se aplican los ocultos guardados
    // o, si nunca se tocó un filtro, los "oculto_por_defecto" del secreto.
    if (!estado._ocultosLeidos) {
      estado.ocultos = leerOcultos(estado.calendarios);
      estado._ocultosLeidos = true;
    }
  }

  function renderTodo() {
    renderChips();
    renderListas();
    if (estado.vista === "mes") renderMes();
  }

  async function cargarLista(fetchFn) {
    const hoy = hoyArgentinaIso();
    const resp = await pedirRango(sumarDias(hoy, -1), sumarDias(hoy, 1), fetchFn);
    if (resp.ok) {
      estado.lista = { resp, eventos: normalizarEventos(resp) };
      actualizarCalendarios(resp);
    }
    const avisoConfig = resp.ok ? textoAvisoConfig(resp) : "";
    const avisoCache = resp.ok && resp.desdeCache ? "Sin conexión: te muestro lo último que se leyó." : "";
    mostrarAviso("ag-aviso", resp.ok ? [avisoCache, avisoConfig].filter(Boolean).join(" ") : resp.error);
    renderTodo();
  }

  async function cargarMes(anio, mes, fetchFn) {
    estado.mes.anio = anio;
    estado.mes.mes = mes;
    const { desde, hasta } = rangoGrillaMes(anio, mes);
    const resp = await pedirRango(desde, hasta, fetchFn);
    if (estado.mes.anio !== anio || estado.mes.mes !== mes) return; // el usuario ya cambió de mes
    estado.mes.resp = resp;
    estado.mes.eventos = resp.ok ? normalizarEventos(resp) : [];
    if (resp.ok) actualizarCalendarios(resp);
    mostrarAviso("cal-aviso", resp.ok ? (resp.desdeCache ? "Sin conexión: te muestro lo último que se leyó." : "") : resp.error);
    renderTodo();
    renderMes();
  }

  function cambiarVista(vista) {
    estado.vista = vista === "mes" ? "mes" : "lista";
    const lista = document.getElementById("vista-lista");
    const mes = document.getElementById("vista-calendario");
    if (lista) lista.style.display = estado.vista === "lista" ? "" : "none";
    if (mes) mes.style.display = estado.vista === "mes" ? "" : "none";
    document.querySelectorAll("[data-vista]").forEach((b) => {
      const activo = b.getAttribute("data-vista") === estado.vista;
      b.classList.toggle("ag-tab-activa", activo);
      b.setAttribute("aria-selected", activo ? "true" : "false");
    });
    if (estado.vista === "mes") {
      if (!estado.mes.anio) {
        const hoy = hoyArgentinaIso();
        cargarMes(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)));
      } else {
        renderMes();
      }
    }
  }

  function moverMes(delta) {
    let { anio, mes } = estado.mes;
    if (!anio) {
      const hoy = hoyArgentinaIso();
      anio = Number(hoy.slice(0, 4));
      mes = Number(hoy.slice(5, 7));
    }
    if (delta === 0) {
      const hoy = hoyArgentinaIso();
      estado.mes.sel = hoy;
      return cargarMes(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)));
    }
    mes += delta;
    if (mes < 1) {
      mes = 12;
      anio -= 1;
    } else if (mes > 12) {
      mes = 1;
      anio += 1;
    }
    estado.mes.sel = "";
    return cargarMes(anio, mes);
  }

  function iniciarAgendaUnificada() {
    if (typeof document === "undefined") return;
    estado.ocultos = leerOcultos(estado.calendarios);
    document.querySelectorAll("[data-vista]").forEach((b) => {
      b.addEventListener("click", () => cambiarVista(b.getAttribute("data-vista")));
    });
    const prev = document.getElementById("cal-prev");
    const next = document.getElementById("cal-next");
    const hoyBtn = document.getElementById("cal-hoy");
    if (prev) prev.addEventListener("click", () => moverMes(-1));
    if (next) next.addEventListener("click", () => moverMes(1));
    if (hoyBtn) hoyBtn.addEventListener("click", () => moverMes(0));
    renderChips();
    cargarLista();
    // Si al abrir la página todavía no había sesión, se reintenta cuando la
    // app termina de sincronizar con el Worker (auth_shell.js emite el evento).
    root.addEventListener("asistente:sync-updated", (ev) => {
      const det = (ev && ev.detail) || {};
      if (det.fromCache) return;
      if (!estado.lista.resp) cargarLista();
      if (estado.vista === "mes" && (!estado.mes.resp || !estado.mes.resp.ok)) cargarMes(estado.mes.anio, estado.mes.mes);
    });
  }

  const api = {
    OCULTOS_KEY,
    hoyArgentinaIso,
    sumarDias,
    diaSemanaLunes,
    rangoGrillaMes,
    tituloMes,
    normalizarEventos,
    calendariosDisponibles,
    textoAvisoConfig,
    diasQueCubre,
    eventosDelDia,
    horaTexto,
    construirCeldasMes,
    leerOcultos,
    guardarOcultos,
    pedirRango,
    iniciarAgendaUnificada,
    renderListas,
    cambiarVista,
    moverMes,
    _estado: estado,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.AgendaCalendario = api;
})(typeof window !== "undefined" ? window : globalThis);
