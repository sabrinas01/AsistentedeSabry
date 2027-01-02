// Lógica pura del asistente de voz y del resumen semanal del Planificador.
const ASIS_INICIO_MIN = 10 * 60;
const ASIS_FIN_MIN = 23 * 60;
const ASIS_DIAS_ATRAS = 4;

const ASIS_CATEGORIAS = ["Sueño", "Comidas", "Sabri Studios", "Estudio", "Hábitos", "Ocio", "Relaciones", "Salidas", "Otros"];
const ASIS_CATEGORIAS_PRIORIZABLES = ["Sabri Studios", "Estudio", "Hábitos", "Relaciones", "Ocio", "Salidas"];

// El orden importa: gana la primera categoría que coincide.
const ASIS_PALABRAS = [
    ["Sueño", "dormi|siesta|sueno"],
    ["Comidas", "almor|cen[eaé]|desayun|merend|comi|cocin"],
    ["Sabri Studios", "sabri|studio|cliente|demo|prospect|landing|carrusel|presupuesto"],
    ["Estudio", "estudi|curso|clase|facultad|examen"],
    ["Hábitos", "gym|gimnasio|entren|camin|yoga|medit|journal|habito"],
    ["Salidas", "sali |salida|bar|boliche|cafe con|paseo"],
    ["Relaciones", "famil|amig|pareja|mama|papa|hermana|hermano|llamada con"],
    ["Ocio", "serie|pelicula|leer|lei|libro|juego|jugue|redes|instagram|tiktok|youtube|descans"],
];

function _asisNormalizar(texto) {
    return String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function proponerCategoria(texto) {
    const t = _asisNormalizar(texto);
    const match = ASIS_PALABRAS.find(([, patron]) => new RegExp(`\\b(${_asisNormalizar(patron)})`).test(t));
    return match ? match[0] : "";
}

/** Tramos de hasta una hora sin ningún bloque, entre las 10:00 y `hastaMin` (máx. 23:00). */
function calcularHuecos(bloques, hastaMin = ASIS_FIN_MIN) {
    const limite = Math.floor(Math.min(ASIS_FIN_MIN, hastaMin) / 15) * 15;
    const ocupados = (bloques || [])
        .map((b) => [Number(b.inicio_min), Number(b.fin_min)])
        .filter(([ini, fin]) => fin > ini)
        .sort((a, b) => a[0] - b[0]);
    const libres = [];
    let cursor = ASIS_INICIO_MIN;
    [...ocupados, [limite, limite]].forEach(([ini, fin]) => {
        const hasta = Math.min(ini, limite);
        while (cursor < hasta) {
            const corte = Math.min(hasta, (Math.floor(cursor / 60) + 1) * 60);
            libres.push({ inicio_min: cursor, fin_min: corte });
            cursor = corte;
        }
        cursor = Math.max(cursor, fin);
    });
    return libres;
}

/** Interpreta lo dicho: saltear, repetir lo anterior (con hora opcional) o una actividad. */
function interpretarRespuesta(texto) {
    const t = _asisNormalizar(texto).trim();
    if (/^(no me acuerdo|no se|saltear|saltea|salte|saltar|salta|paso)\b/.test(t)) return { tipo: "saltear" };
    const igual = t.match(/^(lo mismo|igual|segui)\b(?:.*?hasta las? (\d{1,2}))?/);
    if (igual) {
        let hora = igual[2] ? Number(igual[2]) : null;
        if (hora !== null && hora < 10) hora += 12; // "hasta las 4" es a las 16
        return { tipo: "repetir", hastaMin: hora === null ? null : hora * 60 };
    }
    return { tipo: "actividad", titulo: String(texto || "").trim() };
}

/** Une tramos consecutivos del mismo día con igual actividad y categoría. */
function unirBloques(capturas) {
    const unidos = [];
    [...capturas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio_min - b.inicio_min).forEach((c) => {
        const prev = unidos[unidos.length - 1];
        if (prev && prev.fecha === c.fecha && prev.fin_min === c.inicio_min && prev.titulo === c.titulo && prev.categoria === c.categoria) {
            prev.fin_min = c.fin_min;
        } else {
            unidos.push({ ...c });
        }
    });
    return unidos;
}

function _asisSumarDias(iso, dias) {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
}

/** Horas por categoría de la semana (lunes a domingo) que contiene `hoyIso`. */
function resumirSemana(bloques, hoyIso) {
    const diaSemana = new Date(`${hoyIso}T12:00:00Z`).getUTCDay();
    const desde = _asisSumarDias(hoyIso, -((diaSemana + 6) % 7));
    const hasta = _asisSumarDias(desde, 6);
    const minutos = new Map(ASIS_CATEGORIAS.map((c) => [c, 0]));
    (bloques || [])
        .filter((b) => b.fecha >= desde && b.fecha <= hasta)
        .forEach((b) => {
            const cat = ASIS_CATEGORIAS.includes(b.categoria) ? b.categoria : "Sin categoría";
            const dur = Math.max(0, Number(b.fin_min) - Number(b.inicio_min)) || 0;
            minutos.set(cat, (minutos.get(cat) || 0) + dur);
        });
    const porCategoria = [...minutos]
        .filter(([, m]) => m > 0)
        .map(([categoria, m]) => ({ categoria, minutos: m }))
        .sort((a, b) => b.minutos - a.minutos);
    const totalMin = porCategoria.reduce((s, x) => s + x.minutos, 0);
    const sinTiempo = ASIS_CATEGORIAS.filter((c) => !minutos.get(c));
    const prioridades = totalMin === 0 ? [] : [...ASIS_CATEGORIAS_PRIORIZABLES]
        .sort((a, b) => minutos.get(a) - minutos.get(b))
        .slice(0, 3)
        .map((categoria) => ({
            categoria,
            razon: minutos.get(categoria) === 0
                ? "No tuvo tiempo esta semana."
                : `Tuvo ${formatearHorasAsis(minutos.get(categoria))} esta semana.`,
        }));
    return { desde, hasta, totalMin, porCategoria, sinTiempo, prioridades };
}

function formatearHorasAsis(minutos) {
    return `${String(Math.round((minutos / 60) * 10) / 10).replace(".", ",")} h`;
}

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        ASIS_INICIO_MIN,
        ASIS_FIN_MIN,
        ASIS_DIAS_ATRAS,
        proponerCategoria,
        calcularHuecos,
        interpretarRespuesta,
        unirBloques,
        resumirSemana,
        formatearHorasAsis,
    };
}
