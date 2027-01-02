// Service Worker de AsistenteSabry — habilita instalación como PWA y un caché mínimo de
// "app shell" para que el dashboard siga siendo usable (con el último dato
// sincronizado) si el celular pierde conexión. Ver Documentacion/SRS.md
// SRS-FR-M3-311 para el detalle de la estrategia de caché.
const CACHE_NAME = "asistentesabry-shell-v40";

const APP_SHELL = [
    "./",
    "./inicio.html",
    "./planificador.html",
    "./recordatorios-diarios.html",
    "./recordatorios-varios.html",
    "./agenda-personal.html",
    "./finanzas.html",
    "./salud.html",
    "./ocio.html",
    "./gestion-emocional.html",
    "./relaciones-y-limites.html",
    "./desarrollo-personal.html",
    "./habitos-y-disciplina.html",
    "./accesos-directos.html",
    "./proyectos.html",
    "./src/utils/somatic_shell.js",
    "./src/utils/agenda_calendario.js",
    "./src/utils/planificador_asistente_logic.js",
    "./src/utils/planificador_asistente.js",
    "./styles.css",
    "./manifest.json",
    "./grafica/logo 1-1 NF.png",
    "./grafica/icons/icon-192.png",
    "./grafica/icons/icon-512.png",
    "./grafica/icons/icon-maskable-512.png",
    "./grafica/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
    );
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", (event) => {
    const { request } = event;

    // Solo se intercepta same-origin GET; peticiones cross-origin (Google Fonts,
    // Notion API si alguna vez se llamara desde el cliente) siguen su curso normal.
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
        return;
    }

    // Documentos HTML y lógica JS (src/utils): network-first para que el HTML
    // nunca quede desfasado respecto a las funciones de src/utils/*.js.
    const urlPath = new URL(request.url).pathname;
    if (request.mode === "navigate" || request.destination === "document" || request.destination === "script" || urlPath.includes("/src/utils/")) {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    return response;
                })
                .catch(() => caches.match(request).then((cached) => cached || (request.mode === "navigate" ? caches.match("./inicio.html") : undefined)))
        );
        return;
    }

    // Assets estáticos (CSS/imágenes/manifest): cache-first con actualización en segundo plano.
    event.respondWith(
        caches.match(request).then((cached) => {
            const fetchPromise = fetch(request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    return response;
                })
                .catch(() => cached);
            return cached || fetchPromise;
        })
    );
});

// Web Push en segundo plano (Android PWA)
self.addEventListener("push", (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (_e) {
        data = { title: "AsistenteSabry", body: event.data ? event.data.text() : "Nueva notificación somática." };
    }
    const title = data.title || "AsistenteSabry";
    const options = {
        body: data.body || "Tocá para abrir el Centro de Notificaciones Somáticas.",
        icon: "./grafica/icons/icon-192.png",
        badge: "./grafica/icons/icon-192.png",
        tag: data.tag || "asistente-somatico",
        renotify: true,
        data: {
            url: data.url || "./inicio.html?abrir=notificaciones",
            cat: data.cat || "Biológicas",
        },
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || "./inicio.html?abrir=notificaciones";
    // El aviso del Planificador tiene que abrir el asistente aunque la app ya esté abierta.
    if (targetUrl.includes("abrir=asistente") && clients.openWindow) {
        event.waitUntil(clients.openWindow(targetUrl));
        return;
    }
    event.waitUntil(
        clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if ("focus" in client) {
                    client.postMessage({ type: "OPEN_SOMATIC_NOTIFS" });
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }
        })
    );
});
