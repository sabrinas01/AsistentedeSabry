/**
 * Pantalla del módulo Proyectos (proyectos.html).
 * Los datos llegan por realtime_bridge (módulo "proyectos") a estos globales,
 * que el puente reemplaza en el lugar antes de llamar a renderizarProyectos().
 */
var proyectosData = [];
var tareasProyectosData = [];
var proyectosPlantillas = [];
var proyectosOpciones = {};

var _proyVista = "estado";
var _proyEstadoMovil = "En curso";
var _proyEditandoId = "";
var _tareaEditandoId = "";

const PROY_COLOR_ESTADO = {
    "Sin empezar": "#a1a1aa",
    "En espera": "#ffc777",
    "En curso": "#7fb3ff",
    "Listo": "#83da85",
};
const PROY_COLOR_PRIORIDAD = {
    Alta: { txt: "#ff8a80", bg: "rgba(255,95,82,0.14)" },
    Media: { txt: "#ffc777", bg: "rgba(255,185,97,0.14)" },
    Baja: { txt: "#83da85", bg: "rgba(52,199,89,0.14)" },
    "Sin prioridad": { txt: "#a1a1aa", bg: "rgba(255,255,255,0.06)" },
};

function toggleMenu() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("overlay");
    const isOpen = !sidebar.classList.contains("-translate-x-full");
    sidebar.classList.toggle("-translate-x-full", isOpen);
    overlay.classList.toggle("hidden", isOpen);
}

function _el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
}

function _chipPrioridad(prioridad) {
    const p = prioridad || "Sin prioridad";
    const c = PROY_COLOR_PRIORIDAD[p] || PROY_COLOR_PRIORIDAD["Sin prioridad"];
    const chip = _el("span", "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap", p);
    chip.style.color = c.txt;
    chip.style.background = c.bg;
    return chip;
}

function _punto(color) {
    const d = _el("span", "inline-block w-2 h-2 rounded-full shrink-0");
    d.style.background = color;
    d.setAttribute("aria-hidden", "true");
    return d;
}

function _proyectoPorId(id) {
    const n = String(id || "").replace(/-/g, "");
    return proyectosData.find((p) => String(p.id).replace(/-/g, "") === n) || null;
}

function _tareaPorId(id) {
    const n = String(id || "").replace(/-/g, "");
    return tareasProyectosData.find((t) => String(t.id).replace(/-/g, "") === n) || null;
}

function _mostrarToast(msg, tipo) {
    if (typeof window.mostrarToast === "function") {
        window.mostrarToast(msg, tipo || "info");
        return;
    }
    const t = _el("div", "fixed bottom-6 left-1/2 -translate-x-1/2 z-[130] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border", msg);
    t.setAttribute("role", "status");
    t.style.background = tipo === "error" ? "#2a1414" : "#14261a";
    t.style.color = tipo === "error" ? "#ffb4aa" : "#b5f5cf";
    t.style.borderColor = "rgba(255,255,255,0.1)";
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
}

// ---------- Vistas ----------

function cambiarVistaProyectos(vista) {
    _proyVista = vista === "tablero" ? "tablero" : "estado";
    renderizarProyectos();
}

function _renderTabs() {
    [["tab-estado", "estado"], ["tab-tablero", "tablero"]].forEach(([id, v]) => {
        const b = document.getElementById(id);
        if (!b) return;
        const act = _proyVista === v;
        b.setAttribute("aria-pressed", String(act));
        b.className = `flex-1 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${act ? "bg-[#ff5f52]/15 text-[#ff5f52] border border-[#ff5f52]/30" : "text-[#a1a1aa] border border-transparent hover:text-white"}`;
    });
    const ve = document.getElementById("vista-estado");
    const vt = document.getElementById("vista-tablero");
    ve.classList.toggle("hidden", _proyVista !== "estado");
    ve.classList.toggle("flex", _proyVista === "estado");
    vt.classList.toggle("hidden", _proyVista !== "tablero");
    vt.classList.toggle("flex", _proyVista === "tablero");
    const sub = document.getElementById("proy-subtitulo");
    if (sub) {
        sub.textContent = _proyVista === "estado"
            ? "Tus proyectos de Notion agrupados por estado. Tocá uno para editarlo."
            : "Una columna por proyecto, con sus tareas agrupadas por prioridad.";
    }
}

function _renderResumen() {
    const cont = document.getElementById("proy-resumen");
    cont.innerHTML = "";
    const enCurso = proyectosData.filter((p) => p.estado === "En curso").length;
    const abiertas = tareasProyectosData.filter((t) => t.estado !== "Listo").length;
    [`${proyectosData.length} proyectos`, `${enCurso} en curso`, `${abiertas} tareas abiertas`].forEach((txt) => {
        cont.appendChild(_el("span", "px-3 py-1.5 rounded-full bg-[#111115] border border-white/[0.08] text-xs text-[#e5e2e1]", txt));
    });
}

function _tarjetaProyecto(p) {
    const L = window.ProyectosLogic;
    const card = _el("button", "w-full text-left flex flex-col gap-3 p-4 rounded-2xl bg-[#111115] border border-white/[0.08] hover:border-[#ff5f52]/40 transition-colors");
    card.type = "button";
    card.addEventListener("click", () => abrirModalProyecto(p.id));
    const top = _el("div", "flex justify-between items-start gap-2");
    top.appendChild(_el("span", "font-headline-md text-sm font-bold text-white leading-snug", p.nombre));
    top.appendChild(_chipPrioridad(p.prioridad));
    card.appendChild(top);
    const meta = _el("div", "flex justify-between gap-2 flex-wrap");
    meta.appendChild(_el("span", "text-[11px] text-[#a1a1aa]", L.textoFechasProyecto(p)));
    if (p.equipo && p.equipo.length) meta.appendChild(_el("span", "text-[11px] text-[#a1a1aa]", p.equipo.join(", ")));
    card.appendChild(meta);
    const av = L.avanceProyecto(p.id, tareasProyectosData);
    if (!av.total) {
        card.appendChild(_el("p", "text-[11px] text-[#a1a1aa]", "Sin tareas cargadas"));
    } else {
        const fila = _el("div", "flex items-center gap-2.5");
        const barra = _el("div", "flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden");
        const relleno = _el("div", "h-full rounded-full");
        relleno.style.width = `${av.porcentaje}%`;
        relleno.style.background = "linear-gradient(90deg,#ff5f52,#ffb961)";
        barra.appendChild(relleno);
        fila.appendChild(barra);
        fila.appendChild(_el("span", "text-[11px] text-[#a1a1aa] whitespace-nowrap", `${av.listas}/${av.total} tareas`));
        card.appendChild(fila);
    }
    return card;
}

function _renderVistaEstado() {
    const L = window.ProyectosLogic;
    const grupos = L.agruparProyectosPorEstado(proyectosData);
    const filtro = document.getElementById("proy-filtro-movil");
    filtro.innerHTML = "";
    grupos.forEach((g) => {
        const act = g.estado === _proyEstadoMovil;
        const b = _el("button", `shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-white/[0.08] text-xs font-semibold ${act ? "bg-white/[0.1] text-white" : "bg-[#111115] text-[#a1a1aa]"}`);
        b.type = "button";
        b.setAttribute("aria-pressed", String(act));
        b.appendChild(_punto(PROY_COLOR_ESTADO[g.estado]));
        b.appendChild(document.createTextNode(`${g.estado} ${g.proyectos.length}`));
        b.addEventListener("click", () => { _proyEstadoMovil = g.estado; renderizarProyectos(); });
        filtro.appendChild(b);
    });
    const cont = document.getElementById("proy-columnas-estado");
    cont.innerHTML = "";
    grupos.forEach((g) => {
        const col = _el("section", `${g.estado === _proyEstadoMovil ? "flex" : "hidden"} sm:flex flex-col gap-3 min-w-0`);
        col.setAttribute("aria-label", g.estado);
        const h = _el("div", "flex items-center gap-2 px-1");
        h.appendChild(_punto(PROY_COLOR_ESTADO[g.estado]));
        h.appendChild(_el("h2", "font-headline-md text-sm font-bold text-white", g.estado));
        h.appendChild(_el("span", "text-xs text-[#a1a1aa]", String(g.proyectos.length)));
        col.appendChild(h);
        if (!g.proyectos.length) col.appendChild(_el("p", "text-xs text-[#8e8e93] px-1", "Sin proyectos"));
        g.proyectos.forEach((p) => col.appendChild(_tarjetaProyecto(p)));
        cont.appendChild(col);
    });
}

function _tarjetaTarea(t) {
    const wrap = _el("div", "flex flex-col gap-1");
    const card = _el("button", "w-full text-left flex gap-2.5 items-start px-3 py-2.5 rounded-xl bg-[#16161b] border border-white/[0.08] hover:border-[#ff5f52]/40 transition-colors");
    card.type = "button";
    card.addEventListener("click", () => abrirModalTarea(t.id));
    const box = _el("span", "mt-0.5 w-4 h-4 rounded-[5px] shrink-0 border");
    box.setAttribute("aria-hidden", "true");
    if (t.estado === "Listo") { box.style.background = "#83da85"; box.style.borderColor = "#83da85"; }
    else if (t.estado === "En curso") { box.style.borderColor = "#7fb3ff"; }
    else { box.style.borderColor = "rgba(255,255,255,0.3)"; }
    card.appendChild(box);
    const txt = _el("span", "flex flex-col gap-0.5 min-w-0");
    const nombre = _el("span", `text-[13px] leading-snug ${t.estado === "Listo" ? "text-[#8e8e93] line-through" : "text-[#e5e2e1]"}`, t.nombre);
    txt.appendChild(nombre);
    const extras = [];
    if (t.estado === "En curso") extras.push("En curso");
    if (t.sub && t.sub.total) extras.push(`${t.sub.listas}/${t.sub.total} subtareas`);
    if (t.fecha) extras.push(window.ProyectosLogic.formatearFecha(t.fecha));
    if (extras.length) txt.appendChild(_el("span", "text-[11px] text-[#a1a1aa]", extras.join(" · ")));
    card.appendChild(txt);
    wrap.appendChild(card);
    if (t.sub && t.sub.total) {
        const lista = _el("div", "ml-4 pl-2.5 border-l border-white/[0.1] flex flex-col gap-0.5");
        t.sub.subtareas.forEach((s) => {
            const b = _el("button", "w-full text-left flex gap-2 items-start px-2 py-1 rounded-lg hover:bg-white/[0.04]");
            b.type = "button";
            b.addEventListener("click", () => abrirModalTarea(s.id));
            const sb = _el("span", "mt-0.5 w-3.5 h-3.5 rounded-[4px] shrink-0 border");
            sb.setAttribute("aria-hidden", "true");
            if (s.estado === "Listo") { sb.style.background = "#83da85"; sb.style.borderColor = "#83da85"; }
            else { sb.style.borderColor = "rgba(255,255,255,0.3)"; }
            b.appendChild(sb);
            b.appendChild(_el("span", `text-xs leading-snug ${s.estado === "Listo" ? "text-[#8e8e93] line-through" : "text-[#e5e2e1]"}`, s.nombre));
            lista.appendChild(b);
        });
        wrap.appendChild(lista);
    }
    return wrap;
}

function _renderVistaTablero() {
    const L = window.ProyectosLogic;
    const ocultar = document.getElementById("tablero-ocultar-listas").checked;
    const filtro = document.getElementById("tablero-filtro-estado").value;
    const columnas = L.construirTablero(proyectosData, tareasProyectosData, {
        ocultarListas: ocultar,
        estadosProyecto: filtro === "todos" ? [] : ["En curso", "En espera"],
    });
    const cont = document.getElementById("proy-tablero");
    cont.innerHTML = "";
    if (!columnas.length) {
        cont.appendChild(_el("p", "text-xs text-[#8e8e93]", "No hay proyectos con este filtro."));
        return;
    }
    columnas.forEach((col) => {
        const sec = _el("section", "snap-start shrink-0 w-[85vw] sm:w-[280px] flex flex-col gap-3.5 p-4 rounded-2xl bg-[#111115] border border-white/[0.08]");
        sec.setAttribute("aria-label", col.nombre);
        const cab = _el("div", "flex flex-col gap-2");
        cab.appendChild(_el("h2", "font-headline-md text-[15px] font-bold text-white leading-snug", col.nombre));
        if (col.estado) {
            const est = _el("span", "self-start inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.06] text-[11px] font-semibold");
            est.style.color = PROY_COLOR_ESTADO[col.estado] || "#a1a1aa";
            est.textContent = col.estado;
            cab.appendChild(est);
        }
        sec.appendChild(cab);
        if (!col.grupos.length) sec.appendChild(_el("p", "text-xs text-[#8e8e93]", "Sin tareas abiertas"));
        col.grupos.forEach((g) => {
            const c = PROY_COLOR_PRIORIDAD[g.prioridad];
            const grupo = _el("div", "flex flex-col gap-2");
            const gh = _el("div", "flex items-center gap-1.5");
            gh.appendChild(_punto(c.txt));
            const lbl = _el("span", "text-[11px] font-bold tracking-wider uppercase", g.prioridad);
            lbl.style.color = c.txt;
            gh.appendChild(lbl);
            gh.appendChild(_el("span", "text-[11px] text-[#a1a1aa]", String(g.tareas.length)));
            grupo.appendChild(gh);
            g.tareas.forEach((t) => grupo.appendChild(_tarjetaTarea(t)));
            sec.appendChild(grupo);
        });
        if (col.listasOcultas) sec.appendChild(_el("p", "text-[11px] text-[#8e8e93]", `${col.listasOcultas} listas ocultas`));
        const add = _el("button", "flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-white/[0.15] text-xs text-[#a1a1aa] hover:text-white");
        add.type = "button";
        add.appendChild(_el("span", "material-symbols-outlined text-[16px]", "add"));
        add.appendChild(document.createTextNode("Agregar tarea"));
        add.addEventListener("click", () => abrirModalTarea("", { proyecto_id: col.id }));
        sec.appendChild(add);
        cont.appendChild(sec);
    });
}

function renderizarProyectos() {
    if (!window.ProyectosLogic) return;
    _renderTabs();
    _renderResumen();
    const vacio = document.getElementById("proy-vacio");
    const hay = proyectosData.length > 0;
    vacio.classList.toggle("hidden", hay);
    vacio.classList.toggle("flex", !hay);
    if (_proyVista === "estado") _renderVistaEstado();
    else _renderVistaTablero();
}

// ---------- Formularios ----------

function _llenarSelect(id, opciones, actual, conVacio) {
    const sel = document.getElementById(id);
    sel.innerHTML = "";
    if (conVacio) {
        const o = _el("option", "", conVacio);
        o.value = "";
        sel.appendChild(o);
    }
    opciones.forEach((op) => {
        const o = _el("option", "", typeof op === "string" ? op : op.label);
        o.value = typeof op === "string" ? op : op.value;
        sel.appendChild(o);
    });
    sel.value = actual || "";
}

function _mostrarError(id, msg) {
    const e = document.getElementById(id);
    e.textContent = msg || "";
    e.classList.toggle("hidden", !msg);
}

function _abrirModal(id) {
    const m = document.getElementById(id);
    m.classList.remove("hidden");
    m.classList.add("flex");
}

function _cerrarModal(id) {
    const m = document.getElementById(id);
    m.classList.add("hidden");
    m.classList.remove("flex");
}

function _linkNotion(id, url) {
    const a = document.getElementById(id);
    const valido = /^https:\/\/(www\.notion\.so|app\.notion\.com)\//.test(url || "");
    a.href = valido ? url : "#";
    a.classList.toggle("hidden", !valido);
    a.classList.toggle("inline-flex", valido);
}

function abrirModalProyecto(id) {
    const L = window.ProyectosLogic;
    const p = id ? _proyectoPorId(id) : null;
    _proyEditandoId = p ? p.id : "";
    document.getElementById("modal-proyecto-titulo").textContent = p ? "Editar proyecto" : "Nuevo proyecto";
    document.getElementById("btn-guardar-proyecto").textContent = p ? "Guardar" : "Crear en Notion";
    document.getElementById("proy-nombre").value = p ? p.nombre : "";
    _llenarSelect("proy-estado", L.ESTADOS_PROYECTO, p ? p.estado : "Sin empezar");
    _llenarSelect("proy-prioridad", L.PRIORIDADES, p ? p.prioridad : "", "Sin prioridad");
    document.getElementById("proy-fecha-inicio").value = p ? (p.fecha_inicio || "").slice(0, 10) : "";
    document.getElementById("proy-fecha-fin").value = p ? (p.fecha_fin || "").slice(0, 10) : "";
    document.getElementById("proy-equipo").value = p && p.equipo && p.equipo[0] ? p.equipo[0] : "";
    const wrap = document.getElementById("proy-plantillas-wrap");
    wrap.classList.toggle("hidden", Boolean(p));
    const cont = document.getElementById("proy-plantillas");
    cont.innerHTML = "";
    if (!p) {
        const lista = proyectosPlantillas.length ? proyectosPlantillas : [];
        const sinPlantilla = { id: "", nombre: "Sin plantilla" };
        [...lista, sinPlantilla].forEach((tpl, i) => {
            const lab = _el("label", "flex gap-2 items-start p-3 rounded-xl border border-white/[0.08] bg-[#111115] cursor-pointer has-[:checked]:border-[#ff5f52]/50 has-[:checked]:bg-[#ff5f52]/[0.08]");
            const r = _el("input", "mt-0.5 accent-[#ff5f52]");
            r.type = "radio";
            r.name = "proy-plantilla";
            r.value = tpl.id;
            if (i === 0) r.checked = true;
            lab.appendChild(r);
            lab.appendChild(_el("span", "text-xs font-semibold text-[#e5e2e1] leading-snug", tpl.nombre));
            cont.appendChild(lab);
        });
    }
    _linkNotion("proy-abrir-notion", p ? p.url : "");
    _mostrarError("proy-error", "");
    _abrirModal("modal-proyecto");
    setTimeout(() => document.getElementById("proy-nombre").focus(), 50);
}

function cerrarModalProyecto() {
    _cerrarModal("modal-proyecto");
}

async function _escribir(accion, datos) {
    if (!window.AsistenteAuth || typeof window.AsistenteAuth.escribirEnNotion !== "function") {
        throw new Error("El servicio de escritura en Notion no está disponible.");
    }
    const res = await window.AsistenteAuth.escribirEnNotion(accion, datos, accion);
    if (res && res.ok === false && !res.queued) throw new Error(res.error || "No se pudo guardar en Notion.");
    return res || {};
}

function _resincronizar() {
    setTimeout(() => window.AsistenteAuth && window.AsistenteAuth.sincronizarAhora && window.AsistenteAuth.sincronizarAhora(), 400);
}

async function guardarProyecto(ev) {
    if (ev) ev.preventDefault();
    const L = window.ProyectosLogic;
    const elegido = document.querySelector('input[name="proy-plantilla"]:checked');
    const equipo = document.getElementById("proy-equipo").value;
    const v = L.validarProyecto({
        nombre: document.getElementById("proy-nombre").value,
        estado: document.getElementById("proy-estado").value,
        prioridad: document.getElementById("proy-prioridad").value,
        fecha_inicio: document.getElementById("proy-fecha-inicio").value,
        fecha_fin: document.getElementById("proy-fecha-fin").value,
        equipo: equipo ? [equipo] : [],
        plantilla_id: _proyEditandoId ? "" : (elegido ? elegido.value : ""),
    });
    if (!v.ok) {
        _mostrarError("proy-error", Object.values(v.errors)[0]);
        return;
    }
    const btn = document.getElementById("btn-guardar-proyecto");
    const textoBtn = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Guardando...";
    try {
        if (_proyEditandoId) {
            const datos = { ...v.data, page_id: _proyEditandoId };
            delete datos.plantilla_id;
            const res = await _escribir("actualizar_proyecto", datos);
            const p = _proyectoPorId(_proyEditandoId);
            if (p) Object.assign(p, res.proyecto || v.data);
            _mostrarToast(res.queued ? "Sin conexión: el cambio se guarda cuando vuelvas a estar en línea." : "Proyecto actualizado en Notion.");
        } else {
            const res = await _escribir("crear_proyecto", v.data);
            proyectosData.unshift(res.proyecto || { id: `local-${Date.now()}`, ...v.data });
            _mostrarToast(res.queued ? "Sin conexión: el proyecto se crea cuando vuelvas a estar en línea." : "Proyecto creado. Notion termina de aplicar la plantilla en unos segundos.");
        }
        cerrarModalProyecto();
        renderizarProyectos();
        _resincronizar();
    } catch (err) {
        _mostrarError("proy-error", err && err.message ? err.message : "No se pudo guardar el proyecto.");
    } finally {
        btn.disabled = false;
        btn.textContent = textoBtn;
    }
}

function _renderSubtareasModal() {
    const wrap = document.getElementById("tarea-subtareas-wrap");
    const visible = Boolean(_tareaEditandoId) && !(_tareaPorId(_tareaEditandoId) || {}).padre_id;
    wrap.classList.toggle("hidden", !visible);
    if (!visible) return;
    const info = window.ProyectosLogic.subtareasDe(_tareaEditandoId, tareasProyectosData);
    document.getElementById("tarea-subtareas-conteo").textContent = info.total ? `· ${info.listas} de ${info.total} listas` : "";
    const cont = document.getElementById("tarea-subtareas");
    cont.innerHTML = "";
    info.subtareas.forEach((s) => {
        const lab = _el("label", "flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#111115] border border-white/[0.08] text-sm");
        const cb = _el("input", "w-4 h-4 accent-[#83da85]");
        cb.type = "checkbox";
        cb.checked = s.estado === "Listo";
        cb.addEventListener("change", () => cambiarEstadoSubtarea(s.id, cb.checked));
        lab.appendChild(cb);
        lab.appendChild(_el("span", s.estado === "Listo" ? "text-[#8e8e93] line-through" : "text-[#e5e2e1]", s.nombre));
        cont.appendChild(lab);
    });
}

function abrirModalTarea(id, preset) {
    const L = window.ProyectosLogic;
    const t = id ? _tareaPorId(id) : null;
    _tareaEditandoId = t ? t.id : "";
    const base = t || { estado: "Sin empezar", prioridad: "", fecha: "", proyecto_id: (preset && preset.proyecto_id) || "" };
    document.getElementById("modal-tarea-titulo").textContent = t ? (t.padre_id ? "Editar subtarea" : "Editar tarea") : "Nueva tarea";
    document.getElementById("tarea-nombre").value = t ? t.nombre : "";
    const opcionesProy = proyectosData.map((p) => ({ value: p.id, label: p.nombre }));
    _llenarSelect("tarea-proyecto", opcionesProy, base.proyecto_id, "Sin proyecto");
    document.getElementById("tarea-proyecto").disabled = Boolean(t && t.padre_id);
    _llenarSelect("tarea-prioridad", L.PRIORIDADES, base.prioridad, "Sin prioridad");
    _llenarSelect("tarea-estado", L.ESTADOS_TAREA, base.estado);
    document.getElementById("tarea-fecha").value = (base.fecha || "").slice(0, 10);
    document.getElementById("tarea-nueva-subtarea").value = "";
    _linkNotion("tarea-abrir-notion", t ? t.url : "");
    _mostrarError("tarea-error", "");
    _renderSubtareasModal();
    _abrirModal("modal-tarea");
    setTimeout(() => document.getElementById("tarea-nombre").focus(), 50);
}

function cerrarModalTarea() {
    _cerrarModal("modal-tarea");
}

async function guardarTarea(ev) {
    if (ev) ev.preventDefault();
    const original = _tareaEditandoId ? _tareaPorId(_tareaEditandoId) : null;
    const v = window.ProyectosLogic.validarTarea({
        nombre: document.getElementById("tarea-nombre").value,
        estado: document.getElementById("tarea-estado").value,
        prioridad: document.getElementById("tarea-prioridad").value,
        fecha: document.getElementById("tarea-fecha").value,
        proyecto_id: document.getElementById("tarea-proyecto").value,
        padre_id: original ? original.padre_id : "",
    });
    if (!v.ok) {
        _mostrarError("tarea-error", Object.values(v.errors)[0]);
        return;
    }
    const datos = { ...v.data };
    if (original && original.padre_id) delete datos.proyecto_id;
    if (!datos.padre_id) delete datos.padre_id;
    const btn = document.getElementById("btn-guardar-tarea");
    btn.disabled = true;
    btn.textContent = "Guardando...";
    try {
        if (original) {
            const res = await _escribir("actualizar_tarea_proyecto", { ...datos, page_id: original.id });
            Object.assign(original, res.tarea || datos);
            if (res.padre_cerrada) _marcarLocal(res.padre_cerrada, "Listo");
            _mostrarToast(res.padre_cerrada ? "Tarea guardada. Todas las subtareas están listas: la tarea principal pasó a Listo." : "Tarea guardada en Notion.");
        } else {
            const res = await _escribir("crear_tarea_proyecto", datos);
            tareasProyectosData.push(res.tarea || { id: `local-${Date.now()}`, ...datos, subtareas_ids: [] });
            _mostrarToast("Tarea creada en Notion.");
        }
        cerrarModalTarea();
        renderizarProyectos();
        _resincronizar();
    } catch (err) {
        _mostrarError("tarea-error", err && err.message ? err.message : "No se pudo guardar la tarea.");
    } finally {
        btn.disabled = false;
        btn.textContent = "Guardar";
    }
}

function _marcarLocal(id, estado) {
    const t = _tareaPorId(id);
    if (t) {
        t.estado = estado;
        t.grupo_estado = estado === "Listo" ? "complete" : "";
    }
}

async function agregarSubtarea() {
    const input = document.getElementById("tarea-nueva-subtarea");
    const nombre = input.value.trim();
    if (!nombre || !_tareaEditandoId) return;
    const padre = _tareaPorId(_tareaEditandoId);
    try {
        const res = await _escribir("crear_tarea_proyecto", { nombre, estado: "Sin empezar", padre_id: _tareaEditandoId });
        tareasProyectosData.push(res.tarea || { id: `local-${Date.now()}`, nombre, estado: "Sin empezar", padre_id: _tareaEditandoId, subtareas_ids: [] });
        if (padre) padre.subtareas_ids = [...(padre.subtareas_ids || []), (res.tarea && res.tarea.id) || ""];
        input.value = "";
        _renderSubtareasModal();
        renderizarProyectos();
        _resincronizar();
    } catch (err) {
        _mostrarError("tarea-error", err && err.message ? err.message : "No se pudo crear la subtarea.");
    }
}

async function cambiarEstadoSubtarea(id, listo) {
    const estado = listo ? "Listo" : "Sin empezar";
    const anterior = (_tareaPorId(id) || {}).estado;
    _marcarLocal(id, estado);
    _renderSubtareasModal();
    renderizarProyectos();
    try {
        const res = await _escribir("actualizar_tarea_proyecto", { page_id: id, estado });
        if (res.padre_cerrada) {
            _marcarLocal(res.padre_cerrada, "Listo");
            document.getElementById("tarea-estado").value = "Listo";
            _mostrarToast("Todas las subtareas están listas: la tarea principal pasó a Listo.");
            renderizarProyectos();
        }
    } catch (err) {
        _marcarLocal(id, anterior || "Sin empezar");
        _renderSubtareasModal();
        renderizarProyectos();
        _mostrarError("tarea-error", err && err.message ? err.message : "No se pudo actualizar la subtarea.");
    }
}

document.addEventListener("DOMContentLoaded", function () {
    ["modal-proyecto", "modal-tarea"].forEach((id) => {
        const m = document.getElementById(id);
        m.addEventListener("click", (ev) => { if (ev.target === m) _cerrarModal(id); });
    });
    document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") { cerrarModalProyecto(); cerrarModalTarea(); }
    });
    renderizarProyectos();
});
