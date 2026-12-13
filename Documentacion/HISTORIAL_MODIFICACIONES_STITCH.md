# 📜 Historial de Modificaciones — AsistenteSabry

Registro cronológico de creaciones, actualizaciones y ajustes realizados sobre las pantallas del ecosistema **AsistenteSabry** en [Google Stitch](https://stitch.google.com/projects/2302429663914421667?node-id=node_8304154104289196336).

---

## 📌 Regla Operativa de Trazabilidad

Con cada modificación de una pantalla existente o creación de una nueva pantalla, se deben cumplir obligatoriamente estos 3 pasos:

1. **Nomenclatura:** Asignar o actualizar el título de la pantalla siguiendo la convención canónica `[XX · Módulo · vX.XX] Nombre de pantalla` (agregando `(Mobile)` al final para vistas móviles).
2. **Mapa de Organización:** Actualizar el documento **Mapa de Organización por Flujo y por Versión - AsistenteSabry** ([STITCH_MAP.md](./STITCH_MAP.md)) con la nueva pantalla o versión.
3. **Historial de Modificaciones:** Registrar la entrada correspondiente en este documento indicando fecha, versión, pantalla(s) afectada(s), tipo de acción y resumen del cambio.

---

## 🗂️ Registro de Cambios

| Fecha | Versión | Pantalla | Acción | Descripción del cambio |
|---|---|---|---|---|
| **2026-12-09** | `v4.97` | `[11 · Shell · v4.97] Accesos directos (Desktop)` | Creación | Creación de la pantalla dedicada de Accesos Directos para escritorio (`1280px`) manteniendo el sistema visual Obsidian Metric. |
| **2026-12-09** | `v4.97` | `[11 · Shell · v4.97] Accesos directos (Mobile) (Mobile)` | Creación | Creación de la versión móvil (`390px`) de la pantalla de Accesos Directos. |
| **2026-12-09** | `v4.97` | `[11 · Shell · v4.97] Accesos directos (Desktop & Mobile)` | Modificación | Actualización de la sección **Contraseñas** en ambas vistas para mostrar únicamente el acceso a **ClaveFuerte — Bóveda Personal de Contraseñas**. |
| **2026-12-09** | `v4.97` | `[11 · Shell · v4.97] Accesos directos (Mobile)` | Edición manual | Ajuste manual realizado directamente por la usuaria sobre la vista móvil. |
| **2026-12-09** | `—` | `Mapa de Organización y Historial de Modificaciones` | Gobernanza | Creación de este documento de historial, incorporación de la regla de trazabilidad en 3 pasos y estandarización de títulos a `v4.97`. |
| **2026-12-12** | `v4.98` | `[03 · Recordatorios Diarios · v4.98] Recordatorios diarios (Desktop & Mobile)` | Limpieza UX | Eliminación de eyebrows redundantes, rótulos repetidos (`ASISTENTESABRY`, `Sabri Studios de Ayer`, `Transferir a hoy`), alerta duplicada en ayer y botón redundante `IR A RECORDATORIOS DIARIOS`. |
| **2026-12-12** | `v4.99` | `[03 · Recordatorios Varios · v4.99] Recordatorios varios (Desktop & Mobile)` | Limpieza UX | Eliminación de eyebrows redundantes, etiquetas repetidas (`Prioritario`, `Personal Env`, `Transferir a hoy`), `+` duplicado en botón Nuevo y botón redundante `IR A RECORDATORIOS VARIOS`. |
| **2026-12-12** | `v5.00` | `[04 · Finanzas · v5.00] Finanzas (Desktop & Mobile)` | Limpieza UX | Eliminación de eyebrows redundantes, header ruidoso, etiquetas repetidas en presupuesto (`Consumido:`, `Presupuesto:`, pills de estado) y badges redundantes en proyección de cuotas TC. |
| **2026-12-13** | `v5.01` | `[11 · Shell · v5.01] Preferencias Somáticas — Push Móvil (Desktop & Mobile)` & `Vista previa Notificación Android + Deep Link` | Creación + Implementación | Web Push nativo (VAPID + RFC 8291 en Cloudflare Worker + Cron cada 15m + `sw.js` + `somatic_shell.js`) para notificaciones en Android PWA incluso con la app cerrada, respetando Blindaje `01:30–06:00` y Modo Foco, con deep link directo al Centro Somático. |
