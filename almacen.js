/* Guardado en el propio dispositivo (IndexedDB). Cada documento es un objeto; guardar mezcla los cambios y un valor null borra ese dato. Nada sale de aquí. */
const Almacen = (() => {
  "use strict";
  const esObj = (x) => x && typeof x === "object" && !Array.isArray(x); let bd = null;
  const mezcla = (a, b) => { const o = {...a}; for (const k in b) if (b[k] == null) delete o[k]; else o[k] = esObj(b[k]) ? mezcla(esObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
  const abre = () => new Promise((ok, no) => {
    const r = indexedDB.open("gastos", 1); r.onupgradeneeded = () => r.result.createObjectStore("docs");
    r.onsuccess = () => { bd = r.result; bd.onclose = bd.onversionchange = () => { try { bd.close(); } catch {} bd = null; }; ok(); }; r.onerror = () => no(r.error); r.onblocked = () => no(new Error("ocupado"));
  });
  // El iPhone puede cortar la conexión al dejar la app en segundo plano: se vuelve a abrir y se repite una vez
  async function con(modo, f) {
    for (let i = 0; ; i++) try {
      if (!bd) await abre();
      return await new Promise((ok, no) => { const t = bd.transaction("docs", modo, modo === "readwrite" ? {durability: "strict"} : {}); let v; f(t.objectStore("docs"), (x) => { v = x; }); t.oncomplete = () => ok(v); t.onerror = t.onabort = () => no(t.error || new Error("guardado")); });
    } catch (e) { bd = null; if (i || e?.name === "QuotaExceededError") throw e; }
  }
  return {
    abre,
    todo: () => con("readonly", (s, da) => { const o = {}; s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { o[c.key] = c.value; c.continue(); } else da(o); }; }),
    guarda: (d, p) => con("readwrite", (s) => { s.get(d).onsuccess = (e) => s.put(mezcla(e.target.result || {}, p), d); }),
    vacia: () => con("readwrite", (s) => { s.clear(); })
  };
})();
