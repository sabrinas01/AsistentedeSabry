# Flujograma del Sistema — AsistenteSabry (V3)

> Reemplaza a las versiones históricas [`Flujograma NFA_V1.pdf`](./Flujograma%20NFA_V1.pdf) y [`Flujograma NFA_V2.pdf`](./Flujograma%20NFA_V2.pdf) (de julio 2026, cuando el proyecto se llamaba *Notion Flow Auditor* y solo contaba con un script Python y `index.html`).
>
> **Versión imprimible en PDF:** [`Flujograma_AsistenteSabry_V3.pdf`](./Flujograma_AsistenteSabry_V3.pdf)
>
> **Versión de referencia:** `v4.112` · **Zona horaria:** `ART (GMT-3)` · **Idioma:** Español.

---

## 1. Flujo de Acceso, Autenticación y Seguridad

```mermaid
flowchart TD
    Inicio(["Sabrina abre la PWA en móvil o escritorio"]) --> SW["Service Worker (sw.js)<br/>carga app shell y caché local"]
    SW --> TieneSesion{"¿Existe sesión válida<br/>(≤ 24 hs) en este dispositivo?"}

    TieneSesion -- "Sí" --> CargarCache["Mostrar vista inmediata desde<br/>localStorage y sincronizar en segundo plano"]
    TieneSesion -- "No" --> Google["Validar identidad con Google Identity Services<br/>(OAuth 2.0)"]

    Google --> EmailOK{"¿Email coincide con<br/>ALLOWED_EMAIL?"}
    EmailOK -- "No" --> Denegado(["Acceso denegado (403)"])
    EmailOK -- "Sí" --> TienePin{"¿Ya tiene PIN<br/>configurado?"}

    TienePin -- "No" --> CrearPin["Crear PIN de 6 dígitos no trivial<br/>(hash PBKDF2-SHA256 en KV)"]
    TienePin -- "Sí" --> IngresarPin["Ingresar PIN de 6 dígitos<br/>(o recuperar vía Google)"]

    CrearPin --> GuardarSesion["Registrar dispositivo y emitir<br/>sesión de 24 hs en Cloudflare KV"]
    IngresarPin --> PinOK{"¿PIN correcto?"}

    PinOK -- "Sí" --> GuardarSesion
    PinOK -- "No" --> Intentos{"¿Intentos fallidos < 3?"}
    Intentos -- "Sí" --> IngresarPin
    Intentos -- "No" --> Bloqueo["Bloquear PIN y exigir<br/>re-validación con Google"]
    Bloqueo --> Google

    GuardarSesion --> CargarCache
```

---

## 2. Flujo de Lectura, Escritura en Tiempo Real y Cola Offline

```mermaid
flowchart TD
    Accion(["Acción en cualquiera de los 14 módulos"]) --> Tipo{"¿Lectura o escritura?"}

    Tipo -- "Lectura" --> HayRedL{"¿Hay conexión?"}
    HayRedL -- "No" --> UsarCache["Renderizar última copia en localStorage<br/>+ banner de Resguardo Offline"]
    HayRedL -- "Sí" --> ApiSync["GET / POST /api/notion/sync<br/>(Cloudflare Worker + KV)"]
    ApiSync --> NotionRead["Consultar BD(s) en Notion API<br/>(secretos aislados en servidor)"]
    NotionRead --> ReadOK{"¿Respuesta OK?"}
    ReadOK -- "Sí" --> ActualizarCache["Guardar JSON en localStorage<br/>y renderizar módulo"]
    ReadOK -- "No" --> Aislado["Aislar fallo del módulo/BD<br/>y mantener copia local disponible"]

    Tipo -- "Escritura" --> Validar["Validación en cliente<br/>(reglas de negocio y guardrails)"]
    Validar --> HayRedE{"¿Hay conexión?"}
    HayRedE -- "No" --> Encolar["Guardar operación en cola offline<br/>(localStorage) para reintento"]
    HayRedE -- "Sí" --> ApiWrite["POST /api/notion/write<br/>(Cloudflare Worker)"]
    ApiWrite --> NotionWrite["Crear / actualizar / archivar página<br/>en Notion API (archived: true)"]
    NotionWrite --> WriteOK{"¿Confirmado por Notion?"}
    WriteOK -- "Sí" --> Refrescar["Confirmar en UI (toast),<br/>cerrar tarea padre si aplica y refrescar caché"]
    WriteOK -- "No" --> ErrorCola["Registrar detalle de error en cola<br/>(permitir reintentar o descartar)"]
```

---

## 3. Flujo de Respaldo Estático Horario y CI/CD (GitHub Actions)

```mermaid
flowchart TD
    Cron(["Trigger cron 0 * * * *<br/>o push / repository_dispatch"]) --> CheckEnv{"¿GITHUB_ACTIONS == true?"}
    CheckEnv -- "No (local)" --> BOM["Leer .env en binario y normalizar BOM<br/>(UTF-8-SIG / UTF-16 LE-BE)"]
    CheckEnv -- "Sí (CI)" --> Secrets["Leer GitHub Secrets<br/>(NOTION_API_KEY / fallbacks)"]

    BOM --> RAM["Iniciar monitoreo RAM<br/>(verificar_consumo_ram ≤ 50 MB)"]
    Secrets --> RAM

    RAM --> Diarios["1. Sincronizar Recordatorios Diarios<br/>(base obligatoria)"]
    Diarios --> DiariosOK{"¿HTTP 200 OK?"}
    DiariosOK -- "No" --> Fail["Log descriptivo + sys.exit(1)<br/>(no sobrescribir HTML)"]
    DiariosOK -- "Sí" --> Opcionales["2. Sincronizar bases opcionales aisladas<br/>(Varios, Agenda, Planificador, Salud, etc.)"]

    Opcionales --> Inject["Inyectar JSON con re.sub()<br/>+ timestamps ART (+60 min) + tag git release"]
    Inject --> Publish["Publicar HTMLs actualizados a gh-pages<br/>(verificado por test_publicacion_gh_pages.py)"]
    Publish --> FinCI(["GitHub Pages actualizado (prod / dev)"])
```

**Control de calidad en Pull Requests hacia `main`:**

```mermaid
flowchart LR
    PR(["Pull Request a main"]) --> DocsCheck["docs_sync_check.yml<br/>¿Cambió PRD.md o SRS.md?"]
    PR --> BomCheck["bom_and_ram_checks.yml<br/>Pytest + BOM + RAM + pip-audit"]
    PR --> LH["github_workflows_lighthouse.yml<br/>Performance y Accesibilidad"]

    DocsCheck -- "Falta doc (sin [skip-docs])" --> Bloq["Merge bloqueado"]
    DocsCheck -- "OK" --> Merge["Listo para integrar"]
    BomCheck -- "OK" --> Merge
    LH -- "OK" --> Merge
```

---

## 4. Flujo de Notificaciones Web Push (Cron 15 min) y Alertas Somáticas

```mermaid
flowchart TD
    CronPush(["Cloudflare Cron cada 15 min<br/>(push.js)"]) --> Blindaje{"¿Dentro de Blindaje Nocturno<br/>(01:30 – 06:00 ART)?"}
    Blindaje -- "Sí" --> Retener["No enviar push inmediato<br/>(respetar descanso nocturno)"]
    Blindaje -- "No" --> Evaluar["Evaluar reglas y preferencias<br/>del usuario en KV"]

    Evaluar --> R1["2 h+ sin pausa en Planificador"]
    Evaluar --> R2["Hábitos disponibles (1/día desde 10:00)"]
    Evaluar --> R3["Hidratación, cervical y energía<br/>(Lote Compasivo: 09:30 / 14:00 / 19:30<br/>o cadencia individual)"]
    Evaluar --> R4["¿En qué estuviste?<br/>(lun–sáb 10:00–23:00 si > 3 h sin bloque)"]

    R1 --> Enviar["Enviar Web Push cifrado<br/>(VAPID / RFC 8291)"]
    R2 --> Enviar
    R3 --> Enviar
    R4 --> Enviar

    Enviar --> Click(["Al tocar notificación → deep link<br/>al Centro Somático o Asistente de Voz"])
```

---

## 5. Flujo de Cálculo de Consistencia y Alerta de Bienestar (Recordatorios Diarios)

```mermaid
flowchart TD
    Datos["Datos inyectados en recordatorios-diarios.html<br/>(Ayer y Hoy)"] --> Orden["Ordenar por jerarquía estricta:<br/>1. Sin empezar · 2. En ejecución · 3. Hecha por otra persona<br/>4. No necesaria · 5. Hecha · 6. Fallida / Vencida"]
    Orden --> Tasa["Calcular tasa diaria en cliente JS:<br/>(Completadas / Total) × 100"]
    Tasa --> Umbral{"¿Tasa de hoy < 70%?"}

    Umbral -- "Sí" --> Naranja["Resaltar KPI en Clementine Orange (#F59E0B)"]
    Umbral -- "No" --> Normal["Mantener estilo estándar"]

    Naranja --> Hist["Actualizar historial últimos 7 días<br/>en localStorage"]
    Normal --> Hist

    Hist --> Burnout{"¿≥ 4 días con tasa < 70%?"}
    Burnout -- "Sí" --> Mentora["Mostrar alerta de Mentora:<br/>ajustar prioridades con compasión"]
    Burnout -- "No" --> Fin(["Balance semanal actualizado"])
    Mentora --> Fin
```

---

## Referencias

- Requisitos técnicos detallados: [`../SRS.md`](../SRS.md)
- Reglas de negocio y alcance: [`../PRD.md`](../PRD.md)
- Diagrama y catálogo de casos de uso: [`../CASOS_DE_USO.md`](../CASOS_DE_USO.md)
- Configuración del Worker y secretos: guía mantenida de forma privada fuera del repositorio público.
