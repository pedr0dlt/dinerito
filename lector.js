/* Lee los Excel aparte, en un proceso sin acceso a la app ni a tus datos: si un fichero viene dañado o con trampa, solo afecta a este proceso, que se cierra al terminar. */
importScripts("xlsx.js");
// Algunas apps guardan mal el tamaño de la hoja y se perderían filas o columnas: se calcula con las celdas que hay de verdad
function ajustaHoja(h) {
  const U = XLSX.utils; if (!h) return {}; let r = 0, c = 0, n = 0; for (const k of Object.keys(h)) if (/^[A-Z]{1,3}\d{1,7}$/.test(k)) { const x = U.decode_cell(k); n++; if (x.r > r) r = x.r; if (x.c > c) c = x.c; }
  if (n) h["!ref"] = U.encode_range({s: {r: 0, c: 0}, e: {r: Math.min(r, 199999), c: Math.min(c, 199)}}); return h;
}
onmessage = (e) => {
  try {
    const wb = XLSX.read(new Uint8Array(e.data), {type: "array"}); // sin cellDates: las fechas llegan como número y no dependen de la zona horaria
    postMessage({hojas: wb.SheetNames.slice(0, 50).map((n) => ({n: String(n), filas: XLSX.utils.sheet_to_json(ajustaHoja(wb.Sheets[n]), {header: 1, raw: true, defval: ""})}))});
  } catch { postMessage({error: 1}); }
};
