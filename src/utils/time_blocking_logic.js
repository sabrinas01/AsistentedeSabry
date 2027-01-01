/**
 * Lógica pura (sin DOM, sin red) del sistema de Time Blocking diario (v4.96).
 * Grilla de 00:00 a 23:45-00:00 en bloques de 15 minutos (96 slots).
 */

const SLOT_MIN = 15;
const SLOTS_POR_DIA = 96; // 00:00 .. 23:45 (fin max 1440 = 24:00)
const DURACION_DEFAULT_MIN = 30;
const DURACION_2MIN_SEG = 120;
const UMBRAL_SIN_PAUSA_MIN = 120;

const BLOQUES_MANUALES_PRESETS = [
  { id: "dormir", label: "😴 Dormir", duracion: 480 },
  { id: "pausa", label: "☕ Pausa", duracion: 15 },
  { id: "ocio", label: "🎮 Ocio", duracion: 30 },
  { id: "libre", label: "🌿 Libre", duracion: 30 },
  { id: "almuerzo", label: "🍽️ Almuerzo", duracion: 45 },
  { id: "cena", label: "🌙 Cena", duracion: 45 },
  { id: "no_planeada", label: "⚡ Actividad no planeada", duracion: 30 },
];

function formatearHoraMin(min) {
  const m = Math.max(0, Math.min(1440, Math.round(Number(min) || 0)));
  if (m === 1440) return "00:00";
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function parsearHoraAMin(valor) {
  if (!valor || typeof valor !== "string") return null;
  const m = valor.match(/(\d{2}):(\d{2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function redondearSlot15(min, esFin = false) {
  const raw = Math.round((Number(min) || 0) / SLOT_MIN) * SLOT_MIN;
  return esFin ? Math.max(SLOT_MIN, Math.min(1440, raw)) : Math.max(0, Math.min(1425, raw));
}

function detectarSolapamiento(bloques, candidato, excluirId = "") {
  const ini = Number(candidato.inicio_min);
  const fin = Number(candidato.fin_min);
  if (!Number.isFinite(ini) || !Number.isFinite(fin) || fin <= ini) return [];
  return (bloques || []).filter((b) => {
    if (excluirId && b.id === excluirId) return false;
    const bi = Number(b.inicio_min);
    const bf = Number(b.fin_min);
    if (!Number.isFinite(bi) || !Number.isFinite(bf)) return false;
    return ini < bf && bi < fin;
  });
}

function buscarProximoHuecoLibre15(bloques, desdeMin, duracionMin = SLOT_MIN) {
  const dur = Math.max(SLOT_MIN, Number(duracionMin) || SLOT_MIN);
  const iniBase = redondearSlot15(desdeMin, false);
  for (let cand = iniBase; cand <= 1440 - dur; cand += SLOT_MIN) {
    const sol = detectarSolapamiento(bloques, { inicio_min: cand, fin_min: cand + dur }, "");
    if (sol.length === 0) {
      return { inicio_min: cand, fin_min: cand + dur, solapado: false };
    }
  }
  return { inicio_min: iniBase, fin_min: Math.min(1440, iniBase + dur), solapado: true };
}

function asignarColumnasSolapamiento(bloques) {
  const ordenados = [...(bloques || [])]
    .filter((b) => Number.isFinite(Number(b.inicio_min)) && Number.isFinite(Number(b.fin_min)))
    .sort((a, b) => Number(a.inicio_min) - Number(b.inicio_min) || Number(b.fin_min) - Number(a.fin_min));

  const resultado = ordenados.map((b) => ({ ...b, colIndex: 0, colTotal: 1 }));
  for (let i = 0; i < resultado.length; i++) {
    const grupo = [resultado[i]];
    for (let j = 0; j < resultado.length; j++) {
      if (i === j) continue;
      const a = resultado[i];
      const b = resultado[j];
      if (Number(a.inicio_min) < Number(b.fin_min) && Number(b.inicio_min) < Number(a.fin_min)) {
        grupo.push(b);
      }
    }
    grupo.sort((a, b) => Number(a.inicio_min) - Number(b.inicio_min) || String(a.id).localeCompare(String(b.id)));
    const idx = grupo.findIndex((x) => x.id === resultado[i].id);
    resultado[i].colIndex = Math.max(0, idx);
    resultado[i].colTotal = Math.max(1, grupo.length);
  }
  return resultado;
}

function _esBloquePausa(b) {
  const t = `${b.titulo || ""} ${b.origen || ""}`.toLowerCase();
  return (
    t.includes("pausa") ||
    t.includes("descanso") ||
    t.includes("dormir") ||
    t.includes("almuerzo") ||
    t.includes("cena") ||
    t.includes("ocio") ||
    t.includes("libre")
  );
}

/**
 * Evalúa tramos continuos de trabajo sin bloque explícito de pausa.
 * Los huecos vacíos en la grilla NO reinician la racha ni suman minutos trabajados;
 * solo un bloque de pausa explícito reinicia el contador.
 */
function evaluarAlertaSinPausaDetallada(bloques, umbralMin = UMBRAL_SIN_PAUSA_MIN) {
  const validos = (bloques || [])
    .filter((b) => Number.isFinite(Number(b.inicio_min)) && Number.isFinite(Number(b.fin_min)))
    .map((b) => ({
      ini: Number(b.inicio_min),
      fin: Number(b.fin_min),
      esPausa: _esBloquePausa(b),
    }))
    .filter((b) => b.fin > b.ini)
    .sort((a, b) => (a.ini - b.ini) || (a.esPausa ? -1 : 1));

  if (validos.length === 0) {
    return { alerta: false, maxContinuoMin: 0, tramoInicioMin: null, tramoFinMin: null };
  }

  let streakMin = 0;
  let tramoIni = null;
  let tramoFin = null;
  let cursorFin = 0;

  let maxContinuo = 0;
  let bestIni = null;
  let bestFin = null;

  for (let i = 0; i < validos.length; i++) {
    const b = validos[i];
    if (b.esPausa) {
      streakMin = 0;
      tramoIni = null;
      tramoFin = null;
      cursorFin = Math.max(cursorFin, b.fin);
      continue;
    }
    const effIni = Math.max(b.ini, cursorFin);
    if (b.fin > effIni) {
      streakMin += (b.fin - effIni);
      if (tramoIni === null) tramoIni = b.ini;
      tramoFin = Math.max(tramoFin || 0, b.fin);
      cursorFin = Math.max(cursorFin, b.fin);
      if (streakMin > maxContinuo || (streakMin === maxContinuo && bestIni === null)) {
        maxContinuo = streakMin;
        bestIni = tramoIni;
        bestFin = tramoFin;
      }
    }
  }

  return {
    alerta: maxContinuo >= umbralMin,
    maxContinuoMin: maxContinuo,
    tramoInicioMin: bestIni,
    tramoFinMin: bestFin,
  };
}

function calcularAlertaSinPausa(bloques, umbralMin = UMBRAL_SIN_PAUSA_MIN) {
  const res = evaluarAlertaSinPausaDetallada(bloques, umbralMin);
  return {
    alerta: res.alerta,
    maxContinuoMin: res.maxContinuoMin,
  };
}

function construirBandejaCards(trayData, focoDia, bloquesDia, fechaSel, hoyIso) {
  const data = trayData || {};
  const colocadosIds = new Set((bloquesDia || []).map((b) => b.origen_id).filter(Boolean));
  const completadosIds = new Set((bloquesDia || []).filter((b) => b.completado && b.origen_id).map((b) => b.origen_id));
  const _estaHecha = (item, oid) => {
    if (oid && completadosIds.has(oid)) return true;
    if (item && (item.grupo_estado === "complete" || item.tipo_estado === "complete")) return true;
    const est = (item && item.estado ? String(item.estado) : "").toLowerCase().trim();
    return (
      est.includes("hech") ||
      est.includes("finaliz") ||
      est.includes("complet") ||
      est.includes("no necesari") ||
      est.includes("cancel") ||
      est.includes("fallid") ||
      est.includes("vencid") ||
      est === "asisti" ||
      est === "asistí" ||
      est.includes("sin asistir")
    );
  };
  const cards = [];
  const eventosPrecolocados = [];

  if (fechaSel === hoyIso) {
    (data.diariosHoy || []).forEach((t) => {
      if (_estaHecha(t, t.id)) return;
      cards.push({
        uid: `diario:${t.id}`,
        origen: "Diario",
        origen_id: t.id,
        titulo: t.nombre || "Tarea diaria",
        subtitulo: t.estado || "Sin empezar",
        enGrilla: colocadosIds.has(t.id),
      });
    });
    (data.variosHoy || []).forEach((v) => {
      if (_estaHecha(v, v.id)) return;
      cards.push({
        uid: `varios:${v.id}`,
        origen: "Varios",
        origen_id: v.id,
        titulo: v.nombre || "Recordatorio",
        subtitulo: v.area || v.prioridad || "Hoy",
        enGrilla: colocadosIds.has(v.id),
      });
    });
    (data.variosSinFecha || []).forEach((v) => {
      if (_estaHecha(v, v.id)) return;
      cards.push({
        uid: `varios:${v.id}`,
        origen: "Varios",
        origen_id: v.id,
        titulo: v.nombre || "Recordatorio",
        subtitulo: "Sin fecha",
        enGrilla: colocadosIds.has(v.id),
      });
    });
  }

  // Eventos de Agenda para Hoy / Mañana
  const agendaKey = fechaSel === hoyIso ? "agendaHoy" : "agendaManana";
  (data[agendaKey] || []).forEach((ev) => {
    const iniMin = parsearHoraAMin(ev.inicio);
    if (iniMin !== null) {
      let finMin = parsearHoraAMin(ev.fin);
      if (finMin === null || finMin <= iniMin) finMin = Math.min(1440, iniMin + 60);
      eventosPrecolocados.push({
        id: `agenda-ev:${ev.id}`,
        titulo: ev.nombre || "Evento",
        fecha: fechaSel,
        inicio_min: redondearSlot15(iniMin, false),
        fin_min: redondearSlot15(finMin, true),
        origen: "Agenda",
        origen_id: ev.id,
        completado: _estaHecha(ev, ev.id),
        nota: ev.lugar || "",
        esEventoAgenda: true,
        eventoRaw: ev,
      });
    } else {
      if (_estaHecha(ev, ev.id)) return;
      cards.push({
        uid: `agenda:${ev.id}`,
        origen: "Agenda",
        origen_id: ev.id,
        titulo: ev.nombre || "Evento",
        subtitulo: ev.tipo || "Sin hora fija",
        enGrilla: colocadosIds.has(ev.id),
      });
    }
  });

  // Metas del día (3 prioridades de Foco Diario)
  if (focoDia && Array.isArray(focoDia.prioridades)) {
    focoDia.prioridades.forEach((p, idx) => {
      const txt = (p && p.texto ? p.texto : "").trim();
      const oid = `meta:${fechaSel}:${idx}`;
      if (!txt || p.hecha || completadosIds.has(oid)) return;
      cards.push({
        uid: oid,
        origen: "Meta",
        origen_id: oid,
        titulo: txt,
        subtitulo: p.tag || `Meta ${idx + 1}`,
        completado: Boolean(p.hecha),
        enGrilla: colocadosIds.has(oid),
      });
    });
  }

  // Hábitos activos
  (data.habitos || []).forEach((h) => {
    if (!h || !h.id || _estaHecha(h, h.id)) return;
    cards.push({
      uid: `habito:${h.id}`,
      origen: "Hábitos",
      origen_id: h.id,
      titulo: h.nombre || "Hábito",
      subtitulo: h.frecuencia || h.categoria || "Hábito diario",
      categoria: "Hábitos",
      enGrilla: colocadosIds.has(h.id),
    });
  });

  // Ocio (libros/series/películas en curso o pendientes)
  (data.ocio || []).forEach((o) => {
    if (!o || !o.id || _estaHecha(o, o.id)) return;
    cards.push({
      uid: `ocio:${o.id}`,
      origen: "Ocio",
      origen_id: o.id,
      titulo: o.titulo || "Ocio",
      subtitulo: o.tipo || o.estado || "Ocio",
      categoria: "Ocio",
      enGrilla: colocadosIds.has(o.id),
    });
  });

  // Tareas de proyectos (Sin empezar y En curso; si una tarea tiene
  // subtareas, el Worker ya manda las subtareas en su lugar).
  (data.proyectos || []).forEach((t) => {
    if (!t || !t.id || t.estado === "Listo" || _estaHecha(t, t.id)) return;
    const proyecto = t.proyecto_nombre || "Sin proyecto";
    cards.push({
      uid: `proyecto:${t.id}`,
      origen: "Proyecto",
      origen_id: t.id,
      titulo: t.nombre || "Tarea de proyecto",
      subtitulo: [proyecto, t.padre_nombre, t.prioridad].filter(Boolean).join(" · "),
      estado: t.estado || "Sin empezar",
      enGrilla: colocadosIds.has(t.id),
    });
  });

  // Relaciones (afirmaciones / salidas / vínculos)
  (data.relaciones || []).forEach((r) => {
    if (!r || !r.id) return;
    cards.push({
      uid: `relaciones:${r.id}`,
      origen: "Relaciones",
      origen_id: r.id,
      titulo: r.titulo || r.afirmacion || "Relaciones",
      subtitulo: r.contexto || "Relaciones",
      categoria: "Relaciones",
      enGrilla: colocadosIds.has(r.id),
    });
  });

  return { cards, eventosPrecolocados };
}

const ORIGEN_A_RELACION_TB = {
  Diario: {
    relacionProp: "📌 Recordatorio diario",
    bdLabel: "Recordatorios Diarios",
    bdIcono: "📌",
    tipoProp: "status",
    propEstado: "Estado",
    estadoHecho: "Hecha",
    estadoDefault: "Sin empezar",
  },
  Varios: {
    relacionProp: "📝 Recordatorio varios",
    bdLabel: "Recordatorios Varios",
    bdIcono: "📝",
    tipoProp: "status",
    propEstado: "Estado",
    estadoHecho: "Hecha",
    estadoDefault: "Sin empezar",
  },
  Agenda: {
    relacionProp: "📅 Evento / Recordatorio único",
    bdLabel: "Eventos y Recordatorios únicos",
    bdIcono: "📅",
    tipoProp: "status",
    propEstado: "Estado",
    estadoHecho: "Hecha",
    estadoDefault: "Sin empezar",
  },
  Proyecto: {
    relacionProp: "",
    bdLabel: "Tareas de proyectos",
    bdIcono: "🗂️",
    tipoProp: "status",
    propEstado: "Estado",
    estadoHecho: "Listo",
    estadoDefault: "Sin empezar",
  },
  Meta: {
    relacionProp: "🎯 Meta (Foco diario)",
    bdLabel: "Foco & Intención Diaria",
    bdIcono: "🎯",
    tipoProp: "checkbox",
    propEstado: "Hecha",
    estadoHecho: "Hecha",
    estadoDefault: "Pendiente",
  },
};

function esBloqueVinculado(bloque) {
  if (!bloque || typeof bloque !== "object") return false;
  const meta = ORIGEN_A_RELACION_TB[bloque.origen];
  return Boolean(meta && String(bloque.origen_id || "").trim());
}

function resolverTransicionCompletado(bloque) {
  const vinculado = esBloqueVinculado(bloque);
  const meta = ORIGEN_A_RELACION_TB[(bloque && bloque.origen) || ""] || null;
  const nuevoCompletado = !(bloque && bloque.completado);

  if (!vinculado || !meta) {
    return {
      vinculado: false,
      origen: (bloque && bloque.origen) || "Manual",
      origen_id: (bloque && bloque.origen_id) || "",
      bdLabel: "Bloque manual",
      bdIcono: "⏱️",
      nuevoCompletado,
      estadoAnterior: "",
      estadoDestino: nuevoCompletado ? "Completado" : "Pendiente",
      esReversion: !nuevoCompletado,
    };
  }

  if (nuevoCompletado) {
    const prevRaw = String(bloque.estado_origen_actual || bloque.estado_anterior || "").trim();
    const estadoAnterior = prevRaw && prevRaw !== meta.estadoHecho ? prevRaw : meta.estadoDefault;
    return {
      vinculado: true,
      origen: bloque.origen,
      origen_id: String(bloque.origen_id || "").trim(),
      bdLabel: meta.bdLabel,
      bdIcono: meta.bdIcono,
      nuevoCompletado: true,
      estadoAnterior,
      estadoDestino: meta.estadoHecho,
      esReversion: false,
    };
  }

  const prevSaved = String(bloque.estado_anterior || "").trim();
  const estadoDestino = prevSaved && prevSaved !== meta.estadoHecho ? prevSaved : meta.estadoDefault;
  return {
    vinculado: true,
    origen: bloque.origen,
    origen_id: String(bloque.origen_id || "").trim(),
    bdLabel: meta.bdLabel,
    bdIcono: meta.bdIcono,
    nuevoCompletado: false,
    estadoAnterior: meta.estadoHecho,
    estadoDestino,
    esReversion: true,
  };
}

function upsertRespaldoSyncTB(lista, entrada) {
  const arr = Array.isArray(lista) ? [...lista] : [];
  if (!entrada || !entrada.blockId) return arr;
  const idx = arr.findIndex((item) => item && item.blockId === entrada.blockId);
  if (idx >= 0) {
    arr[idx] = { ...arr[idx], ...entrada, intentos: Number(arr[idx].intentos || 0) + 1 };
  } else {
    arr.push({ ...entrada, intentos: Number(entrada.intentos || 1) });
  }
  return arr;
}

function removerRespaldoSyncTB(lista, blockId) {
  return (Array.isArray(lista) ? lista : []).filter((item) => item && item.blockId !== blockId);
}

function formatearTimerMMSS(segundos) {
  const s = Math.max(0, Math.round(Number(segundos) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function construirPayloadMicrotarea2Min(card, fecha, totalActual = 0, focoPageId = "") {
  if (!card || !card.origen || !card.origen_id) {
    return { ok: false, error: "Card inválida para microtarea de 2 minutos." };
  }
  return {
    ok: true,
    payload: {
      titulo: String(card.titulo || "").trim(),
      origen: String(card.origen).trim(),
      origen_id: String(card.origen_id).trim(),
      fecha: String(fecha || "").trim(),
      foco_page_id: String(focoPageId || "").trim(),
      microtareas_2min: Math.max(1, Number(totalActual || 0) + 1),
    },
  };
}

function normalizarEstado2MinTB(estado) {
  const data = estado && typeof estado === "object" ? estado : {};
  const ids = (value) => [...new Set((Array.isArray(value) ? value : []).map((id) => String(id || "").trim()).filter(Boolean))];
  const count = Number(data.count);
  return {
    count: Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0,
    doneIds: ids(data.doneIds).slice(-100),
    queuedIds: ids(data.queuedIds),
  };
}

function actualizarCola2MinTB(estado, uid, accion) {
  const state = normalizarEstado2MinTB(estado);
  const id = String(uid || "").trim();
  if (!id) return state;
  if (accion === "agregar" && !state.doneIds.includes(id) && !state.queuedIds.includes(id)) {
    state.queuedIds.push(id);
  } else if (accion === "quitar") {
    state.queuedIds = state.queuedIds.filter((queuedId) => queuedId !== id);
  }
  return state;
}

function completarMicrotarea2MinTB(estado, card, fecha, totalActual = 0, focoPageId = "") {
  const state = normalizarEstado2MinTB(estado);
  const uid = String((card && card.uid) || "").trim();
  const origenId = String((card && card.origen_id) || "").trim();
  if (!uid || state.doneIds.includes(uid) || (origenId && state.doneIds.includes(origenId))) {
    return { ok: false, error: "La microtarea ya está completada o no tiene un ID válido." };
  }

  const payloadResult = construirPayloadMicrotarea2Min(card, fecha, totalActual, focoPageId);
  if (!payloadResult.ok) return payloadResult;

  return {
    ok: true,
    state: normalizarEstado2MinTB({
      count: payloadResult.payload.microtareas_2min,
      doneIds: [...state.doneIds, uid, origenId],
      queuedIds: state.queuedIds.filter((queuedId) => queuedId !== uid),
    }),
    payload: payloadResult.payload,
  };
}

function construirPayloadTimeBlock(datos) {
  const titulo = (datos.titulo || "").trim();
  if (!titulo) return { ok: false, error: "El título del bloque es obligatorio." };

  const inicio_min = redondearSlot15(datos.inicio_min, false);
  const fin_min = Math.max(inicio_min + SLOT_MIN, redondearSlot15(datos.fin_min, true));
  const payload = {
    titulo,
    fecha: (datos.fecha || "").trim(),
    inicio_min,
    fin_min,
    origen: (datos.origen || "").trim() || "Manual",
    origen_id: (datos.origen_id || "").trim() || "",
    completado: Boolean(datos.completado),
    nota: (datos.nota || "").trim() || "",
  };
  const pageId = (datos.pageId || "").trim();
  if (pageId) payload.page_id = pageId;
  if (datos.categoria) payload.categoria = String(datos.categoria).trim();
  if (datos.estado_anterior !== undefined) payload.estado_anterior = String(datos.estado_anterior || "").trim();
  if (datos.sync_origen) payload.sync_origen = true;
  if (datos.estado_destino) payload.estado_destino = String(datos.estado_destino).trim();
  if (datos.foco_page_id) payload.foco_page_id = String(datos.foco_page_id).trim();
  return { ok: true, payload };
}

/**
 * Reconcilia bloques sincronizados desde Notion (`baseBlocks`) con el caché
 * local (`localItems`), evitando duplicados cuando un bloque `tb-loc-*` ya
 * obtuvo su ID real en Notion y preservando `completado` local pendiente.
 */
function reconciliarBloquesLocales(baseBlocks, localItems) {
  const base = Array.isArray(baseBlocks) ? baseBlocks.map((b) => ({ ...b })) : [];
  const porId = new Map(base.map((b) => [b.id, b]));
  const items = Array.isArray(localItems) ? localItems : [];
  const itemsRestantes = [];

  items.forEach((it) => {
    if (!it || !it.id) return;
    if (it._eliminado) {
      porId.delete(it.id);
      itemsRestantes.push(it);
      return;
    }
    if (String(it.id).startsWith("tb-loc-")) {
      const match = [...porId.values()].find((b) => {
        if (b.fecha !== it.fecha) return false;
        if (it.origen_id && b.origen_id) return b.origen_id === it.origen_id;
        return b.titulo === it.titulo && Number(b.inicio_min) === Number(it.inicio_min) && b.origen === it.origen;
      });
      if (match) {
        if (it.completado && !match.completado) {
          match.completado = true;
          if (it.estado_anterior) match.estado_anterior = it.estado_anterior;
          if (it.estado_origen_actual) match.estado_origen_actual = it.estado_origen_actual;
        }
        return;
      }
    }
    porId.set(it.id, it);
    itemsRestantes.push(it);
  });

  return { bloques: [...porId.values()], itemsRestantes };
}

const CATEGORIAS_TIME_BLOCK = [
  { id: "Sueño", label: "Sueño", color: "#a855f7" },
  { id: "Comidas", label: "Comidas", color: "#ffb961" },
  { id: "Sabri Studios", label: "Sabri Studios", color: "#ff5f52" },
  { id: "Estudio", label: "Estudio", color: "#38bdf8" },
  { id: "Hábitos", label: "Hábitos", color: "#53a759" },
  { id: "Ocio", label: "Ocio", color: "#f472b6" },
  { id: "Relaciones", label: "Relaciones", color: "#eab308" },
  { id: "Salidas", label: "Salidas", color: "#fb923c" },
  { id: "Otros", label: "Otros", color: "#8e8e93" },
];

function obtenerColorCategoriaTB(categoria, origen) {
  const cat = String(categoria || "").trim();
  const encontrada = CATEGORIAS_TIME_BLOCK.find((c) => c.id.toLowerCase() === cat.toLowerCase());
  if (encontrada) return encontrada.color;
  const orig = String(origen || "").toLowerCase();
  if (orig.includes("hábit") || orig.includes("habit")) return "#53a759";
  if (orig.includes("ocio")) return "#f472b6";
  if (orig.includes("relacion")) return "#eab308";
  if (orig.includes("agenda")) return "#38bdf8";
  if (orig.includes("meta")) return "#ffb961";
  return "#ff5f52";
}

function sumarUnDiaIso(fechaIso) {
  const [a, m, d] = String(fechaIso || "").slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return "";
  const dt = new Date(Date.UTC(a, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

/**
 * Si finMin <= inicioMin (ej. Sueño 23:30 a 07:30), divide en dos bloques:
 * [inicioMin..1440] en fechaBaseIso y [0..finMin] en el día siguiente.
 */
function dividirBloqueMedianoche(inicioMin, finMin, fechaBaseIso) {
  const ini = redondearSlot15(inicioMin, false);
  const finRaw = Math.round((Number(finMin) || 0) / SLOT_MIN) * SLOT_MIN;
  if (finRaw > ini && finRaw <= 1440) {
    return [{ fecha: fechaBaseIso, inicio_min: ini, fin_min: finRaw }];
  }
  const siguiente = sumarUnDiaIso(fechaBaseIso);
  const parte1 = { fecha: fechaBaseIso, inicio_min: ini, fin_min: 1440 };
  if (finRaw <= 0) return [parte1];
  return [parte1, { fecha: siguiente, inicio_min: 0, fin_min: Math.min(1440, finRaw) }];
}

function calcularArcoReloj24(inicioMin, finMin, cx, cy, radio) {
  const ini = Math.max(0, Math.min(1440, Number(inicioMin) || 0));
  const fin = Math.max(ini + 15, Math.min(1440, Number(finMin) || ini + 15));
  const a1 = ((ini / 1440) * 360 - 90) * (Math.PI / 180);
  const a2 = ((fin / 1440) * 360 - 90) * (Math.PI / 180);
  const x1 = cx + radio * Math.cos(a1);
  const y1 = cy + radio * Math.sin(a1);
  const x2 = cx + radio * Math.cos(a2);
  const y2 = cy + radio * Math.sin(a2);
  const largeArc = fin - ini > 720 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radio} ${radio} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * Arma la vista «Mi día» del celular. Hoy: bloques ya empezados más los huecos
 * desde las 00:00 hasta ahora, y lo que viene aparte. Ayer: el día completo.
 * Mañana: solo lo planificado.
 */
function construirMiDiaTB(bloques, offset, ahoraMin) {
  const alinearArriba = (m) => Math.ceil(m / SLOT_MIN) * SLOT_MIN;
  const alinearAbajo = (m) => Math.floor(m / SLOT_MIN) * SLOT_MIN;
  const ordenados = (Array.isArray(bloques) ? bloques : [])
    .filter((b) => b && !b._eliminado)
    .slice()
    .sort((a, b) => Number(a.inicio_min) - Number(b.inicio_min));
  const comoFila = (b) => ({
    tipo: "bloque",
    inicio_min: Number(b.inicio_min),
    fin_min: Number(b.fin_min),
    actual: offset === 0 && Number(b.inicio_min) <= ahoraMin && ahoraMin < Number(b.fin_min),
    bloque: b,
  });
  if (offset === 1) return { filas: ordenados.map(comoFila), masTarde: [] };

  const limite = offset === -1 ? 1440 : alinearAbajo(ahoraMin);
  const yaEmpezo = (b) => offset === -1 || Number(b.inicio_min) <= ahoraMin;
  const filas = [];
  let cursor = 0;
  const agregarHueco = (hasta) => {
    const inicio_min = alinearArriba(cursor);
    const fin_min = alinearAbajo(hasta);
    if (fin_min - inicio_min >= SLOT_MIN) filas.push({ tipo: "hueco", inicio_min, fin_min });
  };
  ordenados.filter(yaEmpezo).forEach((b) => {
    agregarHueco(Number(b.inicio_min));
    filas.push(comoFila(b));
    cursor = Math.max(cursor, Number(b.fin_min));
  });
  agregarHueco(limite);
  return { filas, masTarde: ordenados.filter((b) => !yaEmpezo(b)).map(comoFila) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    construirMiDiaTB,
    SLOT_MIN,
    SLOTS_POR_DIA,
    DURACION_DEFAULT_MIN,
    DURACION_2MIN_SEG,
    UMBRAL_SIN_PAUSA_MIN,
    BLOQUES_MANUALES_PRESETS,
    ORIGEN_A_RELACION_TB,
    CATEGORIAS_TIME_BLOCK,
    obtenerColorCategoriaTB,
    dividirBloqueMedianoche,
    calcularArcoReloj24,
    formatearHoraMin,
    parsearHoraAMin,
    redondearSlot15,
    detectarSolapamiento,
    buscarProximoHuecoLibre15,
    asignarColumnasSolapamiento,
    evaluarAlertaSinPausaDetallada,
    calcularAlertaSinPausa,
    construirBandejaCards,
    esBloqueVinculado,
    resolverTransicionCompletado,
    upsertRespaldoSyncTB,
    removerRespaldoSyncTB,
    formatearTimerMMSS,
    construirPayloadMicrotarea2Min,
    normalizarEstado2MinTB,
    actualizarCola2MinTB,
    completarMicrotarea2MinTB,
    construirPayloadTimeBlock,
    reconciliarBloquesLocales,
  };
}
