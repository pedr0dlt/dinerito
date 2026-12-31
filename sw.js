/* Guarda la app en el dispositivo para abrirla sin conexión. Solo toca los archivos de la propia app, nunca los datos. VER lo pone hacer.sh */
const VER = "261231-f445aa", CAJA = "gastos-" + VER, LISTA = ["./", "index.html", "tema.js", "almacen.js", "logica.js", "app.js", "excel.js", "xlsx.js", "manifest.webmanifest", "iconos/180.png", "iconos/192.png", "iconos/512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CAJA).then((c) => c.addAll(LISTA.map((u) => new Request(u, {cache: "reload"}))))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith("gastos-") && k !== CAJA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "ya") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CAJA).then(async (c) => (await c.match(e.request.mode === "navigate" ? "index.html" : e.request, {ignoreSearch: true})) || fetch(e.request)));
});
