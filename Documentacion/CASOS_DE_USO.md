# Diagrama de Casos de Uso — AsistenteSabry

> **Versión de referencia:** `v4.112` · **Última actualización:** Diciembre 2026 · **Idioma:** Español.

---

## 1. Actores del Sistema

| Actor | Tipo | Rol en el sistema |
| :--- | :--- | :--- |
| **Sabrina (Usuaria)** | Primario (Humano) | Opera la PWA desde móvil o escritorio para planificar, registrar, consultar métricas y gestionar su bienestar. |
| **Google Identity Services** | Secundario (Externo) | Verifica la identidad mediante OAuth 2.0 y permite recuperar el PIN ante bloqueo. |
| **API de Notion** | Secundario (Externo) | Fuente única de datos persistentes (22+ bases) para todos los módulos. |
| **Cloudflare Worker (Cron 15 min)** | Secundario (Sistema) | Ejecuta lectura/escritura en tiempo real, gestiona sesiones en KV y dispara notificaciones Web Push. |
| **GitHub Actions (Cron 1 hora)** | Secundario (Sistema) | Ejecuta el respaldo estático horario (`extract_and_audit.py`), verifica calidad (BOM, RAM, docs, Lighthouse) y publica en GitHub Pages. |

---

## 2. Diagrama General de Casos de Uso

```mermaid
flowchart LR
    U(("Sabrina<br/>(Usuaria)"))
    G["Google Identity<br/>Services"]
    N["API de Notion"]
    CW["Cloudflare Worker<br/>(Cron 15 min)"]
    GA["GitHub Actions<br/>(Cron 1 hora)"]

    subgraph SYS["AsistenteSabry — PWA (14 Módulos)"]
        subgraph SEG["Acceso y Shell Transversal"]
            CU01(["CU-01: Autenticarse con Google + PIN"])
            CU02(["CU-02: Gestionar dispositivos y cambiar PIN"])
            CU03(["CU-03: Navegar por Command Palette y Modo Focus"])
            CU04(["CU-04: Configurar alertas somáticas y Web Push"])
            CU05(["CU-05: Operar offline y sincronizar cola"])
        end

        subgraph PROD["Operación y Productividad"]
            CU06(["CU-06: Definir Foco e Intención Diaria"])
            CU07(["CU-07: Planificar bloques (Reloj 24h / Grilla AM-PM)"])
            CU08(["CU-08: Registrar día por voz y ver resumen semanal"])
            CU09(["CU-09: Gestionar Agenda Personal y eventos"])
            CU10(["CU-10: Gestionar Recordatorios Diarios y consistencia"])
            CU11(["CU-11: Consultar Recordatorios Varios"])
            CU12(["CU-12: Gestionar Proyectos, tareas y subtareas"])
        end

        subgraph BIEN["Bienestar y Desarrollo"]
            CU13(["CU-13: Gestionar Salud, ciclo, sesiones y ejercicios"])
            CU14(["CU-14: Registrar Gestión Emocional y pausa S.T.O.P."])
            CU15(["CU-15: Trackear Hábitos, rachas y formaciones"])
            CU16(["CU-16: Registrar Desarrollo Personal y recursos"])
            CU17(["CU-17: Gestionar Relaciones, afirmaciones y frases"])
        end

        subgraph FIN["Finanzas y Utilidades"]
            CU18(["CU-18: Registrar Finanzas, presupuesto y cuotas TC"])
            CU19(["CU-19: Gestionar Ocio (libros, series, películas)"])
            CU20(["CU-20: Administrar Accesos Directos"])
        end

        subgraph AUTO["Automatizaciones y Respaldo"]
            CU21(["CU-21: Enviar Web Push programados"])
            CU22(["CU-22: Sincronizar respaldo estático y publicar Pages"])
        end
    end

    U --- CU01 & CU02 & CU03 & CU04 & CU05
    U --- CU06 & CU07 & CU08 & CU09 & CU10 & CU11 & CU12
    U --- CU13 & CU14 & CU15 & CU16 & CU17
    U --- CU18 & CU19 & CU20

    CU01 --- G
    CU02 --- G
    CU01 --- CW
    CU05 --- CW
    CU21 --- CW
    CU22 --- GA

    CU06 & CU07 & CU08 & CU09 & CU10 & CU11 & CU12 --- N
    CU13 & CU14 & CU15 & CU16 & CU17 --- N
    CU18 & CU19 & CU20 --- N
    CU22 --- N
```

---

## 3. Detalle de Casos de Uso y Trazabilidad SRS

| ID | Caso de uso | Módulo / Archivo | Actor(es) | Descripción breve | Trazabilidad SRS |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CU-01** | Autenticarse con Google + PIN | `auth_shell.js`, `cloudflare-worker/` | Sabrina, Google, Worker | Inicia sesión con la cuenta autorizada (`ALLOWED_EMAIL`) y PIN de 6 dígitos (PBKDF2-SHA256). Sesión de 24 hs y bloqueo al 3.º intento fallido. | `SRS-FR-M5-519` |
| **CU-02** | Gestionar dispositivos y cambiar PIN | `auth_shell.js` | Sabrina, Google, Worker | Lista/revoca dispositivos activos, recupera PIN vía Google y permite cambiar el PIN desde el perfil del sidebar. | `SRS-FR-M5-519` |
| **CU-03** | Navegar por Command Palette y Modo Focus | `somatic_shell.js` | Sabrina | Acceso rápido (`Ctrl + K`), atajos de teclado, sidebar colapsable y activación de Modo Focus Somático (oculta distracciones). | `SRS-FR-M3-312`, `SRS-FR-M3-316`, `SRS-FR-M5-512`, `SRS-FR-M5-513` |
| **CU-04** | Configurar alertas somáticas y Web Push | `somatic_shell.js`, `sw.js` | Sabrina, Worker | Ajusta preferencias de avisos (`Cero Culpa`, `Blindaje Nocturno 01:30–06:00`, `Lote Compasivo`, `Protección Lútea`) y suscripción push móvil. | `SRS-FR-M3-318` |
| **CU-05** | Operar offline y sincronizar cola | `realtime_client.js`, `sw.js` | Sabrina, Worker | Muestra datos en caché sin conexión, encola escrituras en `localStorage` y permite ver errores, reintentar o descartar. | `SRS-FR-M3-311`, `SRS-FR-M5-519` |
| **CU-06** | Definir Foco e Intención Diaria | `inicio.html` | Sabrina, Notion | Define intención del día (≤ 120 caracteres), hasta 3 prioridades, consulta historial por fase del ciclo y calendario somático. | `SRS-FR-M5-508`, `SRS-FR-M5-509`, `SRS-FR-M5-510` |
| **CU-07** | Planificar bloques de tiempo | `planificador.html` | Sabrina, Notion | Organiza bloques en `Reloj 24 hs` y `Grilla AM / PM`, navega `Ayer / Hoy / Mañana`, gestiona bandeja `2 MINUTOS` y resuelve solapamientos. | `SRS-FR-M3-317`, `SRS-FR-M5-518` |
| **CU-08** | Registrar día por voz y ver resumen semanal | `planificador.html` | Sabrina, Notion | Asistente `"Contame tu día"` (voz/texto hasta 4 días atrás), une tramos consecutivos y genera resumen semanal con 3 prioridades sugeridas. | `SRS-FR-M3-319`, `SRS-FR-M3-320`, `SRS-FR-M3-321` |
| **CU-09** | Gestionar Agenda Personal y eventos | `agenda-personal.html` | Sabrina, Notion | Visualiza eventos vigentes (Ayer/Hoy/Mañana), abre detalle con checklist, pospone, completa o crea nuevos eventos. | `SRS-FR-M5-501` a `508` |
| **CU-10** | Gestionar Recordatorios Diarios y consistencia | `recordatorios-diarios.html` | Sabrina, Notion | Visualiza Ayer/Hoy por jerarquía de estados, edita tareas/micro-pasos, calcula tasa de consistencia y dispara alerta de bienestar (< 70% en ≥ 4 días). | `SRS-FR-M3-302` a `308`, `SRS-FR-M3-314` |
| **CU-11** | Consultar Recordatorios Varios | `recordatorios-varios.html` | Sabrina, Notion | Lista ítems "Por hacer" clasificados en Hoy / Mañana / Ayer / Sin fecha con aislamiento de fallos. | `SRS-FR-M4-401` a `404` |
| **CU-12** | Gestionar Proyectos, tareas y subtareas | `proyectos.html` | Sabrina, Notion | Vistas *Por estado* y *Tablero de tareas*, creación desde plantillas de Notion, subtareas con autocierre del padre y envío a bandeja del Planificador. | `SRS-FR-M3-322`, `SRS-FR-M3-323`, `SRS-FR-M3-324` |
| **CU-13** | Gestionar Salud, ciclo, sesiones y ejercicios | `salud.html` | Sabrina, Notion | Registro de ciclo menstrual, síntomas, controles médicos, energía (Curva/Factor), catálogo de ejercicios y vinculación con sesiones. | `SRS-FR-M5-514`, `SRS-FR-M5-522` |
| **CU-14** | Registrar Gestión Emocional y pausa S.T.O.P. | `gestion-emocional.html` | Sabrina, Notion | Barómetro emocional editable, gráfico Calma vs. Energía, protocolo guiado S.T.O.P. (respiración 4-4-6) y herramientas conscientes. | `SRS-FR-M5-510`, `SRS-FR-M5-511` |
| **CU-15** | Trackear Hábitos, rachas y formaciones | `habitos-y-disciplina.html` | Sabrina, Notion | Check rápido `Hecho`, vista diaria/mensual, matriz 52 semanas, congelación compasiva y tablero de cursos (`Mis cursos`). | `SRS-FR-M5-515` |
| **CU-16** | Registrar Desarrollo Personal y recursos | `desarrollo-personal.html` | Sabrina, Notion | Wizard en 2 pasos (pilares/tipos), vínculo bidireccional con Hábitos, recursos multimodales y papelera segura de 30 días. | `SRS-FR-M5-516`, `SRS-FR-M5-517` |
| **CU-17** | Gestionar Relaciones, afirmaciones y frases | `relaciones-y-limites.html` | Sabrina, Notion | Protocolo de oro en 3 pasos, ABM de afirmaciones asertivas y catálogo de frases con copia rápida. | *(ver historial v4.53 / v4.78)* |
| **CU-18** | Registrar Finanzas, presupuesto y cuotas TC | `finanzas.html` | Sabrina, Notion | Registro de ingresos/egresos, creación de tarjetas/categorías en vuelo, presupuesto mensual por categoría y proyección de cuotas TC. | *(ver historial v4.41–v4.106)* |
| **CU-19** | Gestionar Ocio (libros, series, películas) | `ocio.html` | Sabrina, Notion | Catálogo multimedia con progreso real en Notion, creación de autora en vuelo, vistas Tablero/Galería/Grilla y Hub de Ocio colapsable. | *(ver historial v4.49–v4.106)* |
| **CU-20** | Administrar Accesos Directos | `accesos-directos.html` | Sabrina, Notion | Búsqueda en vivo insensible a tildes, acceso a ClaveFuerte y alta de accesos en la BD **Accesos directos**. | `SRS-FR-M5-520` |
| **CU-21** | Enviar Web Push programados | `cloudflare-worker/src/push.js` | Worker | Cron cada 15 min: envía avisos de 2 h sin pausa, hábitos, hidratación, cervical, energía y `"¿En qué estuviste?"` respetando Blindaje Nocturno. | `SRS-FR-M3-318`, `SRS-FR-M3-319` |
| **CU-22** | Sincronizar respaldo estático y publicar Pages | `.github/workflows/notion_sync.yml` | GitHub Actions, Notion | Extrae datos horarios con aislamiento de fallos, valida BOM/RAM, inyecta JSON y versión git en los HTML y publica en `gh-pages`. | `SRS-FR-M1-101` a `106`, `SRS-FR-M2-201` a `206` |

---

## Referencias

- Flujograma actualizado del sistema: [`Flujograma/Flujograma_AsistenteSabry_V3.pdf`](./Flujograma/Flujograma_AsistenteSabry_V3.pdf)
- Requisitos funcionales y no funcionales: [`SRS.md`](./SRS.md)
- Documento de requisitos del producto: [`PRD.md`](./PRD.md)
