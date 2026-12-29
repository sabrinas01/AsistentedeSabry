/**
 * Lectura y normalización en tiempo real desde la API de Notion v1.
 * Devuelve las mismas estructuras JSON que consumen los frontends estáticos.
 */

import { queryAllPages, getDatabaseSchema } from "./notion_write.js";
import { syncProyectos, syncTareasParaPlanificador } from "./notion_proyectos.js";

function titleText(prop, fallback = "") {
  const arr = prop?.title || [];
  return arr.map((t) => t.plain_text || "").join("").trim() || fallback;
}

function richText(prop, fallback = "") {
  const arr = prop?.rich_text || [];
  return arr.map((t) => t.plain_text || "").join("").trim() || fallback;
}

function selectName(prop, fallback = null) {
  return prop?.select?.name || fallback;
}

function statusName(prop, fallback = null) {
  return prop?.status?.name || fallback;
}

function multiSelectNames(prop) {
  return (prop?.multi_select || []).map((o) => o?.name).filter(Boolean);
}

function dateStart(prop, fallback = null) {
  return prop?.date?.start || fallback;
}

function dateEnd(prop, fallback = null) {
  return prop?.date?.end || fallback;
}

function formulaVal(prop) {
  const f = prop?.formula || {};
  if (f.type === "date") return f.date?.start || null;
  if (["string", "number", "boolean"].includes(f.type)) return f[f.type];
  return null;
}

function opcionesDeSchema(schema, propName, tipo, fallback = []) {
  const opts = (schema?.[propName]?.[tipo]?.options || []).map((o) => o?.name).filter(Boolean);
  return opts.length ? opts : [...fallback];
}

function hoyArgentinaIso() {
  const ahora = new Date(Date.now() - 3 * 3600 * 1000);
  return ahora.toISOString().slice(0, 10);
}

function offsetDiaIso(baseIso, dias) {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return dt.toISOString().slice(0, 10);
}

async function syncFinanzas(env, fetchFn) {
  const mesActual = hoyArgentinaIso().slice(0, 7);
  const inicioMes = `${mesActual}-01`;
  const [ingRaw, schIng, egrRaw, schEgr, cuotasRaw] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_INGRESOS, { filter: { property: "Fecha", date: { on_or_after: inicioMes } }, sorts: [{ property: "Fecha", direction: "descending" }] }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_INGRESOS, fetchFn),
    queryAllPages(env, env.NOTION_DB_EGRESOS, { filter: { property: "Fecha", date: { on_or_after: inicioMes } }, sorts: [{ property: "Fecha", direction: "descending" }] }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_EGRESOS, fetchFn),
    queryAllPages(env, env.NOTION_DB_CUOTASPENDIENTES, {}, fetchFn),
  ]);

  const finanzasIngresos = ingRaw
    .map((p) => {
      const pr = p.properties || {};
      const f = dateStart(pr.Fecha, "");
      return {
        id: p.id,
        titulo: titleText(pr.Titulo, "Sin título"),
        monto: pr.Monto?.number || 0,
        fecha: f.slice(0, 10),
        tipo: selectName(pr["Tipo de Ingreso"]),
      };
    })
    .filter((x) => x.fecha.startsWith(mesActual));

  const finanzasEgresos = egrRaw
    .map((p) => {
      const pr = p.properties || {};
      const f = dateStart(pr.Fecha, "");
      const mUsd = pr["Monto en USD"]?.number ?? pr["Monto  USD"]?.number ?? null;
      return {
        id: p.id,
        nombre: titleText(pr["Nombre del gasto"], "Sin nombre"),
        monto: pr.Monto?.number || 0,
        monto_usd: mUsd,
        fecha: f.slice(0, 10),
        forma_pago: multiSelectNames(pr["Forma de pago"]),
        tarjeta: selectName(pr["Tarjeta usada"]),
        cuotas: pr["Cantidad de cuotas"]?.number ?? null,
        cuota_mensual: formulaVal(pr["A pagar por mes(CUOTAS SIN INTERES)"]),
        categoria: multiSelectNames(pr["Categoría"]),
        detalle: richText(pr.Detalle) || null,
      };
    })
    .filter((x) => x.fecha.startsWith(mesActual));

  const finanzasCuotas = cuotasRaw
    .map((p) => {
      const pr = p.properties || {};
      const fc = dateStart(pr["Fecha de Corte TC"]);
      const monto = pr["Monto  por mes en ARS"]?.number;
      if (!fc || monto === undefined || monto === null) return null;
      return {
        id: p.id,
        nombre: titleText(pr["Nombre de cuota"], "Cuota"),
        fecha_corte: fc,
        monto: Number(monto),
      };
    })
    .filter(Boolean);

  const finanzasOpciones = {
    tipos_ingreso: opcionesDeSchema(schIng, "Tipo de Ingreso", "select", ["Sueldo", "Extra", "Freelance"]),
    formas_pago: opcionesDeSchema(schEgr, "Forma de pago", "multi_select", ["Transferencia", "Débito", "Efectivo", "TARJETA", "TARJETA (1 CUOTA)"]),
    tarjetas: opcionesDeSchema(schEgr, "Tarjeta usada", "select", ["Visa", "Mastercard"]),
    categorias: opcionesDeSchema(schEgr, "Categoría", "multi_select", ["Supermercado", "Servicios", "Salud", "Ocio", "Transporte"]),
  };

  return { finanzasMesActual: mesActual, finanzasIngresos, finanzasEgresos, finanzasCuotas, finanzasOpciones };
}

async function syncSalud(env, fetchFn) {
  const [sesRaw, schSes, cicRaw, schCic, pendRaw, schPend, menteRaw, engRaw] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_SESIONES, { sorts: [{ property: "Fecha", direction: "descending" }] }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_SESIONES, fetchFn),
    queryAllPages(env, env.NOTION_DB_CICLO, { sorts: [{ property: "Inicio (real)", direction: "descending" }] }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_CICLO, fetchFn),
    queryAllPages(env, env.NOTION_DB_SALUD_PENDIENTES, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_SALUD_PENDIENTES, fetchFn),
    queryAllPages(env, env.NOTION_DB_GESTION_EMOCIONAL, { sorts: [{ property: "Fecha", direction: "descending" }], pageSize: 20, paginar: false }, fetchFn),
    queryAllPages(env, env.NOTION_DB_SALUD_ENERGIA, { pageSize: 50, paginar: false }, fetchFn),
  ]);

  const saludSesiones = sesRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Sesión"),
      fecha: dateStart(pr.Fecha),
      duracion: pr["Duración (en min)"]?.number ?? null,
      estado: selectName(pr["Estado de la sesión"]),
    };
  });

  const saludCiclo = cicRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Fase"),
      inicio: dateStart(pr["Inicio (real)"]) || dateStart(pr["Duración de la fase"]),
      fin: dateStart(pr["Finalización (real)"]) || dateEnd(pr["Duración de la fase"]),
      sintomas: multiSelectNames(pr["Síntomas"]),
    };
  });

  const saludPendientes = pendRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      nombre: titleText(pr["Nombre de tarea"], "Pendiente"),
      estado: statusName(pr.Estado, "Pendiente"),
      tipo: selectName(pr["Tipo de tarea"]),
      fecha_limite: dateStart(pr["Fecha límite"]),
    };
  });

  const saludMenteRegistros = menteRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Registro"),
      fecha: dateStart(pr.Fecha),
      barometro: selectName(pr["Barómetro"]),
      calma: pr["Nivel de calma"]?.number ?? null,
      energia: pr["Nivel de energía"]?.number ?? null,
      reflexion: richText(pr["Reflexión / Nota"]),
      stop: Boolean(pr["Protocolo S.T.O.P."]?.checkbox),
    };
  });

  const saludEnergiaRegistros = engRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Registro"),
      tipo: selectName(pr.Tipo, "⚡ Factor de Recarga"),
      fase: selectName(pr.Fase, "Todas"),
      porcentaje: pr.Porcentaje?.number ?? null,
      detalle: richText(pr.Detalle),
    };
  });

  const saludOpciones = {
    estados_sesion: opcionesDeSchema(schSes, "Estado de la sesión", "select", ["Hecha", "Sin empezar"]),
    sintomas: opcionesDeSchema(schCic, "Síntomas", "multi_select", []),
    tipos_pendiente: opcionesDeSchema(schPend, "Tipo de tarea", "select", ["Turno médico", "Estudio", "Control"]),
    estados_pendiente: opcionesDeSchema(schPend, "Estado", "status", ["Pendiente", "Hecho"]),
  };

  return { saludSesiones, saludCiclo, saludPendientes, saludMenteRegistros, saludEnergiaRegistros, saludOpciones };
}

async function syncOcio(env, fetchFn) {
  const [libRaw, schLib, serRaw, schSer, pelRaw, schPel] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_LIBROS, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_LIBROS, fetchFn),
    queryAllPages(env, env.NOTION_DB_SERIES, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_SERIES, fetchFn),
    queryAllPages(env, env.NOTION_DB_PELICULAS, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_PELICULAS, fetchFn),
  ]);

  const ocioLibrosNotion = libRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      titulo: titleText(pr.Title, "Sin título"),
      autor: richText(pr.Autor),
      categoria: selectName(pr["Categoría"]),
      estado: statusName(pr.Estado, "Quiero leer"),
      valoracion: selectName(pr["Valoración"]),
      paginas_leidas: pr["Páginas leídas"]?.number ?? null,
      total_paginas: pr["Total de páginas"]?.number ?? null,
    };
  });

  const mapAv = (p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      titulo: titleText(pr["Título"], "Sin título"),
      generos: multiSelectNames(pr["Género"]),
      estado: selectName(pr.Estado, "Pendiente"),
      puntuacion_txt: selectName(pr["Puntuación"]),
      temporadas_totales: pr["Temporadas totales"]?.number ?? null,
      capitulos_por_temporada: pr["Capítulos por temporada"]?.number ?? null,
      temporada_actual: pr["Temporada actual"]?.number ?? null,
      capitulos_vistos: pr["Capítulos vistos"]?.number ?? null,
    };
  };

  return {
    ocioLibrosNotion,
    ocioSeriesNotion: serRaw.map(mapAv),
    ocioPeliculasNotion: pelRaw.map(mapAv),
    ocioOpciones: {
      libro_categorias: opcionesDeSchema(schLib, "Categoría", "select", []),
      libro_estados: opcionesDeSchema(schLib, "Estado", "status", ["Quiero leer", "Leyendo", "Leído"]),
      serie_generos: opcionesDeSchema(schSer, "Género", "multi_select", []),
      serie_estados: opcionesDeSchema(schSer, "Estado", "select", ["Pendiente", "Viendo", "Vista"]),
      pelicula_generos: opcionesDeSchema(schPel, "Género", "multi_select", []),
      pelicula_estados: opcionesDeSchema(schPel, "Estado", "select", ["Pendiente", "Vista"]),
    },
  };
}

async function syncGestionEmocional(env, fetchFn) {
  const [regRaw, schReg, emoRaw] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_GESTION_EMOCIONAL, { sorts: [{ property: "Fecha", direction: "descending" }], pageSize: 50, paginar: false }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_GESTION_EMOCIONAL, fetchFn),
    queryAllPages(env, env.NOTION_DB_EMOCIONES, { pageSize: 50, paginar: false }, fetchFn),
  ]);
  const emoMap = {};
  const emocionesCatalogo = emoRaw
    .map((e) => {
      const nom = titleText(e.properties?.Emocion);
      if (nom) emoMap[e.id] = nom;
      return nom ? { id: e.id, nombre: nom } : null;
    })
    .filter(Boolean);

  const gestionEmocionalRegistros = regRaw.map((p) => {
    const pr = p.properties || {};
    const emoId = pr["Emoción (BD)"]?.relation?.[0]?.id || null;
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Registro"),
      fecha: dateStart(pr.Fecha),
      barometro: selectName(pr["Barómetro"]),
      emocion_id: emoId,
      emocion_nombre: emoId ? emoMap[emoId] || null : null,
      calma: pr["Nivel de calma"]?.number ?? null,
      energia: pr["Nivel de energía"]?.number ?? null,
      disparador: richText(pr["Disparador / Contexto"]),
      reflexion: richText(pr["Reflexión / Nota"]),
      stop: Boolean(pr["Protocolo S.T.O.P."]?.checkbox),
    };
  });

  return {
    gestionEmocionalRegistros,
    emocionesCatalogo,
    gestionEmocionalOpciones: {
      barometro: opcionesDeSchema(schReg, "Barómetro", "select", [
        "😌 En calma", "🎯 Enfocada", "✨ Inspirada", "😰 Ansiosa",
        "😴 Agotada", "😢 Triste", "😠 Frustrada",
      ]),
    },
  };
}

async function syncRelaciones(env, fetchFn) {
  const [afRaw, schAf, frRaw] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_RELACIONES, { pageSize: 50, paginar: false }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_RELACIONES, fetchFn),
    queryAllPages(env, env.NOTION_DB_FRASES, { pageSize: 50, paginar: false }, fetchFn),
  ]);
  return {
    relacionesAfirmaciones: afRaw.map((p) => {
      const pr = p.properties || {};
      return {
        id: p.id,
        nombre: titleText(pr.Nombre, "Afirmación"),
        categoria: selectName(pr["Categoría"]),
        contexto: selectName(pr.Contexto),
        integrada: Boolean(pr.Integrada?.checkbox),
        nota: richText(pr.Nota),
      };
    }),
    relacionesFrases: frRaw.map((p) => {
      const pr = p.properties || {};
      return {
        id: p.id,
        frase: titleText(pr.Frase),
        autor: richText(pr.Autor),
      };
    }),
    relacionesOpciones: {
      categorias: opcionesDeSchema(schAf, "Categoría", "select", ["🛡️ Autorrespeto", "💛 Culpa y merecimiento", "🌿 Espacio personal", "🤝 Vulnerabilidad segura"]),
      contextos: opcionesDeSchema(schAf, "Contexto", "select", ["💼 Laboral", "❤️ Pareja & Vínculos", "🏡 Familia & Social", "⚡ Presión / Urgencia", "🪞 Conmigo misma"]),
    },
  };
}

async function syncDesarrolloPersonal(env, fetchFn) {
  const [dpRaw, schDp, libRaw, habRaw] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_DESARROLLO_PERSONAL, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_DESARROLLO_PERSONAL, fetchFn),
    queryAllPages(env, env.NOTION_DB_LIBROS, {}, fetchFn),
    queryAllPages(env, env.NOTION_DB_HABITOS, {}, fetchFn),
  ]);
  return {
    desarrolloPersonalRegistros: dpRaw.map((p) => {
      const pr = p.properties || {};
      const hRel = pr["Hábito vinculado"]?.relation?.[0]?.id || null;
      return {
        id: p.id,
        nombre: titleText(pr.Nombre, "Registro"),
        pilar: selectName(pr.Pilar),
        tipo: selectName(pr.Tipo),
        estado: selectName(pr.Estado),
        fecha: dateStart(pr.Fecha),
        frecuencia_tecnica: richText(pr["Frecuencia / Técnica"]),
        puntaje: pr["Puntaje / Alineación"]?.number ?? null,
        recurso_asociado: richText(pr["Recurso asociado"]),
        enlace: pr.Enlace?.url || null,
        nota: richText(pr["Nota / Descripción"]),
        habito_vinculado_id: hRel,
      };
    }),
    desarrolloLibrosCatalogo: libRaw.map((p) => ({
      id: p.id,
      titulo: titleText(p.properties?.Title),
      autor: richText(p.properties?.Autor),
    })).filter((x) => x.titulo),
    desarrolloHabitosCatalogo: habRaw.map((p) => ({
      id: p.id,
      nombre: titleText(p.properties?.Nombre),
    })).filter((x) => x.nombre),
    desarrolloPersonalOpciones: {
      pilares: opcionesDeSchema(schDp, "Pilar", "select", []),
      tipos: opcionesDeSchema(schDp, "Tipo", "select", []),
      estados: opcionesDeSchema(schDp, "Estado", "select", []),
    },
  };
}

async function syncHabitosDisciplina(env, fetchFn) {
  const [habRaw, schHab, formRaw, schForm] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_HABITOS, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_HABITOS, fetchFn),
    queryAllPages(env, env.NOTION_DB_FORMACIONES, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_FORMACIONES, fetchFn),
  ]);
  return {
    habitosRegistros: habRaw.map((p) => {
      const pr = p.properties || {};
      return {
        id: p.id,
        nombre: titleText(pr.Nombre, "Hábito"),
        modulo: selectName(pr["Módulo"]),
        estado: selectName(pr.Estado),
        categoria: selectName(pr["Categoría"]),
        etiquetas: multiSelectNames(pr.Etiquetas),
        frecuencia_meta: richText(pr["Frecuencia / Meta"]),
        racha_progreso: pr["Racha / Progreso"]?.number ?? 0,
        ultima_fecha: dateStart(pr["Última fecha"]),
        nota: richText(pr["Nota / Micro-hábito"]),
        historial_fechas: richText(pr["Historial fechas"]),
      };
    }),
    formacionesRegistros: formRaw.map((p) => {
      const pr = p.properties || {};
      return {
        id: p.id,
        tema: titleText(pr.Tema, "Formación"),
        estado: statusName(pr.Estado, "Sin empezar"),
        plataforma: selectName(pr.Plataforma),
        tematica: multiSelectNames(pr.Tematica),
        inicio: dateStart(pr["Duración"]),
        fin: dateEnd(pr["Duración"]),
        seccion_onenote: richText(pr["Sección OneNote"]),
      };
    }),
    habitosOpciones: {
      modulos: opcionesDeSchema(schHab, "Módulo", "select", ["🔥 Hábito", "🎯 Meta"]),
      estados: opcionesDeSchema(schHab, "Estado", "select", ["Activo", "En pausa", "Completado"]),
      categorias: opcionesDeSchema(schHab, "Categoría", "select", []),
      plataformas: opcionesDeSchema(schForm, "Plataforma", "select", []),
      tematicas: opcionesDeSchema(schForm, "Tematica", "multi_select", []),
      estados_formacion: opcionesDeSchema(schForm, "Estado", "status", ["Sin empezar", "En curso", "Finalizado"]),
    },
  };
}

function extraerGrupoCompleteDeSchema(schema, propName = "Estado") {
  const st = schema?.[propName]?.status;
  const ids = new Set();
  const names = new Set();
  if (!st) return { ids, names };
  const groups = Array.isArray(st.groups) ? st.groups : [];
  const options = Array.isArray(st.options) ? st.options : [];
  groups.forEach((g) => {
    const gName = String(g?.name || "").toLowerCase();
    if (gName === "complete" || gName.includes("complet")) {
      (g.option_ids || []).forEach((id) => ids.add(id));
    }
  });
  options.forEach((opt) => {
    if (ids.has(opt.id) && opt.name) {
      names.add(String(opt.name).toLowerCase().trim());
    }
  });
  return { ids, names };
}

function esPropiedadEnGrupoComplete(propEstado, completeInfo) {
  const stObj = propEstado?.status;
  if (stObj) {
    if (stObj.id && completeInfo?.ids?.has(stObj.id)) return true;
    const nm = String(stObj.name || "").toLowerCase().trim();
    if (nm && completeInfo?.names?.has(nm)) return true;
  }
  const texto = String(stObj?.name || propEstado?.select?.name || "").toLowerCase().trim();
  return _esEstadoFinalizado(texto);
}

/**
 * Eventos de la BD "Eventos y Recordatorios únicos" entre dos días
 * (AAAA-MM-DD, ambos inclusive), sin los que están en el grupo "complete".
 * La usa la Agenda (Ayer/Hoy/Mañana) y la vista de calendario unificada.
 */
export async function consultarEventosNotionRango(env, desde, hasta, fetchFn = fetch) {
  const [evRaw, sch] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_EVENTOS, {
      filter: {
        and: [
          { property: "Fecha", date: { on_or_after: desde } },
          { property: "Fecha", date: { on_or_before: hasta } },
        ],
      },
    }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_EVENTOS, fetchFn),
  ]);
  const comp = extraerGrupoCompleteDeSchema(sch, "Estado");
  const mapEv = (p) => {
    const pr = p.properties || {};
    const esComp = esPropiedadEnGrupoComplete(pr.Estado, comp);
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Evento"),
      estado: statusName(pr.Estado, "Sin empezar"),
      grupo_estado: esComp ? "complete" : "active",
      fecha_inicio: dateStart(pr.Fecha, ""),
      fecha_fin: dateEnd(pr.Fecha, ""),
      tipo_tarea: selectName(pr["Tipo de tarea"]),
      prioridad: selectName(pr.Prioridad),
      descripcion: richText(pr["Descripción"]),
    };
  };
  return evRaw.map(mapEv).filter((e) => e.grupo_estado !== "complete");
}

async function syncAgendaPersonal(env, fetchFn) {
  const hoy = hoyArgentinaIso();
  const ayer = offsetDiaIso(hoy, -1);
  const manana = offsetDiaIso(hoy, 1);
  const all = await consultarEventosNotionRango(env, ayer, manana, fetchFn);
  return {
    agendaEventosAyer: all.filter((e) => (e.fecha_inicio || "").slice(0, 10) === ayer),
    agendaEventosHoy: all.filter((e) => (e.fecha_inicio || "").slice(0, 10) === hoy),
    agendaEventosManana: all.filter((e) => (e.fecha_inicio || "").slice(0, 10) === manana),
  };
}

async function syncRecordatoriosVarios(env, fetchFn) {
  const hoy = hoyArgentinaIso();
  const ayer = offsetDiaIso(hoy, -1);
  const manana = offsetDiaIso(hoy, 1);
  const [raw, sch] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_RECORDATORIOS_VARIOS, {}, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_RECORDATORIOS_VARIOS, fetchFn),
  ]);
  const comp = extraerGrupoCompleteDeSchema(sch, "Estado");
  const items = raw.map((p) => {
    const pr = p.properties || {};
    const titleKey = Object.keys(pr).find((k) => pr[k]?.type === "title") || "Nombre";
    const esComp = esPropiedadEnGrupoComplete(pr.Estado, comp);
    return {
      id: p.id,
      nombre: titleText(pr[titleKey], "Recordatorio"),
      estado: statusName(pr.Estado) || selectName(pr.Estado, "Sin empezar"),
      grupo_estado: esComp ? "complete" : "active",
      fecha: dateStart(pr.Fecha),
      consistencia: formulaVal(pr.Consistencia),
    };
  });
  const activos = items.filter((v) => v.grupo_estado !== "complete");
  return {
    recordatoriosVarios: items,
    recordatoriosVariosAyer: activos.filter((v) => (v.fecha || "").slice(0, 10) === ayer),
    recordatoriosVariosHoy: activos.filter((v) => (v.fecha || "").slice(0, 10) === hoy),
    recordatoriosVariosManana: activos.filter((v) => (v.fecha || "").slice(0, 10) === manana),
    recordatoriosVariosSinFecha: activos.filter((v) => !v.fecha),
    opcionesEstadoVarios: opcionesDeSchema(sch, "Estado", "status", ["Sin empezar", "En progreso", "Hecha", "⏭️ No necesaria"]),
  };
}

async function syncRecordatoriosDiarios(env, fetchFn) {
  const hoy = hoyArgentinaIso();
  const ayer = offsetDiaIso(hoy, -1);
  const manana = offsetDiaIso(hoy, 1);
  const [raw, sch] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_RECORDATORIOS_DIARIOS, {
      filter: {
        and: [
          { property: "Fecha", date: { on_or_after: ayer } },
          { property: "Fecha", date: { on_or_before: manana } },
        ],
      },
    }, fetchFn),
    getDatabaseSchema(env, env.NOTION_DB_RECORDATORIOS_DIARIOS, fetchFn),
  ]);
  const estProp = sch?.Estado || {};
  const tipoEstado = estProp.type === "select" ? "select" : "status";
  const comp = extraerGrupoCompleteDeSchema(sch, "Estado");
  const recordatoriosDiariosEstados = opcionesDeSchema(sch, "Estado", tipoEstado, ["Sin empezar", "En ejecución", "Hecha", "⏭️ No necesaria"]);

  const mapTask = (p) => {
    const pr = p.properties || {};
    const titleKey = Object.keys(pr).find((k) => pr[k]?.type === "title") || "Name";
    const esComp = esPropiedadEnGrupoComplete(pr.Estado, comp);
    return {
      id: p.id,
      nombre: titleText(pr[titleKey], "Tarea"),
      estado: statusName(pr.Estado) || selectName(pr.Estado, "Sin empezar"),
      tipo_estado: pr.Estado?.type || tipoEstado,
      grupo_estado: esComp ? "complete" : "active",
      fecha: (dateStart(pr.Fecha, "") || "").slice(0, 10),
      consistencia: formulaVal(pr.Consistencia),
    };
  };
  const all = raw.map(mapTask);
  const countByState = (arr) => arr.reduce((acc, t) => { acc[t.estado] = (acc[t.estado] || 0) + 1; return acc; }, {});
  const tareasDiariasAyer = all.filter((t) => t.fecha === ayer);
  const tareasDiariasHoy = all.filter((t) => t.fecha === hoy);
  const tareasDiariasManana = all.filter((t) => t.fecha === manana);
  return {
    tareasDiariasAyer,
    tareasDiariasHoy,
    tareasDiariasManana,
    conteoAyer: countByState(tareasDiariasAyer),
    conteoHoy: countByState(tareasDiariasHoy),
    conteoManana: countByState(tareasDiariasManana),
    recordatoriosDiariosEstados,
  };
}

async function syncInicio(env, fetchFn) {
  const [cicRaw, focosRaw] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_CICLO, { sorts: [{ property: "Inicio (real)", direction: "descending" }] }, fetchFn),
    queryAllPages(env, env.NOTION_DB_FOCO_DIARIO, { sorts: [{ property: "Fecha", direction: "descending" }], pageSize: 30, paginar: false }, fetchFn),
  ]);
  const inicioCiclo = cicRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      nombre: titleText(pr.Nombre, "Fase"),
      inicio: dateStart(pr["Inicio (real)"]) || dateStart(pr["Duración de la fase"]),
      fin: dateStart(pr["Finalización (real)"]) || dateEnd(pr["Duración de la fase"]),
      sintomas: multiSelectNames(pr["Síntomas"]),
    };
  });
  const inicioFocoHistorial = focosRaw.map((p) => {
    const pr = p.properties || {};
    return {
      id: p.id,
      fecha: dateStart(pr.Fecha),
      intencion: titleText(pr["Intención"]),
      fase_ciclo: selectName(pr["Fase ciclo"]),
      dia_ciclo: pr["Día ciclo"]?.number ?? null,
      disponibilidad: selectName(pr.Disponibilidad),
      modo_focus: Boolean(pr["Modo Focus"]?.checkbox),
      microtareas_2min: pr["⚡ Microtareas 2 min"]?.number ?? 0,
      prioridades: [1, 2, 3].map((i) => ({
        texto: richText(pr[`Prioridad ${i}`]),
        tag: selectName(pr[`Etiqueta ${i}`]),
        hecha: Boolean(pr[`Hecha ${i}`]?.checkbox),
      })),
    };
  });
  return { inicioCiclo, inicioFocoHistorial };
}

function _esEstadoFinalizado(estado) {
  const est = String(estado || "").toLowerCase().trim();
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
}

function _esItemCompletado(it) {
  if (!it) return false;
  if (it.grupo_estado === "complete" || it.tipo_estado === "complete") return true;
  return _esEstadoFinalizado(it.estado);
}

async function syncPlanificador(env, fetchFn) {
  const hoy = hoyArgentinaIso();
  const ayer = offsetDiaIso(hoy, -1);
  const [tbRaw, inicioData, diariosData, variosData, agendaData, habData, ocioData, relData, proyData] = await Promise.all([
    queryAllPages(env, env.NOTION_DB_TIME_BLOCKS, {
      // 13 días: el asistente completa hasta 4 atrás y el resumen muestra la semana anterior entera.
      filter: { property: "Fecha", date: { on_or_after: offsetDiaIso(hoy, -13) } },
      sorts: [{ property: "Fecha", direction: "descending" }],
      pageSize: 100,
      paginar: true,
    }, fetchFn),
    syncInicio(env, fetchFn),
    syncRecordatoriosDiarios(env, fetchFn),
    syncRecordatoriosVarios(env, fetchFn),
    syncAgendaPersonal(env, fetchFn),
    syncHabitosDisciplina(env, fetchFn).catch(() => ({ habitosRegistros: [] })),
    syncOcio(env, fetchFn).catch(() => ({ ocioLibrosNotion: [], ocioSeriesNotion: [], ocioPeliculasNotion: [] })),
    syncRelaciones(env, fetchFn).catch(() => ({ relacionesAfirmaciones: [] })),
    syncTareasParaPlanificador(env, fetchFn).catch(() => ({ tareas: [], bandeja: [] })),
  ]);

  const itemPorId = new Map();
  [
    ...(diariosData.tareasDiariasHoy || []),
    ...(variosData.recordatoriosVarios || []),
    ...(agendaData.agendaEventosHoy || []),
    ...(agendaData.agendaEventosManana || []),
    ...(proyData.tareas || []),
  ].forEach((it) => {
    if (it?.id) itemPorId.set(it.id, it);
  });

  const TB_REL_PROPS = {
    Diario: "📌 Recordatorio diario",
    Varios: "📝 Recordatorio varios",
    Agenda: "📅 Evento / Recordatorio único",
    Meta: "🎯 Meta (Foco diario)",
  };

  const inicioTimeBlocks = tbRaw.map((p) => {
    const pr = p.properties || {};
    const origen = selectName(pr.Origen);
    const relProp = TB_REL_PROPS[origen];
    const relId = relProp ? (pr[relProp]?.relation?.[0]?.id || "") : "";
    const origenId = richText(pr["Origen ID"]) || relId;
    let completado = Boolean(pr.Completado?.checkbox);
    const lookupId = relId || origenId;
    if (lookupId && itemPorId.has(lookupId)) {
      completado = _esItemCompletado(itemPorId.get(lookupId));
    }
    return {
      id: p.id,
      titulo: titleText(pr["Título"], "Bloque"),
      fecha: dateStart(pr.Fecha),
      inicio_min: pr["Inicio min"]?.number ?? 0,
      fin_min: pr["Fin min"]?.number ?? 60,
      completado,
      origen,
      origen_id: origenId,
      categoria: selectName(pr["Categoría"]),
      nota: richText(pr.Nota),
      estado_anterior: richText(pr["Estado anterior"]),
    };
  });

  const todosVarios = (variosData.recordatoriosVarios || []).filter((v) => !_esItemCompletado(v));
  const mapAgendaTray = (ev) => ({
    ...ev,
    inicio: ev.fecha_inicio || "",
    fin: ev.fecha_fin || "",
  });

  const inicioTrayData = {
    diariosHoy: (diariosData.tareasDiariasHoy || []).filter((t) => !_esItemCompletado(t)),
    variosHoy: todosVarios.filter((v) => (v.fecha || "").slice(0, 10) === hoy),
    variosSinFecha: todosVarios.filter((v) => !v.fecha),
    agendaHoy: (agendaData.agendaEventosHoy || []).filter((e) => !_esItemCompletado(e)).map(mapAgendaTray),
    agendaManana: (agendaData.agendaEventosManana || []).filter((e) => !_esItemCompletado(e)).map(mapAgendaTray),
    habitos: (habData.habitosRegistros || []).filter((h) => !(h.estado || "").toLowerCase().includes("pausa")),
    ocio: [
      ...(ocioData.ocioLibrosNotion || []).filter((l) => (l.estado || "").toLowerCase() === "leyendo").map((l) => ({ ...l, tipo: "Libro" })),
      ...(ocioData.ocioSeriesNotion || []).filter((s) => (s.estado || "").toLowerCase() === "viendo").map((s) => ({ ...s, tipo: "Serie" })),
      ...(ocioData.ocioPeliculasNotion || []).filter((p) => (p.estado || "").toLowerCase() === "por ver").map((p) => ({ ...p, tipo: "Película" })),
    ],
    relaciones: (relData.relacionesAfirmaciones || []).slice(0, 10),
    proyectos: (proyData.bandeja || []).map((t) => ({
      id: t.id,
      nombre: t.nombre,
      estado: t.estado,
      prioridad: t.prioridad,
      proyecto_nombre: t.proyecto_nombre,
      padre_nombre: t.padre_nombre,
    })),
  };

  return {
    inicioTimeBlocks,
    inicioFocoHistorial: inicioData.inicioFocoHistorial,
    inicioTrayData,
  };
}

const DEFAULT_DB_ACCESOS_DIRECTOS = "436a38bb7a6e810580ddd1b23717ded6";

async function syncAccesosDirectos(env, fetchFn) {
  const dbId = env.NOTION_DB_ACCESOS_DIRECTOS || DEFAULT_DB_ACCESOS_DIRECTOS;
  const rows = await queryAllPages(
    env,
    dbId,
    { sorts: [{ timestamp: "created_time", direction: "descending" }], pageSize: 100, paginar: false },
    fetchFn
  );
  const accesosDirectosData = rows
    .map((p) => {
      const pr = p.properties || {};
      return {
        id: p.id,
        titulo: titleText(pr["Título"], "Acceso directo"),
        descripcion: richText(pr["Descripción"]),
        url: pr["URL"]?.url || "",
      };
    })
    .filter((item) => item.titulo && item.url);
  return { accesosDirectosData };
}

export async function sincronizarModulo(env, modulo, fetchFn = fetch) {
  const syncedAt = new Date().toISOString();
  let data = {};
  switch (modulo) {
    case "proyectos":
      data = await syncProyectos(env, fetchFn);
      break;
    case "accesos-directos":
      data = await syncAccesosDirectos(env, fetchFn);
      break;
    case "finanzas":
      data = await syncFinanzas(env, fetchFn);
      break;
    case "salud":
      data = await syncSalud(env, fetchFn);
      break;
    case "ocio":
      data = await syncOcio(env, fetchFn);
      break;
    case "gestion-emocional":
      data = await syncGestionEmocional(env, fetchFn);
      break;
    case "relaciones-y-limites":
      data = await syncRelaciones(env, fetchFn);
      break;
    case "desarrollo-personal":
      data = await syncDesarrolloPersonal(env, fetchFn);
      break;
    case "habitos-y-disciplina":
      data = await syncHabitosDisciplina(env, fetchFn);
      break;
    case "agenda-personal":
      data = await syncAgendaPersonal(env, fetchFn);
      break;
    case "recordatorios-varios":
      data = await syncRecordatoriosVarios(env, fetchFn);
      break;
    case "recordatorios-diarios":
    case "index":
      data = await syncRecordatoriosDiarios(env, fetchFn);
      break;
    case "inicio":
      data = await syncInicio(env, fetchFn);
      break;
    case "planificador":
      data = await syncPlanificador(env, fetchFn);
      break;
    default:
      throw new Error(`Módulo desconocido para sincronizar: '${modulo}'.`);
  }
  return { ok: true, modulo, syncedAt, data };
}
