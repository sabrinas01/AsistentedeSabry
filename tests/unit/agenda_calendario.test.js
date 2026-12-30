/**
 * Agenda unificada (SRS-FR-M5-524/525): lógica pura de src/utils/agenda_calendario.js
 * — fechas en hora de Argentina, grilla del mes, filtros por calendario y
 * unión de eventos de Notion con los de Google/Outlook (ICS).
 */
const AC = require('../../src/utils/agenda_calendario.js');

const RESP = {
  ok: true,
  notion: { ok: true, error: '' },
  calendarios: [
    { id: 'principal', nombre: 'Principal', grupo: 'Google · personal', color: '#4c8dff', ok: true, error: '' },
    { id: 'planner', nombre: 'Planner personal', grupo: 'Google · personal', color: '#8e8e93', oculto_por_defecto: true, ok: true, error: '' },
    { id: 'outlook1', nombre: 'Outlook 1', grupo: 'Outlook', color: 'rojo', ok: false, error: 'El enlace respondió 404' },
  ],
  eventosNotion: [
    { id: 'n1', nombre: 'Reunirme con Maty', fecha_inicio: '2026-12-30T17:00:00.000-03:00', fecha_fin: '2026-12-30T18:00:00.000-03:00' },
    { id: 'n2', nombre: 'Recordatorio', fecha_inicio: '2026-12-29', fecha_fin: '' },
  ],
  eventosIcs: [
    { id: 'p1', calendario: 'principal', nombre: 'Turno', inicio: '2026-12-29T09:00:00-03:00', fin: '2026-12-29T10:00:00-03:00', todo_el_dia: false, lugar: 'Pocito' },
    { id: 'p2', calendario: 'principal', nombre: 'Viaje', inicio: '2026-12-31', fin: '2027-01-02', todo_el_dia: true, lugar: '' },
    { id: 'pl', calendario: 'planner', nombre: 'Bloque viejo', inicio: '2026-12-29T15:00:00-03:00', fin: '2026-12-29T16:00:00-03:00', todo_el_dia: false },
  ],
};

describe('fechas', () => {
  test('hoyArgentinaIso usa UTC-03:00', () => {
    expect(AC.hoyArgentinaIso(Date.parse('2026-12-30T02:00:00Z'))).toBe('2026-12-29');
    expect(AC.hoyArgentinaIso(Date.parse('2026-12-30T03:00:00Z'))).toBe('2026-12-30');
  });

  test('rangoGrillaMes arma semanas completas de lunes a domingo', () => {
    expect(AC.rangoGrillaMes(2026, 12)).toEqual({ desde: '2026-11-30', hasta: '2027-01-03' });
    expect(AC.rangoGrillaMes(2027, 2)).toEqual({ desde: '2027-02-01', hasta: '2027-02-28' });
  });

  test('tituloMes en español', () => {
    expect(AC.tituloMes(2026, 12)).toBe('Diciembre 2026');
  });
});

describe('normalizar y filtrar', () => {
  const eventos = AC.normalizarEventos(RESP);
  const cals = AC.calendariosDisponibles(RESP);

  test('une Notion e ICS con la misma forma', () => {
    expect(eventos).toHaveLength(5);
    const maty = eventos.find((e) => e.id === 'n1');
    expect(maty.calendario).toBe('notion');
    expect(maty.todo_el_dia).toBe(false);
    expect(eventos.find((e) => e.id === 'n2').todo_el_dia).toBe(true);
  });

  test('Notion va primero y un color inválido cae al gris', () => {
    expect(cals.map((c) => c.id)).toEqual(['notion', 'principal', 'planner', 'outlook1']);
    expect(cals[3].color).toBe('#8e8e93');
    expect(cals[3].ok).toBe(false);
  });

  test('un evento de varios días aparece en cada día', () => {
    const viaje = eventos.find((e) => e.id === 'p2');
    expect(AC.diasQueCubre(viaje)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  test('eventosDelDia: día completo primero, después por hora, y respeta los ocultos', () => {
    const del29 = AC.eventosDelDia(eventos, '2026-12-29', new Set());
    expect(del29.map((e) => e.id)).toEqual(['n2', 'p1', 'pl']);
    const sinPlanner = AC.eventosDelDia(eventos, '2026-12-29', new Set(['planner']));
    expect(sinPlanner.map((e) => e.id)).toEqual(['n2', 'p1']);
  });

  test('horaTexto', () => {
    expect(AC.horaTexto(eventos.find((e) => e.id === 'p1'))).toBe('09:00 a 10:00');
    expect(AC.horaTexto(eventos.find((e) => e.id === 'n1'))).toBe('17:00 a 18:00');
    expect(AC.horaTexto(eventos.find((e) => e.id === 'p2'))).toBe('Todo el día');
  });

  test('construirCeldasMes marca hoy, días fuera del mes y colores sin repetir', () => {
    const celdas = AC.construirCeldasMes(2026, 12, eventos, new Set(['planner']), cals, '2026-12-29');
    expect(celdas).toHaveLength(35);
    expect(celdas[0]).toMatchObject({ iso: '2026-11-30', enMes: false });
    const c29 = celdas.find((c) => c.iso === '2026-12-29');
    expect(c29.esHoy).toBe(true);
    expect(c29.cantidad).toBe(2);
    expect(c29.colores).toEqual(['#ff5f52', '#4c8dff']);
  });
});

describe('calendarios ocultos', () => {
  beforeEach(() => localStorage.clear());

  test('sin filtro guardado aplica oculto_por_defecto', () => {
    const cals = AC.calendariosDisponibles(RESP);
    expect(Array.from(AC.leerOcultos(cals))).toEqual(['planner']);
  });

  test('lo que guardó la usuaria gana sobre el valor por defecto', () => {
    AC.guardarOcultos(new Set(['outlook1']));
    const cals = AC.calendariosDisponibles(RESP);
    expect(Array.from(AC.leerOcultos(cals))).toEqual(['outlook1']);
  });
});

describe('pedirRango', () => {
  beforeEach(() => {
    localStorage.clear();
    window.AsistenteConfig = { obtenerConfigEntorno: () => ({ apiBase: 'https://api.test' }) };
    window.AsistenteRT = { sesionVigente: () => ({ sessionToken: 'tok' }) };
  });

  test('llama al Worker con la sesión y guarda la respuesta para usarla sin conexión', async () => {
    const llamadas = [];
    const fetchOk = async (url, opts) => {
      llamadas.push({ url, opts });
      return { ok: true, status: 200, json: async () => RESP };
    };
    const r = await AC.pedirRango('2026-12-28', '2026-12-30', fetchOk);
    expect(r.ok).toBe(true);
    expect(llamadas[0].url).toBe('https://api.test/api/agenda/calendario?desde=2026-12-28&hasta=2026-12-30');
    expect(llamadas[0].opts.headers.Authorization).toBe('Bearer tok');

    const fetchCaido = async () => { throw new Error('offline'); };
    const r2 = await AC.pedirRango('2026-12-28', '2026-12-30', fetchCaido);
    expect(r2.ok).toBe(true);
    expect(r2.desdeCache).toBe(true);
  });

  test('sin sesión ni caché avisa que hay que iniciar sesión', async () => {
    window.AsistenteRT = { sesionVigente: () => null };
    const r = await AC.pedirRango('2026-12-01', '2026-12-31', async () => { throw new Error('no debería llamarse'); });
    expect(r.ok).toBe(false);
    expect(r.sinSesion).toBe(true);
  });
});

describe('textoAvisoConfig', () => {
  test('sin problemas no avisa nada', () => {
    expect(AC.textoAvisoConfig({ configCalendarios: { error: '', errores: [], validos: 3 } })).toBe('');
    expect(AC.textoAvisoConfig({})).toBe('');
  });

  test('explica un secreto faltante o mal armado', () => {
    expect(AC.textoAvisoConfig({ configCalendarios: { error: 'Falta el secreto ICS_CALENDARS en este Worker.', errores: [] } }))
      .toBe('Google y Outlook no se muestran: Falta el secreto ICS_CALENDARS en este Worker.');
  });

  test('lista los calendarios descartados con su motivo', () => {
    const t = AC.textoAvisoConfig({ configCalendarios: { error: '', errores: [{ posicion: 2, id: 'salud', motivo: 'falta pegar el enlace' }] } });
    expect(t).toBe('Revisá ICS_CALENDARS. Un calendario quedó afuera: calendario 2 (salud): falta pegar el enlace.');
  });
});
