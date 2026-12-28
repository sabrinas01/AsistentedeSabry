# Prototipos y Mockups Visuales — AsistenteSabry

## Propósito
- Documentar formalmente la representación visual de pantallas y elementos.
- Incluir versiones, archivos fuente (**Google Stitch**) y criterios de aceptación.
- El índice actualizado de pantallas y trazabilidad contra código vive en [`STITCH_MAP.md`](./STITCH_MAP.md) y su registro cronológico en [`HISTORIAL_MODIFICACIONES_STITCH.md`](./HISTORIAL_MODIFICACIONES_STITCH.md).

## Convenciones
- Nombre de archivo en repo: `Documentacion/mockups.md` (este documento).
- Carpeta de exportaciones y capturas: `stitch_export/`.
- Nomenclatura canónica en Google Stitch: `[XX · Módulo · vX.XX] Nombre de pantalla` (agregando `(Mobile)` al final para vistas móviles).
- Versionado: cada diseño debe registrar su versión y fecha.
- Responsables: indicar diseñadora y revisora (p. ej. `@sabrina`).

## Ejemplo de entrada para un mockup (Interfaz de Búsqueda v1.0)
- **id:** `search-ui`
- **título:** Barra de búsqueda principal
- **versión_mockup:** `1.0`
- **autora:** Raine
- **fecha:** `2026-07-31`
- **fuente:** Proyecto en Google Stitch (ver enlaces en [`STITCH_MAP.md`](./STITCH_MAP.md))
- **recursos:**
  - `stitch_export/screenshots/` y `grafica/`
- **descripción:**
  - Campo de entrada con texto guía `"Buscar..."`
  - Comportamiento: espera (*debounce*) de `1.2s` antes de emitir la búsqueda
  - Estados: vacío / con texto / con resultados / con error
- **criterios_de_aceptación:**
  1. Al escribir, no se lanza la búsqueda hasta `1.2s` sin actividad.
  2. Si la usuaria presiona `Enter`, la búsqueda se ejecuta inmediatamente.
  3. La interfaz muestra un indicador de carga si la búsqueda tarda más de `300 ms`.

## Notas de implementación
- Documentar en código la regla crítica (p. ej. espera de `1.2s`) junto al utilitario o uso correspondiente.
- Al implementar en código, prevalecen siempre los tokens, clases y estructura reales definidos en [`DESIGN.md`](./DESIGN.md), `styles.css`, `tailwind.config.js` y `src/utils/somatic_shell.js`.