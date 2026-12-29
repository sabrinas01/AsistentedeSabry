# Configuración y Variables de Entorno (Local vs CI)

## Propósito

Documentar cómo configurar variables de entorno localmente, en GitHub Actions y en Cloudflare Workers, y qué alternativas de respaldo (*fallbacks*) soporta el código.
**NO subir `.env` al repositorio.** Contiene secretos.

## CI / GitHub Actions

En GitHub: **Settings → Secrets and variables → Actions → New repository secret**.

Principales secretos utilizados por el respaldo estático (`extract_and_audit.py`) y el Worker en tiempo real:

- `NOTION_API_KEY` (token de integración con Notion)
- Bases de operación y productividad: `NOTION_DB_RECORDATORIOS_DIARIOS`, `NOTION_DB_RECORDATORIOS_VARIOS`, `NOTION_DB_EVENTOS`, `NOTION_DB_FOCO_DIARIO`, `NOTION_DB_TIME_BLOCKS`, `NOTION_DB_PROYECTOS`, `NOTION_DS_PROYECTOS`, `NOTION_DB_TAREAS_PROYECTOS`, `NOTION_DB_ACCESOS_DIRECTOS`
- Bases de bienestar y desarrollo: `NOTION_DB_SESIONES`, `NOTION_DB_CICLO`, `NOTION_DB_SALUD_PENDIENTES`, `NOTION_DB_SALUD_ENERGIA`, `NOTION_DB_EJERCICIOS`, `NOTION_DB_GESTION_EMOCIONAL`, `NOTION_DB_EMOCIONES`, `NOTION_DB_RELACIONES`, `NOTION_DB_FRASES`, `NOTION_DB_DESARROLLO_PERSONAL`, `NOTION_DB_HABITOS`, `NOTION_DB_FORMACIONES`
- Bases de finanzas y ocio: `NOTION_DB_INGRESOS`, `NOTION_DB_EGRESOS`, `NOTION_DB_CUOTASPENDIENTES`, `NOTION_DB_LIBROS` (o `NOTION_DB_LIBRO`), `NOTION_DB_SERIES`, `NOTION_DB_PELICULAS`
- Autenticación del Worker (`cloudflare-worker/`): `ALLOWED_EMAIL`, `GOOGLE_CLIENT_ID`, `SESSION_SECRET`

En el workflow, los secretos se mapean como variables de entorno:

```yaml
env:
  NOTION_API_KEY: ${{ secrets.NOTION_API_KEY }}
  NOTION_DB_RECORDATORIOS_DIARIOS: ${{ secrets.NOTION_DB_RECORDATORIOS_DIARIOS }}
  NOTION_DB_RECORDATORIOS_VARIOS: ${{ secrets.NOTION_DB_RECORDATORIOS_VARIOS }}
  NOTION_DB_EVENTOS: ${{ secrets.NOTION_DB_EVENTOS }}
```

## Alternativas de nombre (*fallbacks*) soportadas

El código acepta varios nombres para la misma información, en orden de preferencia:

- `NOTION_API_KEY` o `NOTION_TOKEN`
- `NOTION_DB_RECORDATORIOS_DIARIOS` o `NOTION_DATABASE_ID` o `NOTION_DB_ID`
- `NOTION_DB_LIBROS` o `NOTION_DB_LIBRO`
- `NOTION_DB_RECORDATORIOS_VARIOS` (sin fallback alternativo; **opcional** — su ausencia no hace fallar el script: `extract_and_audit.py` omite la sincronización de `recordatorios-varios.html` sin afectar a Recordatorios Diarios)
- `NOTION_DB_EVENTOS` (sin fallback alternativo; **opcional** — su ausencia omite la sincronización de eventos de `agenda-personal.html`, sin afectar al resto de la app; base "Eventos y Recordatorios únicos", reemplaza desde v4.25 a la anterior "Agenda Personal - Eventos")

El helper valida presencia y longitud mínima y falla con mensajes claros si falta una credencial obligatoria. Las bases secundarias se resuelven con `required=False` para aislar fallos.

## `DRY_RUN` para pruebas

Para pruebas locales o en CI que no deben ejecutar llamadas externas: definir `DRY_RUN=true`.
El script principal detecta `DRY_RUN` y evita llamadas de red.

## Comandos útiles

Validar tests de entorno, encoding y paridad local/CI:

```bash
pytest tests/test_env_helper.py tests/test_env_bom.py tests/test_paridad_local_ci.py
```

### Calendarios externos de la Agenda (secreto `ICS_CALENDARS`, v4.114)

Secreto **solo del Worker** (no de GitHub Actions), cargado por entorno con `wrangler secret put ICS_CALENDARS --env develop` / `--env production`. Es un JSON con un objeto por calendario:

```json
[
  {"id":"principal","nombre":"Principal","grupo":"Google · personal","color":"#4c8dff","url":"<dirección secreta en formato iCal>"},
  {"id":"planner","nombre":"Planner personal","grupo":"Google · personal","color":"#8e8e93","oculto_por_defecto":true,"url":"<...>"},
  {"id":"outlook1","nombre":"Outlook 1","grupo":"Outlook","color":"#00aaff","url":"<enlace ICS publicado>"}
]
```

- `id`: minúsculas, números, `-` o `_` (máx. 40). No usar `notion` (reservado).
- `url`: en Google Calendar, *Configuración → el calendario → Integrar el calendario → Dirección secreta en formato iCal*; en Outlook, *Configuración → Calendario → Calendarios compartidos → Publicar un calendario → ICS*. Quien tenga el enlace ve el calendario: si se filtra, se regenera en Google (*Restablecer*) o se vuelve a publicar en Outlook, y se actualiza el secreto.
- Si el secreto falta o está vacío, la agenda sigue mostrando solo Notion.

La guía operativa detallada del Worker (KV namespaces, Google OAuth y carga de secretos por entorno) se mantiene de forma privada fuera del repositorio público.
