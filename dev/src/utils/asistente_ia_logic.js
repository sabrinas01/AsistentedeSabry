/**
 * Lógica pura (sin DOM, sin red) del Asistente IA de chequeo horario por área.
 * Cubre las 12 áreas activas del sidebar (excluyendo Inicio y Accesos directos),
 * reglas de priorización, reglas anti-colisión Push/Focus y parseo seguro de
 * acciones propuestas para confirmación en 1 clic antes de escribir en Notion.
 */

const AREAS_ASISTENTE_IA = [
  { id: "habitos-y-disciplina", nombre: "Hábitos y disciplina", href: "habitos-y-disciplina.html", esMetaDiaria: true },
  { id: "gestion-emocional", nombre: "Gestión emocional", href: "gestion-emocional.html", esMetaDiaria: true },
  { id: "recordatorios-diarios", nombre: "Recordatorios diarios", href: "recordatorios-diarios.html", esMetaDiaria: false },
  { id: "recordatorios-varios", nombre: "Recordatorios varios", href: "recordatorios-varios.html", esMetaDiaria: false },
  { id: "agenda-personal", nombre: "Agenda personal", href: "agenda-personal.html", esMetaDiaria: false },
  { id: "planificador", nombre: "Planificador", href: "planificador.html", esMetaDiaria: false },
  { id: "proyectos", nombre: "Proyectos", href: "proyectos.html", esMetaDiaria: false },
  { id: "finanzas", nombre: "Finanzas", href: "finanzas.html", esMetaDiaria: false },
  { id: "salud", nombre: "Salud", href: "salud.html", esMetaDiaria: false },
  { id: "ocio", nombre: "Ocio", href: "ocio.html", esMetaDiaria: false },
  { id: "relaciones-y-limites", nombre: "Relaciones y límites", href: "relaciones-y-limites.html", esMetaDiaria: false },
  { id: "desarrollo-personal", nombre: "Desarrollo personal", href: "desarrollo-personal.html", esMetaDiaria: false },
];

const SETENTA_Y_DOS_HORAS_MS = 72 * 3600 * 1000;
const COOLDOWN_SOMATICO_MS = 15 * 60 * 1000;
const INTERVALO_CHEQUEO_MS = 60 * 60 * 1000;
const SILENCIO_CHAT_MS = 30 * 60 * 1000;

/**
 * Evalúa qué áreas están pendientes (ítems abiertos, hábitos sin tildar o >72h sin registro)
 * y las ordena priorizando metas diarias (Hábitos, Gestión emocional) y mayor antigüedad.
 */
function evaluarAreasPendientes(resumenesPorArea = {}, ahoraMs = Date.now()) {
  const pendientes = [];
  for (const area of AREAS_ASISTENTE_IA) {
    const info = resumenesPorArea[area.id] || {};
    const pendientesCount = Math.max(0, Number(info.pendientesCount) || 0);
    const habitosSinTildarCount = Math.max(0, Number(info.habitosSinTildarCount) || 0);
    const ultimoMs = info.ultimoRegistroMs !== undefined && info.ultimoRegistroMs !== null
      ? Number(info.ultimoRegistroMs)
      : null;
    const sinActividad72h = ultimoMs === null || (Number.isFinite(ultimoMs) && (ahoraMs - ultimoMs) >= SETENTA_Y_DOS_HORAS_MS);
    const tienePendientes = pendientesCount > 0 || habitosSinTildarCount > 0 || sinActividad72h;

    if (!tienePendientes) continue;

    const motivos = [];
    if (habitosSinTildarCount > 0) motivos.push(`${habitosSinTildarCount} hábito(s) sin tildar hoy`);
    if (pendientesCount > 0) motivos.push(`${pendientesCount} pendiente(s) abierto(s)`);
    if (sinActividad72h) motivos.push("más de 72h sin actividad");

    pendientes.push({
      ...area,
      pendientesCount,
      habitosSinTildarCount,
      ultimoRegistroMs: ultimoMs,
      sinActividad72h,
      motivos,
      primerItem: info.primerItem || null,
    });
  }

  pendientes.sort((a, b) => {
    if (a.esMetaDiaria !== b.esMetaDiaria) return a.esMetaDiaria ? -1 : 1;
    const ua = a.ultimoRegistroMs === null ? -Infinity : a.ultimoRegistroMs;
    const ub = b.ultimoRegistroMs === null ? -Infinity : b.ultimoRegistroMs;
    if (ua !== ub) return ua - ub;
    return (b.pendientesCount + b.habitosSinTildarCount) - (a.pendientesCount + a.habitosSinTildarCount);
  });

  return pendientes;
}

/**
 * Aplica las reglas de convivencia Push y pausas (Blindaje Nocturno, Modo Focus,
 * Posponer, cooldown de 15 min con pushes somáticos e interacción reciente 30 min).
 */
function debeDispararChequeoHorario({
  ahoraMin,
  ahoraMs,
  blindajeNocturno = true,
  modoFocusActivo = false,
  pospuestoHastaMs = 0,
  ultimoPushSomaticoMs = 0,
  ultimoPushAsistenteMs = 0,
  ultimaInteraccionChatMs = 0,
  areasPendientes = [],
}) {
  if (blindajeNocturno && ahoraMin >= 90 && ahoraMin < 360) {
    return { disparar: false, motivo: "blindaje_nocturno", areaPrioritaria: null };
  }
  if (modoFocusActivo) {
    return { disparar: false, motivo: "modo_focus", areaPrioritaria: null };
  }
  if (pospuestoHastaMs && ahoraMs < Number(pospuestoHastaMs)) {
    return { disparar: false, motivo: "pospuesto", areaPrioritaria: null };
  }
  if (ultimaInteraccionChatMs && (ahoraMs - Number(ultimaInteraccionChatMs)) < SILENCIO_CHAT_MS) {
    return { disparar: false, motivo: "interaccion_reciente_30m", areaPrioritaria: null };
  }
  if (ultimoPushSomaticoMs && (ahoraMs - Number(ultimoPushSomaticoMs)) < COOLDOWN_SOMATICO_MS) {
    return { disparar: false, motivo: "cooldown_15m_somatico", areaPrioritaria: null };
  }
  if (ultimoPushAsistenteMs && (ahoraMs - Number(ultimoPushAsistenteMs)) < INTERVALO_CHEQUEO_MS) {
    return { disparar: false, motivo: "frecuencia_60m", areaPrioritaria: null };
  }
  if (!Array.isArray(areasPendientes) || areasPendientes.length === 0) {
    return { disparar: false, motivo: "sin_areas_pendientes", areaPrioritaria: null };
  }
  return { disparar: true, motivo: "ok", areaPrioritaria: areasPendientes[0] };
}

/**
 * Extrae respuesta conversacional y acción propuesta (si la hay) desde texto o JSON de Gemini.
 */
function extraerPropuestaAccionGemini(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt) {
    return { reply: "No recibí respuesta del asistente. Probá de nuevo en unos segundos.", proposedAction: null };
  }

  let candidate = txt;
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    candidate = fenced[1].trim();
  }

  if (candidate.startsWith("{") && candidate.endsWith("}")) {
    try {
      const parsed = JSON.parse(candidate);
      const reply = String(parsed.reply || parsed.mensaje || "").trim() || txt;
      const pa = parsed.proposedAction && typeof parsed.proposedAction === "object"
        ? parsed.proposedAction
        : null;
      if (pa && pa.accion && pa.resumen) {
        return {
          reply,
          proposedAction: {
            resumen: String(pa.resumen).trim(),
            accion: String(pa.accion).trim(),
            datos: pa.datos && typeof pa.datos === "object" ? pa.datos : {},
          },
        };
      }
      return { reply, proposedAction: null };
    } catch (_e) {
      // Si no es JSON válido, devolver texto plano sin romper el chat
    }
  }

  return { reply: txt, proposedAction: null };
}

/**
 * Construye la propuesta de escritura en Notion para el botón rápido "Ya lo hice"
 * según el área y su primer ítem pendiente, siempre lista para confirmación en 1 clic.
 */
function construirAccionYaLoHice(areaId, primerItem, hoyIso) {
  if (!primerItem || !primerItem.id) return null;
  const nombre = primerItem.nombre || "ítem pendiente";

  if (areaId === "recordatorios-diarios") {
    return {
      resumen: `Marcar "${nombre}" como Hecha en Recordatorios Diarios`,
      accion: "actualizar_recordatorio_diario",
      datos: { page_id: primerItem.id, estado: "Hecha" },
    };
  }
  if (areaId === "recordatorios-varios") {
    return {
      resumen: `Marcar "${nombre}" como Hecha en Recordatorios Varios`,
      accion: "actualizar_recordatorio_varios",
      datos: { page_id: primerItem.id, estado: "Hecha" },
    };
  }
  if (areaId === "habitos-y-disciplina") {
    return {
      resumen: `Registrar hábito "${nombre}" como hecho hoy (${hoyIso})`,
      accion: "actualizar_habito_disciplina",
      datos: {
        page_id: primerItem.id,
        nombre,
        ultima_fecha: hoyIso,
        historial_fechas: primerItem.historial_fechas
          ? `${primerItem.historial_fechas}, ${hoyIso}`
          : hoyIso,
      },
    };
  }
  if (areaId === "agenda-personal") {
    return {
      resumen: `Marcar evento "${nombre}" como Hecha en Agenda`,
      accion: "actualizar_evento",
      datos: { page_id: primerItem.id, estado: "Hecha" },
    };
  }
  return null;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    AREAS_ASISTENTE_IA,
    SETENTA_Y_DOS_HORAS_MS,
    COOLDOWN_SOMATICO_MS,
    INTERVALO_CHEQUEO_MS,
    SILENCIO_CHAT_MS,
    evaluarAreasPendientes,
    debeDispararChequeoHorario,
    extraerPropuestaAccionGemini,
    construirAccionYaLoHice,
  };
}
