# Mapa de Pantallas de Google Stitch — AsistenteSabry

Índice de trazabilidad entre el proyecto **Asistente de Sabry** en [Google Stitch](https://stitch.google.com/projects/702878091760301103?node-id=dd3b3b628f034578879ee6669bd4f132) / [Historial en Stitch](https://stitch.google.com/projects/2302429663914421667?node-id=node_8304154104289196336) y su implementación en código, agrupado por **Flujo / Módulo** y **Versión**.

> **Historial de Modificaciones y Regla de Trazabilidad:** Ver [HISTORIAL_MODIFICACIONES_STITCH.md](./HISTORIAL_MODIFICACIONES_STITCH.md).

---

## 1. Inicio (`inicio.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Inicio - AsistenteSabry v4.46` | `v4.75` | `inicio.html` |
| `Modal Edición de Foco Diario - Inicio` | `v4.86` | `inicio.html` (`#widget-foco-inicio`, `#modal-foco-diario`) |
| `Definir Foco & Intención Diaria (v4.87 - ABM & Notion)` | `v4.87` | `inicio.html` + `extract_and_audit.py` (`guardar_foco_diario`) |
| `Historial de Focos por Fase del Ciclo (v4.87)` | `v4.87` (+ Mobile Calendario Somático en Stitch `2026-12-24`) | `inicio.html` (`#modal-historial-foco`, `inicioFocoHistorial`; en Stitch `v4.87` las 3 vistas Desktop pasan a ancho completo y se suma `Historial de Focos en Calendario Somático - AsistenteSabry (Mobile)`) |
| `Time Blocking Diario en Inicio (v4.96)` & `Time Blocking - Bloque Manual y Aviso Solapamiento (v4.96)` | `v4.96` / `v4.100` | Se trasladaron a [`planificador.html`](../planificador.html) (`#widget-time-blocking`, modales manual/solapamiento/sincronización, navegación Hoy/Mañana, bandeja rápida 2 MINUTOS y pestañas móviles) + [`src/utils/time_blocking_logic.js`](../src/utils/time_blocking_logic.js) + [`src/utils/time_blocking_page.js`](../src/utils/time_blocking_page.js). Inicio ya no renderiza este módulo. |

---

## 1.1. Planificador (`planificador.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| [`Time Blocking Diario en Inicio (v4.96)`](https://stitch.google.com/projects/702878091760301103?node-id=dd3b3b628f034578879ee6669bd4f132) / `[02 · Planificador · v5.09] Time Blocking` (rediseño AM/PM en Stitch `2026-12-23`) | `v4.96` / `v4.100` (Stitch `v5.09` pendiente en código) | [`planificador.html`](../planificador.html) (`#widget-time-blocking`, grilla desktop, bandeja filtrable, bandeja rápida 2 MINUTOS con drag-and-drop/sincronización en lote, y vistas móviles Pendientes / 2 minutos / Grilla horaria) + [`src/utils/time_blocking_logic.js`](../src/utils/time_blocking_logic.js) + [`src/utils/time_blocking_page.js`](../src/utils/time_blocking_page.js) |
| [`[02 · Planificador · v5.11] Vista 360 — Reloj Circular 24 hs`](https://stitch.google.com/projects/2302429663914421667?node-id=node_5199091285012774968) (Desktop) y [`Mobile`](https://stitch.google.com/projects/2302429663914421667?node-id=node_16839777109649203240) | `v4.107` (Stitch `v5.11` + `v5.09`) | [`planificador.html`](../planificador.html) (`Reloj 24 hs` + `Grilla AM / PM`, selector `Ayer / Hoy / Mañana`, accesos rápidos `Hs que dormí` / `Salida no agendada`, bandeja categorizada, cruce de medianoche y propiedad `Categoría` en Notion) |
| [`Inicio · Accesos Directos (v4.87)`](https://stitch.google.com/projects/702878091760301103?node-id=node_13216534180944388546) (desktop) y [`Mobile`](https://stitch.google.com/projects/702878091760301103?node-id=node_9690940483393957767) | `v4.103` | [`inicio.html`](../inicio.html) (`#widget-accesos-inicio` → tarjeta `#acceso-clavefuerte` con enlace a `https://contras.ai.studio/`, junto a los accesos de Finanzas y Salud) |
| [`Mi día` (artifact «Asistente de Sabry», página 02 Agenda y Planificador)](https://claude.ai/artifact/At5WTLmanLYdSPHA3bWb5B) — diseñado sin Stitch | `v4.117` | [`planificador.html`](../planificador.html) (`#tb-midia-panel`, `#tb-acciones`) y `src/utils/time_blocking_page.js` |
| [`Time Blocking - Bloque Manual y Aviso Solapamiento (v4.96)`](https://stitch.google.com/projects/702878091760301103?node-id=71251b547e864fc7be357eb322053d23) | `v4.96` / `v4.100` | [`planificador.html`](../planificador.html) (`#modal-tb-manual`, `#modal-tb-solapamiento`, `#modal-tb-confirm-sync` y mini-timer) |

## 2. Agenda Personal (`agenda-personal.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Agenda personal - AsistenteSabry v4.46` | `v4.14` | `agenda-personal.html` |
| `Agenda personal (v4.80) - AsistenteSabry` | `v4.77` | `agenda-personal.html` |
| `Modal Crear y Editar Evento - Agenda Personal` | `v4.36` / `v4.38` (+ Cancelar/Reprogramar y Mobile `v5.07` en Stitch `2026-12-24`) | `agenda-personal.html` (`#modal-crear-tarea`; en Stitch `v5.07` suma `Modal Cancelar o Reprogramar Evento` Desktop/Bottom Sheet Mobile y `Detalle de Evento Seleccionado (Mobile)`) |
| `Detalle de Evento Seleccionado - Agenda personal (v4.80)` | `v4.86` | `agenda-personal.html` (`#modal-detalle-evento`) + `src/utils/dom_render.js` |

---

## 3. Recordatorios (`recordatorios-diarios.html` / `recordatorios-varios.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Recordatorios diarios - AsistenteSabry v4.46` / `[03 · Recordatorios Diarios · v4.98] Recordatorios diarios` (Desktop sin tabla analítica en Stitch `2026-12-23`) | `v3.3` / `v4.45` / `v4.105` | `recordatorios-diarios.html` |
| `Modal Edición de Tarea - Recordatorios diarios` | `v4.65` / `v4.85` | `recordatorios-diarios.html` (`#modal-editar-diario`) |
| `Recordatorios varios - AsistenteSabry v4.46` | `v4.7` / `v4.77` (+ modales y ancho completo `v4.99` en Stitch `2026-12-24`) | `recordatorios-varios.html` (en Stitch `v4.99` suma `Modal Crear y Editar Recordatorio` y `Modal Guardrail Eliminar Recordatorio` Desktop/Mobile) |
| `Estados de Vacío Compasivos - Agenda & Recordatorios` | `v4.62` / `v4.86` | `src/utils/dom_render.js` |

---

## 4. Finanzas (`finanzas.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Finanzas - AsistenteSabry v4.46` | `v4.41` / `v4.78` (+ guardrail `v5.00` en Stitch `2026-12-24`) | `finanzas.html` (en Stitch `v5.00` suma `Modal Guardrail Eliminar Movimiento` Desktop/Mobile y reubica `Egresos y Compromisos`) |
| `Modal Registrar Ingreso y Gasto - Finanzas` | `v4.41` | `finanzas.html` |
| `Modal Finanzas Cuotas TC - AsistenteSabry v4.46` | `v4.42` / `v4.56` | `finanzas.html` |
| `Flujo Crítico: Modales Encadenados (Finanzas Cuotas TC → Creación en Vuelo)` | `v4.81` | `finanzas.html` (`#modal-fin-opcion-vuelo`) |

---

## 5. Salud (`salud.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Salud - AsistenteSabry v4.46` / `[05 · Salud · v5.04] Salud` (filtro tareas médicas `Sin empezar` en Stitch `2026-12-23`) | `v4.44` / `v4.54` / `v4.105` | `salud.html` |
| `Historial de Síntomas y Ciclos Pasados - Salud` | `v4.61` / `v4.75` | `salud.html` |
| `Historial de Síntomas con Guardrails Destructivos - Salud` | `v4.61` / `v4.83` | `salud.html` (`#salud-undo-toast`) |
| `Modal Editar Fase del Ciclo & Agregar Síntoma - Salud` | `v4.44` / `v4.58` | `salud.html` |
| `Modal Salud Control Médico y Terapia - AsistenteSabry v4.46` | `v4.44` / `v4.57` | `salud.html` |
| `Flujo Crítico: Modales Encadenados (Salud: Síntoma → Medicamento en Vuelo)` | `v4.83` | `salud.html` (`#modal-salud-med-vuelo`) |
| `Modal Registrar en Energía Guiado (v4.92 - Salud)` & `Modal Registrar en Energía - Factor de Recarga (v4.92)` | `v4.92` | `salud.html` (`#modal-energia`) + `src/utils/salud_logic.js` |

---

## 6. Ocio (`ocio.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Ocio - AsistenteSabry v4.46 (Notion Hub)` / `[06 · Ocio · v5.02] Ocio` (*Hub de Ocio* arriba del catálogo en Stitch `2026-12-23`) | `v4.49`–`v4.51` / `v4.105` | `ocio.html` |
| `Modal Ocio ABM Multimedia (Notion Hub)` | `v4.50` / `v4.51` / `v4.106` (Stitch `v5.02`) | `ocio.html` (`#mediaModal` con progreso dinámico por tipo conectado a Notion: Libro `Páginas leídas`/`Total de páginas`, Serie `Temporadas totales`/`Capítulos por temporada`/`Temporada actual`/`Capítulos vistos`, Película sin progreso) |
| `Flujo Crítico: Modales Encadenados (Ocio: Libro → Crear Autor en Vuelo)` / [`[06 · Ocio · v5.02] Nuevo libro → Crear autora`](https://stitch.google.com/projects/2302429663914421667?node-id=node_6b39ae27114848619c58bf27a83a62c2) (rediseño 2 pasos en Stitch `2026-12-24`) | `v4.82` (Stitch `v5.02` 2 pasos pendiente en código) | `ocio.html` (`#modal-ocio-autor-vuelo`) |

---

## 7. Gestión Emocional (`gestion-emocional.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Gestión emocional - AsistenteSabry v4.46` | `v4.52` / `v4.68` / `v4.84` (+ modales `v5.05` en Stitch `2026-12-24`) | `gestion-emocional.html` (en Stitch `v5.05` suma `Modal Registro Emocional` y `Modal Guardrail Eliminar Registro` Desktop/Mobile) |
| `Gestión Emocional - Herramientas Conscientes & Protocolo S.T.O.P.` | `v4.75` / `v4.78` | `gestion-emocional.html` |
| `Modal Protocolo Guiado S.T.O.P. - AsistenteSabry v4.46` | `v4.52` / `v4.78` | `gestion-emocional.html` |

---

## 8. Relaciones y Límites (`relaciones-y-limites.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Relaciones y límites - AsistenteSabry v4.46` | `v4.53` | `relaciones-y-limites.html` |
| `Modal ABM Afirmaciones y Frases Asertivas - Relaciones y Límites` | `v4.53` / `v4.78` (+ guardrail y Mobile `v5.06` en Stitch `2026-12-24`) | `relaciones-y-limites.html` (en Stitch `v5.06` suma `Confirmar Eliminación` Desktop y Bottom Sheets Mobile) |

---

## 9. Desarrollo Personal (`desarrollo-personal.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Desarrollo personal - AsistenteSabry v4.46` / [`[09 · Desarrollo · v5.03] Desarrollo personal`](https://stitch.google.com/projects/2302429663914421667?node-id=node_f4183c802c434b0bbe2a35e052920c05) (`Registro de Conversaciones & Feedback` 12 cols en Stitch `2026-12-24`) | `v4.55` (Stitch `v5.03` ancho completo pendiente en código) | `desarrollo-personal.html` |
| `Desarrollo personal - CRUD de Recursos & Prácticas` | `v4.63` / `v4.80` | `desarrollo-personal.html` |
| `Modal Desarrollo Personal` & `Modal Crear y Editar Recurso Multimodal` | `v4.55` / `v4.63` | `desarrollo-personal.html` |
| `Flujo Crítico: Modales Encadenados (Práctica → Recurso en Vuelo)` | `v4.73` | `desarrollo-personal.html` (`#modal-recurso-vuelo`) |
| `Flujo Crítico: Confirmación Destructiva & Guardrail Compasivo` | `v4.74` | `desarrollo-personal.html` (`#modal-guardrail-desarrollo`, `#modal-papelera-dp`) |
| `Modal Desarrollo Personal - Paso 1: Elegir Pilar y Tipo (v4.94)` & `Paso 2: Detalle Guiado (v4.94)` | `v4.94` | `desarrollo-personal.html` (`#modal-desarrollo`) |
| `Modal Desarrollo Personal - Paso 2: Ejercicio Práctico con Hábito (v4.95)` | `v4.95` | `desarrollo-personal.html` + `habitos-y-disciplina.html` + `extract_and_audit.py` |

---

## 10. Hábitos y Disciplina (`habitos-y-disciplina.html`)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Hábitos y disciplina - AsistenteSabry v4.46` | `v4.66` / `v4.67` (+ `Vista Mensual` y guardrails `v5.01` en Stitch `2026-12-24`) | `habitos-y-disciplina.html` (en Stitch `v5.01` suma pestaña `Vista Mensual` y `Modal Eliminar Hábito / Formación` Desktop/Mobile) |
| `Matriz de Rachas y Heatmap Anual de Hábitos` | `v4.75` | `habitos-y-disciplina.html` |
| `Modal Crear y Editar Hábito` & `Modal Crear y Editar Formación` | `v4.66` / `v4.67` | `habitos-y-disciplina.html` |
| `Flujo Crítico: Modales Encadenados (Hábito → Formación en Vuelo)` / [`[10 · Hábitos · v5.01] Nuevo hábito → Crear formación`](https://stitch.google.com/projects/2302429663914421667?node-id=node_101d1ee89a494176829dc9bd3cc22919) (rediseño 2 pasos en Stitch `2026-12-24`) | `v4.75` (Stitch `v5.01` 2 pasos pendiente en código) | `habitos-y-disciplina.html` |
| `Hábitos Diarios, Check Rápido & Matriz Real (v4.93)` | `v4.93` | `habitos-y-disciplina.html` + `src/utils/habitos_logic.js` + `extract_and_audit.py` |

---

## 11. Shell Transversal, Guardrails & Assets (`somatic_shell.js` / `dom_render.js` / PWA)

| Pantalla / Artefacto en Stitch | Versión | Implementación en código |
|---|---|---|
| `Command Palette Spotlight (Cmd + K)` | `v4.57` / `v4.75` | `src/utils/somatic_shell.js` (`#ss-modal-spotlight`) |
| `Modal Atajos de Teclado & Modo Focus` | `v4.62` / `v4.75` | `src/utils/somatic_shell.js` (`#ss-modal-atajos`) |
| `Centro de Notificaciones Somáticas & Feed de Actividad` | `v4.64` / `v4.75` (+ `v5.12` Desktop/Mobile en Stitch `2026-12-24`) | `src/utils/somatic_shell.js` (`#ss-drawer-notifs`; en Stitch `v5.12` suma `Modal Micro-Pausa Somática Activa` Desktop/Mobile, `Estado Blindaje Nocturno & Lote Matutino` y `Centro de Notificaciones Somáticas (Mobile)`) |
| `Centro de Notificaciones Somáticas - Zero Inbox Somático (Todo en Calma)` | `v4.75` | `src/utils/somatic_shell.js` (`_iniciarBoxBreathing`) |
| `Alerta Somática: 2h+ sin Pausa en Planificador (Toast + Drawer + Registro Emocional Notion)` | `v4.97` | `src/utils/somatic_shell.js` (`#ss-toast-pausa`, `sincronizarAlertaSinPausa`, `_guardarRegistroEmocionalPausa`) + `src/utils/time_blocking_logic.js` (`evaluarAlertaSinPausaDetallada`) + `planificador.html` |
| `Modal Configuración y Preferencias de Alertas Somáticas` | `v4.75` / `v5.01` | `src/utils/somatic_shell.js` (`#ss-modal-prefs`, Push Móvil Android PWA, Blindaje Nocturno `01:30–06:00 AM`) + `sw.js` + `cloudflare-worker/src/push.js` |
| [`[11 · Shell · v5.10] Accesos directos`](https://stitch.google.com/projects/2302429663914421667?node-id=node_12967242246702920548) & [`Modal Nuevo Acceso`](https://stitch.google.com/projects/2302429663914421667?node-id=node_17447559498517010164) | `v4.105` | [`accesos-directos.html`](../accesos-directos.html) (`#shortcutSearch`, `#modal-new-shortcut`, ClaveFuerte y sección `Mis accesos`) + [`src/utils/accesos_directos_logic.js`](../src/utils/accesos_directos_logic.js) + `cloudflare-worker/src/notion_sync.js` / `notion_write.js` |
| `Centro de Exportación de Reportes Clínicos y Financieros` | `v4.62` / `v4.75` | `src/utils/somatic_shell.js` (`#ss-modal-exportar`) |
| `Modo de Resguardo Offline / Notion Sync Fallback` | `v4.62` / `v4.75` | `src/utils/somatic_shell.js` (`#ss-offline-banner`) |
| `Modal Guardrail Destructivo Compasivo` & `Retorno Seguro en Modales` | `v4.73`–`v4.83` | Modales de confirmación + Capa 2 en módulos |
| `manifest.json`, `Recursos web.md`, Favicon & Apple Touch Icon | `v4.16` | `manifest.json`, `sw.js`, `grafica/` |
| Documentos de referencia (`Auditoría UX`, `Guía UX Mensajes de Error`) | `v4.46` | Base de referencia en Stitch / `Documentacion/DESIGN.md` |
| Variantes mobile de las 12 pantallas operativas | `v4.97` / `v4.100` | CSS responsive compartido en `src/styles/input.css` / `styles.css`, drawer lateral, bottom sheets y scroll táctil; Planificador suma pestañas Pendientes / 2 minutos / Grilla horaria y acciones rápidas |

---

## 12. Exportación revisada de pantallas Stitch

Revisión visual realizada el `2026-12-04`. La carpeta [`stitch_export/`](../stitch_export/) contiene las capturas y los HTML exportados; al compararlos con el código vigente se conserva esta trazabilidad.

| # | Artefacto revisado | Observación visual | Implementación vigente |
|---|---|---|---|
| 1 | [`Bienvenida-Sabri.png`](../stitch_export/screenshots/Bienvenida-Sabri.png) / [`Bienvenida-Sabri.html`](../stitch_export/html/Bienvenida-Sabri.html) | Estado vacío de bienvenida, fondo oscuro y acceso principal destacado. Usa la marca anterior `Bitácora IT` en metadatos/artefactos exportados. | [`inicio.html`](../inicio.html): conserva el estado de bienvenida con “Bienvenida Sabry”, navegación lateral y widgets operativos vigentes. |
| 2 | [`Dashboard-Refinado.png`](../stitch_export/screenshots/Dashboard-Refinado.png) / [`Dashboard-Refinado.html`](../stitch_export/html/Dashboard-Refinado.html) | Dashboard principal con tarjetas de bitácoras, tareas planificadas, métricas de consistencia y advertencia somática. Exportación heredada con nomenclatura `Bitácora IT`. | [`inicio.html`](../inicio.html): conserva widgets vivos de foco, bienestar y accesos; Time Blocking vive en [`planificador.html`](../planificador.html). |
| 3 | [`Agenda-Personal.png`](../stitch_export/screenshots/Agenda-Personal.png) / [`Agenda-Personal.html`](../stitch_export/html/Agenda-Personal.html) | Agenda con eventos, mañana y sección de recordatorios. | [`agenda-personal.html`](../agenda-personal.html): incluye la grilla operativa, creación/edición de eventos y modal de detalle seleccionado vigente. |
| 4 | [`Tareas-Planificadas.png`](../stitch_export/screenshots/Tareas-Planificadas.png) / [`Tareas-Planificadas.html`](../stitch_export/html/Tareas-Planificadas.html) | Vista de tarjetas de progreso y tareas planificadas sin menú lateral desplegado. | [`planificador.html`](../planificador.html): sección `#widget-time-blocking` con vista Hoy/Mañana, métricas móviles y alternancia entre lista y grilla completa. |
| 5 | [`Tareas-Planificadas-Menu-Desplegado.png`](../stitch_export/screenshots/Tareas-Planificadas-Menu-Desplegado.png) / [`Tareas-Planificadas-Menu-Desplegado.html`](../stitch_export/html/Tareas-Planificadas-Menu-Desplegado.html) | Estado de tareas planificadas con menú lateral activo y opción “Planificador” resaltada. | [`planificador.html`](../planificador.html) + shell transversal vigente: navegación lateral compartida y estado activo del módulo. |
| 6 | [`Menu-Navegacion.png`](../stitch_export/screenshots/Menu-Navegacion.png) / [`Menu-Navegacion.html`](../stitch_export/html/Menu-Navegacion.html) | Navegación lateral contra dashboard vacío: logo, usuario y enlaces principales. | [`src/utils/somatic_shell.js`](../src/utils/somatic_shell.js): mantiene el shell compartido, navegación de módulos y acción de menú responsiva. |
| 7 | [`Menu-Desplegado.png`](../stitch_export/screenshots/Menu-Desplegado.png) / [`Menu-Desplegado.html`](../stitch_export/html/Menu-Desplegado.html) | Estado desplegado sobre bienvenida, con dashboard personal, agenda personal y botón de configuración. | [`inicio.html`](../inicio.html) + [`src/utils/somatic_shell.js`](../src/utils/somatic_shell.js): navegación vigente y preferencias somáticas centralizadas. |

### Regla de vigencia

- Las exportaciones anteriores al cambio de marca o sin correspondencia funcional se consideran **referencias visuales**, no copias exactas obligatorias.
- El código vigente, los IDs de componentes y [`Documentacion/DESIGN.md`](DESIGN.md) mandan sobre variaciones menores de Stitch.
- Ante una discrepancia funcional o de alcance, verificar el código antes de reemplazar lo documentado en este mapa.
