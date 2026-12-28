// Interfaz del asistente de voz ("Contame tu día") y del resumen semanal.
// Depende de planificador_asistente_logic.js y de time_blocking_page.js.
(function () {
    const estado = { dia: 0, huecos: [], indice: 0, capturas: [], escuchando: null, guardando: false };
    const $ = (id) => document.getElementById(id);
    const hora = (min) => formatearHoraMin(min);

    function bloquesDe(fecha) {
        return _obtenerBloquesCombinadosDia(fecha, _tbFechaOffsetISO(0));
    }

    function crearModal(id, titulo, cuerpo) {
        let m = $(id);
        if (!m) {
            m = document.createElement("div");
            m.id = id;
            m.className = "fixed inset-0 z-[70] hidden items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4";
            m.setAttribute("role", "dialog");
            m.setAttribute("aria-modal", "true");
            m.setAttribute("aria-label", titulo);
            m.innerHTML = `<div class="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#131313] border border-white/[0.08] p-5 space-y-4">
                <div class="flex items-center justify-between gap-3">
                    <h3 class="text-[18px] font-bold text-white">${titulo}</h3>
                    <button type="button" data-cerrar class="min-h-[44px] min-w-[44px] rounded-lg text-[#8e8e93] hover:text-white" aria-label="Cerrar">✕</button>
                </div>${cuerpo}</div>`;
            m.querySelector("[data-cerrar]").addEventListener("click", () => cerrar(id));
            document.body.appendChild(m);
        }
        m.classList.remove("hidden");
        m.classList.add("flex");
        return m;
    }

    function cerrar(id) {
        detenerEscucha();
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        const m = $(id);
        if (m) { m.classList.add("hidden"); m.classList.remove("flex"); }
    }

    function elegirDia(offset) {
        detenerEscucha();
        estado.dia = offset;
        const fecha = _tbFechaOffsetISO(offset);
        const ahora = new Date();
        const hasta = offset === 0 ? ahora.getHours() * 60 + ahora.getMinutes() : ASIS_FIN_MIN;
        const yaCapturados = estado.capturas.filter((c) => c.fecha === fecha);
        estado.huecos = calcularHuecos([...bloquesDe(fecha), ...yaCapturados], hasta);
        estado.indice = 0;
        pintar(true);
    }

    function preguntaActual() {
        const h = estado.huecos[estado.indice];
        return h ? `¿Qué hiciste de ${hora(h.inicio_min)} a ${hora(h.fin_min)}?` : "No quedan horas sin registro en este día.";
    }

    function decir(texto) {
        if (!window.speechSynthesis || typeof SpeechSynthesisUtterance !== "function") return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(texto);
        u.lang = "es-AR";
        window.speechSynthesis.speak(u);
    }

    function pintar(hablar) {
        const chips = [];
        for (let o = 0; o >= -ASIS_DIAS_ATRAS; o -= 1) {
            const f = _tbFechaOffsetISO(o);
            const nombre = o === 0 ? "Hoy" : o === -1 ? "Ayer" : `${f.slice(8, 10)}/${f.slice(5, 7)}`;
            chips.push(`<button type="button" data-dia="${o}" aria-pressed="${o === estado.dia}" class="min-h-[44px] px-3 rounded-lg text-xs font-bold ${o === estado.dia ? "bg-[#ff5f52] text-[#08080a]" : "bg-[#1c1c1f] text-[#a1a1aa]"}">${nombre}</button>`);
        }
        $("asis-dias").innerHTML = chips.join("");
        const hay = Boolean(estado.huecos[estado.indice]);
        $("asis-progreso").textContent = hay ? `Hueco ${estado.indice + 1} de ${estado.huecos.length}` : "";
        $("asis-pregunta").textContent = preguntaActual();
        $("asis-entrada").classList.toggle("hidden", !hay);
        $("asis-texto").value = "";
        $("asis-categoria").value = "";
        $("asis-lista").innerHTML = estado.capturas.map((c, i) => `
            <div class="flex items-center justify-between gap-2 rounded-xl bg-[#1c1c1f] border border-white/[0.08] px-3 py-2">
                <p class="text-xs text-[#e5e2e1] min-w-0"><b>${c.fecha.slice(8, 10)}/${c.fecha.slice(5, 7)} ${hora(c.inicio_min)}–${hora(c.fin_min)}</b> · ${escapeHtml(c.titulo)} · <span class="text-[#83da85]">${escapeHtml(c.categoria || "Sin categoría")}</span></p>
                <button type="button" data-quitar="${i}" class="min-h-[44px] min-w-[44px] text-[#ffb4aa]" aria-label="Quitar ${escapeHtml(c.titulo)}">✕</button>
            </div>`).join("");
        $("asis-guardar").classList.toggle("hidden", estado.capturas.length === 0);
        if (hablar && hay) decir(preguntaActual());
    }

    function capturar(hueco, titulo, categoria) {
        estado.capturas.push({ fecha: _tbFechaOffsetISO(estado.dia), inicio_min: hueco.inicio_min, fin_min: hueco.fin_min, titulo: titulo.slice(0, 140), categoria });
    }

    function responder(texto) {
        const h = estado.huecos[estado.indice];
        const r = interpretarRespuesta(texto);
        if (!h || (r.tipo === "actividad" && !r.titulo)) return;
        if (r.tipo === "repetir") {
            const previo = estado.capturas[estado.capturas.length - 1];
            if (!previo) { $("asis-aviso").textContent = "Todavía no hay una actividad para repetir."; return; }
            const hasta = r.hastaMin || h.fin_min;
            do {
                capturar(estado.huecos[estado.indice], previo.titulo, previo.categoria);
                estado.indice += 1;
            } while (estado.huecos[estado.indice] && estado.huecos[estado.indice].inicio_min < hasta);
        } else {
            if (r.tipo === "actividad") capturar(h, r.titulo, $("asis-categoria").value || proponerCategoria(r.titulo));
            estado.indice += 1;
        }
        $("asis-aviso").textContent = "";
        pintar(true);
    }

    function detenerEscucha() {
        if (estado.escuchando) {
            const rec = estado.escuchando;
            estado.escuchando = null;
            rec.onresult = null;
            rec.abort();
        }
        const mic = $("asis-mic");
        if (mic) mic.classList.remove("animate-pulse");
    }

    function escuchar() {
        const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Reconocimiento) {
            $("asis-aviso").textContent = "Este navegador no reconoce voz. Escribí la respuesta.";
            return;
        }
        if (estado.escuchando) { detenerEscucha(); return; }
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        const rec = new Reconocimiento();
        rec.lang = "es-AR";
        rec.interimResults = true;
        rec.onresult = (ev) => {
            const texto = [...ev.results].map((x) => x[0].transcript).join("");
            $("asis-texto").value = texto;
            $("asis-categoria").value = proponerCategoria(texto);
        };
        rec.onerror = () => { $("asis-aviso").textContent = "No pude escucharte. Probá de nuevo o escribilo."; };
        rec.onend = () => { estado.escuchando = null; $("asis-mic").classList.remove("animate-pulse"); };
        estado.escuchando = rec;
        $("asis-mic").classList.add("animate-pulse");
        $("asis-aviso").textContent = "Te escucho… revisá el texto y tocá Siguiente.";
        rec.start();
    }

    async function guardar() {
        if (estado.guardando) return;
        estado.guardando = true;
        $("asis-guardar").disabled = true;
        const bloques = unirBloques(estado.capturas);
        let pendientes = 0;
        for (const [i, b] of bloques.entries()) {
            const res = construirPayloadTimeBlock({ ...b, origen: "Manual" });
            if (!res.ok) continue;
            const nuevo = { id: `tb-loc-${Date.now()}-${i}`, ...res.payload };
            _tbBloquesLocales.push(nuevo);
            _guardarCacheLocalTB(nuevo);
            const ok = await _enviarAccionBackgroundTB("crear_time_block", res.payload, "");
            // Sin confirmación de Notion, queda en el respaldo que ya tiene botón de reintento.
            if (!ok) {
                pendientes += 1;
                _tbSyncBackup.push({ blockId: nuevo.id, accion: "crear_time_block", payload: res.payload, titulo: b.titulo, error: "Pendiente de sincronización" });
                _guardarSyncBackupTB();
            }
        }
        estado.capturas = [];
        estado.guardando = false;
        $("asis-guardar").disabled = false;
        renderizarTimeBlocking();
        elegirDia(estado.dia);
        $("asis-aviso").textContent = pendientes
            ? `${bloques.length} bloque(s) guardado(s) en este celular; ${pendientes} falta(n) enviar a Notion.`
            : `${bloques.length} bloque(s) guardado(s) en Notion.`;
    }

    window.abrirAsistentePlanificador = function () {
        const nuevo = !$("asis-modal");
        const m = crearModal("asis-modal", "Contame tu día", `
            <div id="asis-dias" class="flex flex-wrap gap-1.5"></div>
            <p id="asis-progreso" class="text-[11px] font-bold uppercase tracking-wider text-[#8e8e93]"></p>
            <p id="asis-pregunta" class="text-xl font-extrabold text-white" aria-live="polite"></p>
            <div id="asis-entrada" class="space-y-3">
                <div class="flex justify-center">
                    <button id="asis-mic" type="button" class="w-20 h-20 rounded-full bg-[#ff5f52] text-[#08080a]" aria-label="Responder por voz"><span class="material-symbols-outlined text-[36px]">mic</span></button>
                </div>
                <input id="asis-texto" type="text" maxlength="140" placeholder="O escribilo acá…" aria-label="Actividad" class="w-full bg-[#1c1c1f] border border-white/[0.1] rounded-lg px-3 py-2.5 text-[13px] text-white" />
                <select id="asis-categoria" aria-label="Categoría" class="w-full bg-[#1c1c1f] border border-white/[0.1] rounded-lg px-3 py-2 text-[13px] text-white">
                    <option value="">Categoría automática</option>
                    ${ASIS_CATEGORIAS.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" data-rapida="lo mismo" class="min-h-[44px] px-3 rounded-lg bg-[#1c1c1f] text-xs font-bold text-white">Lo mismo</button>
                    <button type="button" data-rapida="salteá" class="min-h-[44px] px-3 rounded-lg bg-[#1c1c1f] text-xs font-bold text-white">No me acuerdo / Saltear</button>
                    <button id="asis-siguiente" type="button" class="min-h-[44px] flex-1 px-3 rounded-lg bg-[#ffb961] text-xs font-extrabold text-[#2b1700]">Siguiente</button>
                </div>
            </div>
            <p id="asis-aviso" class="text-xs text-[#ffb961]" aria-live="polite"></p>
            <div id="asis-lista" class="space-y-2"></div>
            <button id="asis-guardar" type="button" class="hidden w-full min-h-[44px] rounded-xl bg-[#83da85] text-xs font-extrabold text-[#08080a]">Guardar en Notion</button>`);
        if (nuevo) {
            $("asis-mic").addEventListener("click", escuchar);
            $("asis-siguiente").addEventListener("click", () => { detenerEscucha(); responder($("asis-texto").value); });
            $("asis-texto").addEventListener("keydown", (e) => { if (e.key === "Enter") responder(e.target.value); });
            $("asis-guardar").addEventListener("click", guardar);
            m.addEventListener("click", (e) => {
                const b = e.target.closest("button");
                if (!b) return;
                if (b.dataset.dia !== undefined) elegirDia(Number(b.dataset.dia));
                if (b.dataset.rapida) { detenerEscucha(); responder(b.dataset.rapida); }
                if (b.dataset.quitar !== undefined) { estado.capturas.splice(Number(b.dataset.quitar), 1); elegirDia(estado.dia); }
            });
        }
        $("asis-aviso").textContent = "";
        elegirDia(estado.dia);
    };

    window.abrirResumenSemanal = function (offsetDias) {
        // Sin semana elegida: la actual, o la anterior si todavía no hay nada (p. ej. un lunes).
        let offset = offsetDias;
        if (offset === undefined) offset = resumirSemana(_tbBloquesLocales, _tbFechaOffsetISO(0)).totalMin ? 0 : -7;
        const r = resumirSemana(_tbBloquesLocales, _tbFechaOffsetISO(offset));
        const boton = (o, texto) => `<button type="button" onclick="abrirResumenSemanal(${o})" aria-pressed="${o === offset}" class="min-h-[44px] px-3 rounded-lg text-xs font-bold ${o === offset ? "bg-[#ffb961] text-[#2b1700]" : "bg-[#1c1c1f] text-[#a1a1aa]"}">${texto}</button>`;
        const corta = (f) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;
        const max = r.porCategoria.length ? r.porCategoria[0].minutos : 1;
        crearModal("asis-resumen", "A dónde fue tu atención", `<div id="asis-resumen-cuerpo" class="space-y-4"></div>`);
        $("asis-resumen-cuerpo").innerHTML = `
            <div class="flex gap-1.5">${boton(0, "Esta semana")}${boton(-7, "Semana anterior")}</div>
            <p class="text-xs text-[#a1a1aa]">Semana del ${corta(r.desde)} al ${corta(r.hasta)} · ${formatearHorasAsis(r.totalMin)} registradas</p>
            <div class="space-y-2">${r.porCategoria.map((c) => `
                <div>
                    <div class="flex justify-between text-xs text-[#e5e2e1]"><span>${c.categoria}</span><b>${formatearHorasAsis(c.minutos)}</b></div>
                    <div class="h-2 rounded-full bg-[#1c1c1f]"><div class="h-2 rounded-full" style="width:${Math.round((c.minutos / max) * 100)}%;background:${obtenerColorCategoriaTB(c.categoria, "")}"></div></div>
                </div>`).join("") || '<p class="text-sm text-[#a1a1aa]">Todavía no hay horas registradas esta semana.</p>'}
            </div>
            <div>
                <p class="text-[11px] font-bold uppercase tracking-wider text-[#8e8e93] mb-2">Sin tiempo asignado</p>
                <div class="flex flex-wrap gap-1.5">${r.sinTiempo.map((c) => `<span class="px-2 py-1 rounded-full bg-[#1c1c1f] text-[11px] text-[#d4d4d8]">${c}</span>`).join("") || '<span class="text-xs text-[#83da85]">Todas tuvieron tiempo.</span>'}</div>
            </div>
            <div class="${r.prioridades.length ? "" : "hidden"}">
                <p class="text-[11px] font-bold uppercase tracking-wider text-[#8e8e93] mb-2">3 prioridades sugeridas para la semana que viene</p>
                <ol class="space-y-1.5 list-decimal pl-5 text-sm text-white">${r.prioridades.map((p) => `<li><b>${p.categoria}</b> <span class="text-[#a1a1aa]">· ${p.razon}</span></li>`).join("")}</ol>
            </div>`;
    };

    document.addEventListener("DOMContentLoaded", () => {
        if (new URLSearchParams(window.location.search).get("abrir") === "asistente") {
            // Espera a que el planificador cargue sus bloques antes de calcular huecos.
            setTimeout(window.abrirAsistentePlanificador, 800);
        }
    });
})();
