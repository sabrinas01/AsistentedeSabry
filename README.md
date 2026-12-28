# 📋 AsistenteSabry

> **Plataforma personal de productividad, planificación y bienestar operativo conectada en tiempo real a Notion**, diseñada bajo una arquitectura híbrida serverless, seguridad por capas y gobernanza estricta de requisitos. *(Antes Notion Flow Auditor / NFA).*

---

## 🎯 Resumen del proyecto

**AsistenteSabry** es un caso de estudio integral de **Análisis Funcional, Arquitectura de Software y Product Engineering** llevado a producción. El proyecto resuelve la fragmentación operativa de gestionar múltiples bases de datos en Notion mediante una **Progressive Web App (PWA)** unificada de 14 módulos, capaz de operar tanto en **tiempo real** (con soporte offline y sincronización diferida) como mediante **respaldo estático automatizado**.

### Puntos clave

- **Arquitectura híbrida de costo cero en infraestructura:** combina **Cloudflare Workers + KV** (lectura/escritura en tiempo real) con **GitHub Actions + GitHub Pages** (respaldo estático horario e inmunidad ante caídas de la capa serverless).
- **Seguridad y privacidad por diseño:** cero credenciales sensibles expuestas en el cliente, autenticación combinada (**Google OAuth 2.0** + **PIN con PBKDF2-SHA256**), **Content Security Policy (CSP)** estricta, **CORS** segmentado por entorno y auditoría automatizada de dependencias.
- **Ingeniería de requisitos y trazabilidad real:** cada cambio funcional atraviesa un proceso formal de **Análisis Funcional → Diseño UX/UI previo (Google Stitch) → Especificación sincronizada (PRD/SRS) → Gate automático en CI/CD**.
- **Calidad verificable:** suite de pruebas multi-runtime (**Jest + jsdom** en frontend, **Pytest** en backend ETL y **Node test runner** en el Worker), monitoreo de RAM en ejecución y auditorías de rendimiento/accesibilidad con **Lighthouse**.

---

## 🛡️ Arquitectura Híbrida y Seguridad de la Información

El sistema separa estrictamente la capa de presentación estática del acceso a datos y secretos, garantizando que ningún token de Notion ni lógica privilegiada resida en el navegador.

```text
                ┌──────────────────────────────────────────────┐
                │   Frontend PWA (HTML5 + Tailwind + JS)       │
                │   Alojado en GitHub Pages (prod / develop)   │
                │   • Caché local + cola offline con reintento │
                │   • CSP estricta y sanitización de DOM       │
                └──────────────────────┬───────────────────────┘
                                       │
         ┌─────────────────────────────┴─────────────────────────────┐
         │ Tiempo real (API REST autenticada)                        │ Respaldo estático (cron horario)
         ▼                                                           ▼
┌─────────────────────────────────────┐               ┌─────────────────────────────────────┐
│  Cloudflare Worker + KV             │               │  GitHub Actions (CI/CD)             │
│  • Entornos aislados (dev / prod)   │               │  • extract_and_audit.py             │
│  • Google OAuth 2.0 (allowlist)     │               │  • Inyección JSON en frontends      │
│  • PIN 6 dígitos (PBKDF2-SHA256)    │               │  • Verificación BOM, RAM y Docs     │
│  • Web Push (VAPID / RFC 8291) 15m  │               └──────────────────┬──────────────────┘
└──────────────────┬──────────────────┘                                  │
                   └──────────────────────────┬──────────────────────────┘
                                              ▼
                                      ┌───────────────┐
                                      │   Notion API  │
                                      └───────────────┘
```

### Controles de Seguridad Implementados

| Capa | Control implementado |
|---|---|
| **Identidad y Acceso** | Autenticación mediante **Google Identity Services (OAuth 2.0)** restringida a una única cuenta autorizada en servidor (`ALLOWED_EMAIL`), combinada con un **PIN de 6 dígitos no trivial** hasheado con **PBKDF2-SHA256**. |
| **Protección de Sesión** | Bloqueo ante **3 intentos fallidos** de PIN, recuperación validada vía Google, expiración de sesión a las **24 horas** y registro de dispositivos activos en KV. |
| **Aislamiento de Secretos** | `NOTION_API_KEY`, `SESSION_SECRET` e IDs de bases de datos viven exclusivamente en **Cloudflare Secrets** y **GitHub Secrets**; nunca se incluyen en el código fuente ni en el bundle del cliente. |
| **Hardening Web y Red** | Cabeceras **CSP (`Content-Security-Policy`)** restrictivas en las vistas HTML, **CORS** limitado por entorno (`develop` vs `production`), validación de orígenes en el Worker y notificaciones **Web Push cifradas (VAPID + RFC 8291)**. |
| **Cadena de Suministro y Entorno** | Verificación automática de **BOM (Bill of Materials)** en CI, escaneo de vulnerabilidades con **`pip-audit`**, y normalización binaria de encoding (`UTF-8-SIG` / `UTF-16 LE-BE`) para evitar fugas o fallos por `.env` generados en Windows. |
| **Resiliencia y Privacidad** | Separación de entornos (`develop` y `production`) con KV namespaces independientes; ante fallos de red o de una base secundaria, el sistema aísla el error y conserva la disponibilidad del resto de los módulos. |

---

## 🔄 Proceso de Documentación de Cambios y Registro de Funcionalidades

Uno de los pilares del proyecto es que **ninguna funcionalidad pasa a código sin especificación previa ni se integra sin trazabilidad documental**. El ciclo completo combina análisis funcional, diseño previo y controles automáticos en GitHub Actions:

```text
[1. Análisis Funcional] ─▶ [2. Diseño en Stitch] ─▶ [3. Registro PRD/SRS/Notion] ─▶ [4. Código + Tests] ─▶ [5. Gate CI/CD]
  Preguntas de detalle,      Prototipo validado       Versión sincronizada           Implementación y       docs_sync_check.yml
  casos borde y BDD          sobre Design System      y matriz de trazabilidad       cobertura unitaria     bloquea PR si falta doc
```

### 1. Levantamiento Funcional y Criterios de Aceptación

- Cada nueva solicitud se aborda primero desde el rol de **Analista Funcional**: definición de flujos, estados, validaciones, casos borde, impacto en datos reales de Notion y **criterios de aceptación (BDD)**.
- Ante cualquier inconsistencia entre documentación, diseño o datos, el flujo se pausa hasta validar la definición de negocio.

### 2. Diseño y Documentación de Cambios en Google Stitch
Toda pantalla o flujo nuevo se diseña y valida primero en **Google Stitch** antes de pasar a código, respetando los tokens del sistema de diseño propio (*Obsidian Refined* en [`Documentacion/DESIGN.md`](Documentacion/DESIGN.md)) y editando siempre sobre la **última versión vigente** (sin bifurcar versiones anteriores).

Para garantizar trazabilidad entre diseño e implementación, cada creación o modificación en Stitch sigue obligatoriamente una **Regla Operativa de Trazabilidad en 3 pasos**:
1. **Nomenclatura canónica:** nombrar o actualizar la pantalla bajo el formato `[XX · Módulo · vX.XX] Nombre de pantalla` (agregando `(Mobile)` al final para vistas móviles).
2. **Mapa de Organización ([`Documentacion/STITCH_MAP.md`](Documentacion/STITCH_MAP.md)):** vincular la pantalla/artefacto de Stitch y su versión con los archivos, selectores e implementaciones reales en código.
3. **Historial de Modificaciones ([`Documentacion/HISTORIAL_MODIFICACIONES_STITCH.md`](Documentacion/HISTORIAL_MODIFICACIONES_STITCH.md)):** registrar cronológicamente la fecha, versión, pantalla(s) afectada(s), tipo de acción (`Creación`, `Modificación`, `Limpieza UX`, `Edición manual`, `Gobernanza`) y resumen del cambio.

### 3. Registro Versionado y Trazabilidad
Cada cambio con impacto funcional actualiza de forma coordinada:
- **[`Documentacion/PRD.md`](Documentacion/PRD.md):** alcance, visión, reglas de negocio e historial de versiones.
- **[`Documentacion/SRS.md`](Documentacion/SRS.md):** requisitos funcionales (`SRS-FR-*`), no funcionales (`SRS-NFR-*`) y tabla de control de cambios con numeración sincronizada con el PRD.
- **Gestión privada en Notion:** Historias de Usuario, catálogo versionado de Requisitos SRS y Matriz de Trazabilidad / Plan de Pruebas (con enlace directo al diseño aprobado).
- **Fuente de verdad ante conflictos:** si surge una discrepancia entre documentos y código, prevalece la verificación contra el comportamiento real implementado antes de corregir la documentación.

### 4. Registro y Gestión de Bugs (Defectos y Regresiones)
Los defectos detectados en operación, QA manual o pipelines de prueba siguen un circuito formal de cierre:
- **Análisis de causa raíz e impacto:** se identifica el origen del fallo (p. ej. aislamiento de fallos entre bases, errores de sincronización, encoding o lógica de cliente) y se documenta si existía un gap en la especificación.
- **Registro en SRS, PRD y Notion:** el defecto corregido queda asentado en el historial de [`Documentacion/SRS.md`](Documentacion/SRS.md) y [`Documentacion/PRD.md`](Documentacion/PRD.md) junto al requisito afectado (`SRS-FR-*` / `SRS-NFR-*`), y se refleja en la Matriz de Trazabilidad / Plan de Pruebas privado en Notion.
- **Test de regresión obligatorio:** toda corrección crítica incorpora un test automatizado (en `tests/` para Python/ETL, `tests/unit/` para Jest o `cloudflare-worker/tests/` para el Worker) para evitar recurrencias en futuros despliegues.

### 5. Versionado de Releases
- La versión visible en producción se obtiene dinámicamente desde los **tags anotados de Git** (`git describe --tags --abbrev=0`), evitando versiones hardcodeadas y desincronizaciones entre código y documentación.

### 6. Enforcement Automático en CI/CD
- El workflow [`.github/workflows/docs_sync_check.yml`](.github/workflows/docs_sync_check.yml) valida cada Pull Request hacia `main`: **si se modifican archivos funcionales sin actualizar `PRD.md` o `SRS.md` en el mismo PR, el check falla y bloquea la integración** (salvo cambios puramente internos de tooling/tests marcados explícitamente con `[skip-docs]`).

---

## 🧭 Ecosistema Funcional (14 Módulos)

La plataforma unifica la operación diaria en **14 vistas responsivas** conectadas por un shell transversal (*Somatic Shell*: sidebar colapsable, Command Palette `Ctrl + K`, centro de notificaciones `Ctrl + Shift + N` y Modo Focus):

| Dominio | Módulos incluidos | Capacidades principales |
|---|---|---|
| **Operación y Productividad** | **Inicio** (`inicio.html`), **Planificador** (`planificador.html`), **Agenda personal** (`agenda-personal.html`), **Recordatorios diarios** (`recordatorios-diarios.html`), **Recordatorios varios** (`recordatorios-varios.html`), **Proyectos** (`proyectos.html`) | Time Blocking en grilla 24h AM/PM de 15 min (`00:00–23:45`), bandeja rápida *2 MINUTOS*, asistente de voz (registro hasta 4 días atrás), resumen semanal con prioridades, auditoría de consistencia diaria, avisos Web Push y gestión de proyectos con tareas y subtareas. |
| **Bienestar y Desarrollo** | **Salud** (`salud.html`), **Gestión emocional** (`gestion-emocional.html`), **Hábitos y disciplina** (`habitos-y-disciplina.html`), **Desarrollo personal** (`desarrollo-personal.html`), **Relaciones y límites** (`relaciones-y-limites.html`) | Alertas tempranas de sobrecarga (< 70% de consistencia en ≥ 4 días), matriz anual de hábitos (52 semanas) y vista mensual, protocolo de pausa S.T.O.P., seguimiento de energía/ciclo/sueño, catálogo de ejercicios vinculado a sesiones y papelera segura de 30 días. |
| **Finanzas y Utilidades** | **Finanzas** (`finanzas.html`), **Ocio** (`ocio.html`), **Accesos directos** (`accesos-directos.html`) | Control de ingresos/egresos, presupuesto mensual por categoría, proyección de cuotas de tarjeta, catálogo de lectura/audiovisual con progreso y accesos directos dinámicos conectados a Notion con búsqueda en vivo. |

---

## 🛠️ Stack Tecnológico y Pipelines de Calidad

| Área | Tecnologías y Herramientas |
|---|---|
| **Frontend & PWA** | HTML5, Tailwind CSS v3 (build estático en `styles.css`), JavaScript Vanilla modular, Service Worker (`sw.js`), Web App Manifest (`manifest.json`). |
| **Backend Tiempo Real** | Cloudflare Workers, Cloudflare KV, Wrangler, Google Identity Services. |
| **Backend Respaldo / ETL** | Python 3.10+, Notion API, `requests`, `python-dotenv`, `psutil` (monitoreo de memoria en runtime). |
| **Testing Automatizado** | **Jest + jsdom** (lógica y DOM en frontend), **Pytest** (ETL, HTTP mocks, encoding y RAM), **Node test runner** (autenticación y endpoints del Worker). |
| **CI/CD & Gobernanza** | GitHub Actions (`notion_sync.yml`, `develop_sync.yml`, `docs_sync_check.yml`, `bom_and_ram_checks.yml`, `github_workflows_lighthouse.yml`), GitHub Pages. |

---

## 📑 Documentación Técnica en el Repositorio

| Artefacto | Propósito |
|---|---|
| [PRD (`Documentacion/PRD.md`)](Documentacion/PRD.md) | Visión del producto, arquitectura, reglas de negocio y alcance por módulo |
| [SRS (`Documentacion/SRS.md`)](Documentacion/SRS.md) | Requisitos funcionales/no funcionales (`SRS-FR-*` / `SRS-NFR-*`) e historial completo |
| [Sistema de Diseño (`Documentacion/DESIGN.md`)](Documentacion/DESIGN.md) | Tokens visuales, paleta, tipografía y lineamientos de interfaz |
| [Mapa Stitch (`Documentacion/STITCH_MAP.md`)](Documentacion/STITCH_MAP.md) | Índice de trazabilidad entre pantallas de Stitch y código |
| [Historial Stitch (`Documentacion/HISTORIAL_MODIFICACIONES_STITCH.md`)](Documentacion/HISTORIAL_MODIFICACIONES_STITCH.md) | Registro cronológico de cambios de diseño UI/UX |
| [Flujograma V3 — PDF (`Documentacion/Flujograma/Flujograma_AsistenteSabry_V3.pdf`)](Documentacion/Flujograma/Flujograma_AsistenteSabry_V3.pdf) | Versión actualizada en PDF (6 páginas vectoriales, A4 apaisado) |
| [Flujograma V3 — Mermaid (`Documentacion/Flujograma/FLUJOGRAMA_V3.md`)](Documentacion/Flujograma/FLUJOGRAMA_V3.md) | Fuente editable en Mermaid (acceso, tiempo real, respaldo CI/CD, Web Push y consistencia) |
| [Casos de Uso (`Documentacion/CASOS_DE_USO.md`)](Documentacion/CASOS_DE_USO.md) | Diagrama general y catálogo de casos de uso (`CU-01` a `CU-22`) trazados al SRS |
| [Flujogramas históricos (`Documentacion/Flujograma`)](Documentacion/Flujograma) | Diagramas PDF anteriores (`V1` y `V2`) |
| [Brandbook](Documentacion/Notion%20Flow%20Auditor%20Brandbook%20by%20Pomelli.pdf) | Identidad visual del producto |

---

## 👩‍💻 Autoría

Diseñado, especificado y desarrollado por **Sabrina Sanso** — *IT Functional Analyst* (**Sabri Studios**).
