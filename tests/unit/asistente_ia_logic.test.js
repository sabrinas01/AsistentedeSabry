/**
 * Tests unitarios de la lógica pura del Asistente IA de chequeo horario por área
 * (src/utils/asistente_ia_logic.js).
 */
const {
  AREAS_ASISTENTE_IA,
  SETENTA_Y_DOS_HORAS_MS,
  evaluarAreasPendientes,
  debeDispararChequeoHorario,
  extraerPropuestaAccionGemini,
  construirAccionYaLoHice,
} = require('../../src/utils/asistente_ia_logic.js');

describe('AREAS_ASISTENTE_IA', () => {
  test('contiene exactamente 12 áreas activas (incluye proyectos, excluye inicio y accesos-directos)', () => {
    expect(AREAS_ASISTENTE_IA).toHaveLength(12);
    const ids = AREAS_ASISTENTE_IA.map((a) => a.id);
    expect(ids).toContain('proyectos');
    expect(ids).toContain('habitos-y-disciplina');
    expect(ids).toContain('gestion-emocional');
    expect(ids).not.toContain('inicio');
    expect(ids).not.toContain('accesos-directos');
  });
});

describe('evaluarAreasPendientes', () => {
  test('prioriza metas diarias (Hábitos y Gestión emocional) y luego áreas con >72h sin actividad', () => {
    const ahora = 1_700_000_000_000;
    const resumenes = {};
    for (const a of AREAS_ASISTENTE_IA) {
      resumenes[a.id] = { pendientesCount: 0, habitosSinTildarCount: 0, ultimoRegistroMs: ahora - 1000 };
    }
    resumenes['finanzas'] = { pendientesCount: 2, ultimoRegistroMs: ahora - SETENTA_Y_DOS_HORAS_MS - 5000 };
    resumenes['habitos-y-disciplina'] = { habitosSinTildarCount: 1, ultimoRegistroMs: ahora - 3600000 };

    const res = evaluarAreasPendientes(resumenes, ahora);
    expect(res.map((a) => a.id)).toEqual(['habitos-y-disciplina', 'finanzas']);
    expect(res[0].motivos[0]).toContain('hábito');
    expect(res[1].sinActividad72h).toBe(true);
  });
});

describe('debeDispararChequeoHorario (reglas de convivencia Push y Focus)', () => {
  const ahoraMs = 1_700_000_000_000;
  const base = {
    ahoraMin: 12 * 60,
    ahoraMs,
    blindajeNocturno: true,
    modoFocusActivo: false,
    pospuestoHastaMs: 0,
    ultimoPushSomaticoMs: 0,
    ultimoPushAsistenteMs: 0,
    ultimaInteraccionChatMs: 0,
    areasPendientes: [{ id: 'habitos-y-disciplina', nombre: 'Hábitos y disciplina' }],
  };

  test('pausa en Blindaje Nocturno (01:30–06:00)', () => {
    expect(debeDispararChequeoHorario({ ...base, ahoraMin: 120 }).motivo).toBe('blindaje_nocturno');
  });

  test('pausa cuando Modo Focus está activo', () => {
    expect(debeDispararChequeoHorario({ ...base, modoFocusActivo: true }).motivo).toBe('modo_focus');
  });

  test('pausa si fue pospuesto', () => {
    expect(debeDispararChequeoHorario({ ...base, pospuestoHastaMs: ahoraMs + 60000 }).motivo).toBe('pospuesto');
  });

  test('pausa si hubo interacción en chat hace <30 min', () => {
    expect(debeDispararChequeoHorario({ ...base, ultimaInteraccionChatMs: ahoraMs - 10 * 60000 }).motivo).toBe('interaccion_reciente_30m');
  });

  test('respeta cooldown de 15 min respecto a pushes somáticos', () => {
    expect(debeDispararChequeoHorario({ ...base, ultimoPushSomaticoMs: ahoraMs - 5 * 60000 }).motivo).toBe('cooldown_15m_somatico');
  });

  test('respeta intervalo de 60 min del Asistente IA', () => {
    expect(debeDispararChequeoHorario({ ...base, ultimoPushAsistenteMs: ahoraMs - 40 * 60000 }).motivo).toBe('frecuencia_60m');
  });

  test('dispara con el área prioritaria cuando se cumplen todas las condiciones', () => {
    const res = debeDispararChequeoHorario(base);
    expect(res.disparar).toBe(true);
    expect(res.areaPrioritaria.id).toBe('habitos-y-disciplina');
  });
});

describe('extraerPropuestaAccionGemini y construirAccionYaLoHice', () => {
  test('extrae JSON con proposedAction desde bloque markdown o JSON directo', () => {
    const raw = '```json\n{"reply":"¿Confirmás?","proposedAction":{"resumen":"Marcar hábito","accion":"actualizar_habito_disciplina","datos":{"page_id":"1"}}}\n```';
    const parsed = extraerPropuestaAccionGemini(raw);
    expect(parsed.reply).toBe('¿Confirmás?');
    expect(parsed.proposedAction.accion).toBe('actualizar_habito_disciplina');
  });

  test('tolera texto plano sin romper', () => {
    const parsed = extraerPropuestaAccionGemini('Hola Sabry, ¿cómo venís hoy?');
    expect(parsed.reply).toBe('Hola Sabry, ¿cómo venís hoy?');
    expect(parsed.proposedAction).toBeNull();
  });

  test('construirAccionYaLoHice arma propuesta de 1 clic para hábitos y recordatorios', () => {
    const p1 = construirAccionYaLoHice('habitos-y-disciplina', { id: 'h1', nombre: 'Leer', historial_fechas: '2026-12-28' }, '2026-12-29');
    expect(p1.accion).toBe('actualizar_habito_disciplina');
    expect(p1.datos.historial_fechas).toBe('2026-12-28, 2026-12-29');

    const p2 = construirAccionYaLoHice('recordatorios-diarios', { id: 'r1', nombre: 'Agua' }, '2026-12-29');
    expect(p2.accion).toBe('actualizar_recordatorio_diario');
    expect(p2.datos.estado).toBe('Hecha');
  });
});
