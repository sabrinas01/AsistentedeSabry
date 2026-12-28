const {
  proponerCategoria,
  calcularHuecos,
  interpretarRespuesta,
  unirBloques,
  resumirSemana,
} = require('../../src/utils/planificador_asistente_logic.js');

describe('asistente del planificador', () => {
  test('propone una categoría existente o la deja vacía', () => {
    expect(proponerCategoria('Almorcé con calma')).toBe('Comidas');
    expect(proponerCategoria('armé la demo de un cliente')).toBe('Sabri Studios');
    expect(proponerCategoria('estudié inglés')).toBe('Estudio');
    expect(proponerCategoria('trámites del banco')).toBe('');
  });

  test('parte los huecos por hora y respeta los bloques cargados y el horario', () => {
    const huecos = calcularHuecos([{ inicio_min: 660, fin_min: 750 }], 810);
    expect(huecos).toEqual([
      { inicio_min: 600, fin_min: 660 },
      { inicio_min: 750, fin_min: 780 },
      { inicio_min: 780, fin_min: 810 },
    ]);
    expect(calcularHuecos([], 540)).toEqual([]);
    expect(calcularHuecos([], 1440).pop()).toEqual({ inicio_min: 1320, fin_min: 1380 });
  });

  test('interpreta saltear, repetir y actividad', () => {
    expect(interpretarRespuesta('No me acuerdo').tipo).toBe('saltear');
    expect(interpretarRespuesta('salteá').tipo).toBe('saltear');
    expect(interpretarRespuesta('lo mismo hasta las 4')).toEqual({ tipo: 'repetir', hastaMin: 960 });
    expect(interpretarRespuesta('Lo mismo')).toEqual({ tipo: 'repetir', hastaMin: null });
    expect(interpretarRespuesta('Reunión')).toEqual({ tipo: 'actividad', titulo: 'Reunión' });
  });

  test('une tramos consecutivos iguales', () => {
    const base = { fecha: '2026-12-28', titulo: 'Demo', categoria: 'Sabri Studios' };
    expect(unirBloques([
      { ...base, inicio_min: 660, fin_min: 720 },
      { ...base, inicio_min: 600, fin_min: 660 },
    ])).toEqual([{ ...base, inicio_min: 600, fin_min: 720 }]);
  });

  test('resume la semana de lunes a domingo con 3 prioridades', () => {
    const r = resumirSemana([
      { fecha: '2026-12-28', inicio_min: 600, fin_min: 720, categoria: 'Sabri Studios' },
      { fecha: '2026-12-29', inicio_min: 600, fin_min: 660, categoria: '' },
      { fecha: '2026-12-27', inicio_min: 600, fin_min: 900, categoria: 'Estudio' },
    ], '2026-12-30');
    expect(r.desde).toBe('2026-12-28');
    expect(r.totalMin).toBe(180);
    expect(r.porCategoria.map((c) => c.categoria)).toEqual(['Sabri Studios', 'Sin categoría']);
    expect(r.sinTiempo).toContain('Estudio');
    expect(r.prioridades.map((p) => p.categoria)).toEqual(['Estudio', 'Hábitos', 'Relaciones']);
  });
});
