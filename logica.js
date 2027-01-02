/* Campos del banco: bz: 1 si es un Bizum, quien: la otra persona, punt: 1/0 si el gasto es puntual (sin él, se decide solo), un: puede llevar varios ids separados por comas. */
/* Gastos · lógica pura (sin pantalla): leer ficheros, clasificar, casar apuntes y calcular.
   Fechas siempre como texto AAAA-MM-DD; las cuentas de días se hacen en UTC para que no dependan de la zona horaria.
   Movimiento: {id, f: fecha en que lo cobra el banco (null si es un apunte a mano), fc: fecha de compra, est: 1 si fc es estimada,
   imp: euros (negativo = gasto), c: concepto del banco, com: comercio, cat, o: "b" banco | "m" a mano, pago: "tarjeta"|"efectivo"|"bizum",
   per: cuántos erais, un: id del gasto al que se une este cobro, abs: id del movimiento del banco que ya recoge este apunte, nota, src, cta, del, inv: id del producto si es una inversión, uds: acciones o participaciones, pu: precio de cada una, cms: comisión,
   org: "plat" si se paga con saldo de la plataforma, "previa" si ya se tenía; sin org, sale de la cuenta del banco} */
(function (raiz, fabrica) { if (typeof module === "object" && module.exports) module.exports = fabrica(); else raiz.L = fabrica(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const GASTO = ["Casa", "Supermercado", "Restaurantes", "Comida a domicilio", "Transporte", "Luz, agua e internet", "Suscripciones", "Compras", "Salud y deporte", "Ocio y viajes", "Seguros", "Estudios", "Banco e impuestos", "Efectivo sin detallar", "Bizum enviado", "Otros"];
  const COBRO = ["Nómina", "Cobros por Bizum", "Otros ingresos"];
  const NEUTRO = ["Inversión", "Traspaso propio"]; // ni gasto ni ingreso: el dinero sigue siendo tuyo
  const CATS = [...GASTO, ...COBRO, ...NEUTRO];
  // Las categorías de fábrica se guardan por su nombre original; las del usuario, como "cg-…" (gasto) o "ci-…" (cobro). El nombre que se ve va aparte, así cambiarlo no toca ningún movimiento
  const CLAVES = ["Otros", "Efectivo sin detallar", "Bizum enviado", ...COBRO, ...NEUTRO]; // las asigna la app sola: no se pueden eliminar
  const esIng = (c) => COBRO.includes(c) || /^ci-/.test(c || ""), esCatGasto = (c) => !!c && !esIng(c) && !NEUTRO.includes(c);
  // Una categoría eliminada lleva a la que se eligió para sus movimientos
  function catDe(c, cs) { const v = new Set(); while (cs && cs[c] && cs[c].del) { if (v.has(c)) return esIng(c) ? "Otros ingresos" : "Otros"; v.add(c); c = cs[c].a || (esIng(c) ? "Otros ingresos" : "Otros"); } return c; }
  // Lista de categorías en uso de un tipo ("g" gasto, "i" cobro), en el orden del usuario o, si no lo ha puesto, en el que se pase
  function ordenCats(cats, t, base) {
    const cs = (cats && cats.c) || {}, l = [...base, ...Object.keys(cs).filter((c) => cs[c] && c.startsWith(`c${t}-`) && !base.includes(c))].filter((c) => !(cs[c] && cs[c].del)), o = ((cats && cats[t]) || []).filter((c, i, a) => l.includes(c) && a.indexOf(c) === i);
    return [...o, ...l.filter((c) => !o.includes(c))];
  }

  // ---------- texto, fechas y números ----------
  const clave = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const p2 = (n) => String(n).padStart(2, "0");
  const dn = (f) => { const [y, m, d] = f.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const nd = (n) => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
  const masDias = (f, n) => nd(dn(f) + n);
  const diasMes = (k) => { const [y, m] = k.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const masMeses = (f, n) => { const [y, m, d] = f.split("-").map(Number); const t = y * 12 + (m - 1) + n; const k = `${Math.floor(t / 12)}-${p2((t % 12) + 1)}`; return `${k}-${p2(Math.min(d || 1, diasMes(k)))}`; };
  const mesMas = (k, n) => masMeses(k + "-01", n).slice(0, 7);
  const valida = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= diasMes(`${y}-${p2(m)}`);
  function fecha(v) {
    if (typeof v === "number" && v > 30000 && v < 80000) return nd(Math.floor(v) - 25569); // número de serie de Excel
    const s = String(v ?? "").trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m && valida(+m[1], +m[2], +m[3])) return `${m[1]}-${p2(+m[2])}-${p2(+m[3])}`;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/);
    if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; if (valida(y, +m[2], +m[1])) return `${y}-${p2(+m[2])}-${p2(+m[1])}`; }
    return null;
  }
  function numero(v) {
    if (typeof v === "number") return v;
    let s = String(v ?? "").replace(/[\s\u00a0€]|eur/gi, "").replace(/\u2212/g, "-");
    if (!s) return NaN;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
    s = s.replace(/[()+-]/g, "");
    const c = s.lastIndexOf(","), p = s.lastIndexOf(".");
    if (c > -1 && p > -1) s = c > p ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else if (c > -1) s = s.replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return NaN;
    return (neg ? -1 : 1) * parseFloat(s);
  }
  // Identificador estable: el mismo movimiento da el mismo id en el Mac y en el iPhone
  function huella(t) { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); b ^= b >>> 13; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

  // ---------- Cuaderno 43 ----------
  function esN43(t) { return /^\s*11\d{18}/.test(t) && /^22/m.test(t); }
  function leerN43(texto) {
    const cuentas = []; let q = null, m = null;
    const f6 = (s) => fecha(`20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}`);
    const eur = (s) => parseInt(s, 10) / 100;
    for (const l of texto.split(/\r?\n/)) {
      const t = l.slice(0, 2);
      if (t === "11") { q = {ent: l.slice(2, 6), cta: l.slice(16, 20), desde: f6(l.slice(20, 26)), hasta: f6(l.slice(26, 32)), ini: (l[32] === "1" ? -1 : 1) * eur(l.slice(33, 47)), movs: [], fin: null}; cuentas.push(q); m = null; }
      else if (t === "22" && q) {
        const f = f6(l.slice(10, 16)); if (!f) continue;
        m = {f, fv: f6(l.slice(16, 22)), cod: l.slice(22, 24), cp: l.slice(24, 27), r2: l.slice(64, 80).trim(), imp: (l[27] === "1" ? -1 : 1) * eur(l.slice(28, 42)), ref: [l.slice(52, 64), l.slice(64, 80)].map((x) => x.trim()).filter((x) => x && !/^0+$/.test(x)).join(" "), partes: []};
        q.movs.push(m);
      } else if (t === "23" && m) m.partes.push(l.slice(4, 42), l.slice(42, 80));
      else if (t === "33" && q) { q.fin = (l[58] === "1" ? -1 : 1) * eur(l.slice(59, 73)); q.nDebe = +l.slice(20, 25); q.nHaber = +l.slice(39, 44); m = null; }
    }
    for (const c of cuentas) {
      for (const x of c.movs) { if (c.ent !== "2100") x.cp = ""; /* el concepto propio es de cada banco: esos códigos solo valen en CaixaBank */ Object.assign(x, interpreta(x)); if (x.c === "Movimiento" && x.ref) x.c = x.ref; delete x.partes; x.imp = r2(x.imp); x.cta = c.cta; x.src = "n43"; }
      c.movs = c.movs.filter((x) => x.imp);
      c.suma = r2(c.ini + c.movs.reduce((s, x) => s + x.imp, 0));
      c.cuadra = c.fin == null ? null : Math.abs(c.suma - c.fin) < 0.005;
    }
    return cuentas;
  }

  // Los conceptos llegan en trozos de 38 letras en el Cuaderno 43. De ahí salen el comercio,
  // la fecha real de la compra, si es un Bizum y con quién, y si el dinero va a otra cuenta propia
  const persona = (t) => t.toLowerCase().replace(/[;\s]+/g, " ").trim().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase());
  function interpreta(m) {
    const u = []; for (let i = 0; i < m.partes.length; i += 2) { const a = String(m.partes[i] || ""), b = String(m.partes[i + 1] || ""); if (a.length === 38 && /\S$/.test(a) && /^\S/.test(b)) u.push(a + b); else u.push(a, b); } // si el texto llena el primer trozo, sigue en el segundo
    const t = u.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean), o = {}; let c = [...t];
    const iF = t.findIndex((x) => /^fecha de operaci.n:/i.test(x)); if (iF >= 0) { const f = fecha((t[iF].match(/\d{1,2}-\d{1,2}-\d{4}/) || [])[0]); if (f) o.fr = f; c = c.filter((x) => x !== t[iF]); }
    const iM = t.findIndex((x) => /^\d{8}[A-Z]{3}$/.test(x)), marca = iM >= 0 ? t[iM + 1] || "" : ""; if (iM >= 0) c = c.filter((x) => x !== t[iM] && x !== marca);
    if (/tarjeta/i.test(marca)) o.tj = 1; if (/traspaso propio/i.test(marca)) o.propio = 1; if (/cajero/i.test(marca)) c = ["REINTEGRO CAJERO"];
    if (/^\d{12}$/.test(m.r2 || "") && m.cp === "002" && t.some((x) => x.includes(";"))) { // Bizum entre personas: el concepto lo escribe cada uno y no siempre pone "Bizum"
      const n = t.filter((x) => x.includes(";")), q = m.imp > 0 ? n[0] : n.at(-1), txt = t.filter((x) => !x.includes(";") && !/^(bizum de .*|sin( concepto)?)$/i.test(x)).join(" "); o.bz = 1; o.quien = persona(q);
      return {...o, c: [`BIZUM ${m.imp > 0 ? "DE" : "A"} ${o.quien}`, txt].filter(Boolean).join(" · ")};
    }
    if (m.cp === "002" || m.cp === "067") { const a = clave(t[0]), z = clave(t.at(-1)); if (t.length > 1 && a && a === z) o.propio = 1; else if (m.imp < 0 && m.cp === "002" && t.length > 1) c = [t.at(-1), ...t.slice(1, -1)]; } // en una transferencia enviada, el destinatario va al final
    if (m.cod === "03") c = [String(c[0] || "").replace(/^(CORE|COR1|B2B)(?=[A-Z])/, ""), ...c.slice(1).filter((x) => !/mandateid|transferid|\d{8,}/i.test(x))];
    if (/^nomina$|^sueldo\/salar/i.test(t.find((x) => /sueldo|nomina/i.test(x)) || "") || m.cp === "041") { o.nom = 1; c = ["NOMINA", c[0]]; }
    c = [...new Set(c)]; return {...o, c: c.filter(Boolean).join(" · ").slice(0, 160) || "Movimiento"};
  }
  // Excel de BBVA («Informe BBVA»): F.Valor, Fecha, Concepto, Movimiento, Importe, Divisa, Disponible y Observaciones. Las columnas se buscan por su nombre, no por su posición.
  // Según la operación, el comercio o la persona viene en una columna u otra: los textos que solo dicen el tipo («Pago con tarjeta») pasan al final
  const TIPO_BBVA = /^((pago|compra|cargo|operacion)( (con|de|en|por))?( tarjeta)?( (de )?(credito|debito))?|((abono|cargo|orden) )?((por|de) )?transferencias?( (recibida|realizada|enviada|emitida|inmediata|periodica))*|(adeudo|recibo|domiciliacion)( (a su cargo|domiciliado|de recibo))?|otros)$/;
  function leerBBVA(filas) {
    const i = filas.slice(0, 40).findIndex((f) => { const h = f.map(clave); return ["concepto", "movimiento", "importe", "disponible"].every((x) => h.includes(x)) && (h.includes("fecha") || h.includes("f valor") || h.includes("fecha valor")); }); if (i < 0) return null;
    const h = filas[i].map(clave), k = (n) => h.indexOf(n), iV = Math.max(k("f valor"), k("fecha valor")), iF = k("fecha") >= 0 ? k("fecha") : iV, movs = []; let malas = 0;
    const txt = (r, j) => j < 0 ? "" : String(r[j] ?? "").replace(/\b(?:[A-Z]{2})?\d[\dXx*]{9,}/g, " ").replace(/\s+/g, " ").trim(); // fuera números de tarjeta y de cuenta
    for (const r of filas.slice(i + 1)) {
      const f = fecha(r[iF]); if (!f) { if (r.some((x) => String(x ?? "").trim())) malas++; continue; }
      const imp = numero(r[k("importe")]), s = numero(r[k("disponible")]); if (!isFinite(imp)) { malas++; continue; } if (!imp) continue;
      const m = {f, fv: iV >= 0 ? fecha(r[iV]) : null, imp: r2(imp), saldo: isFinite(s) ? r2(s) : null, src: "xls", cta: ""};
      movs.push(Object.assign(m, textoBBVA([txt(r, k("concepto")), txt(r, k("movimiento")), txt(r, k("observaciones"))], imp)));
    }
    if (!movs.length) return null; const u = movs[0].f >= movs.at(-1).f ? movs[0] : movs.at(-1);
    return {bbva: 1, movs, malas, cuadra: cuadraSaldos(movs), fin: u.saldo, hasta: movs.reduce((a, m) => m.f > a ? m.f : a, ""), suma: null};
  }
  // Excel de la tarjeta prepago de BBVA: Fecha, Concepto, Movimiento, Importe y Divisa, sin saldo. tp: 1 = pagado con ella
  function leerPrepago(filas) {
    const i = filas.slice(0, 40).findIndex((f) => { const h = f.map(clave); return ["fecha", "concepto", "movimiento", "importe", "divisa"].every((x) => h.includes(x)) && !h.some((x) => /^(disponible|saldo|categoria)/.test(x)); }); if (i < 0) return null;
    const h = filas[i].map(clave), k = (n) => h.indexOf(n), movs = []; let malas = 0;
    const txt = (x) => String(x ?? "").replace(/\b(?:[A-Z]{2})?\d[\dXx*]{9,}/g, " ").replace(/\s+/g, " ").trim();
    for (const r of filas.slice(i + 1)) {
      const f = fecha(r[k("fecha")]), imp = numero(r[k("importe")]); if (!f || !isFinite(imp)) { if (r.some((x) => String(x ?? "").trim())) malas++; continue; } if (!imp) continue;
      const m = {f, fv: null, imp: r2(imp), saldo: null, src: "tarj", cta: "", tp: 1, ...textoBBVA([txt(r[k("concepto")]), txt(r[k("movimiento")]), ""], imp)}; if (!m.bz && !esRecarga(m)) m.tj = 1; movs.push(m);
    }
    return movs.length ? {bbva: 1, tp: 1, movs, malas, cuadra: null, fin: null, hasta: "", suma: null} : null;
  }
  // Histórico de la app anterior («Gestor de gastos»). Puede traer gastos e ingresos en hojas distintas y siempre en positivo: el signo sale del nombre de la hoja, del propio importe o, si no hay forma de saberlo (sg: 0), de la categoría
  const MESES = ["ene|jan", "feb", "mar", "abr|apr", "may", "jun", "jul", "ago|aug", "sep|set", "oct", "nov", "dic|dec"].map((m) => new RegExp(`^(${m})`));
  // Además de lo que entiende fecha(): números guardados como texto y meses con letra («31 dic 2026», «Dec 31, 2026»)
  function fechaLibre(v) {
    if (v instanceof Date) return isNaN(v) ? null : `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`;
    const s = String(v ?? "").trim(), x = fecha(v) || (/^\d{5}([.,]\d+)?$/.test(s) ? fecha(+s.replace(",", ".")) : null); if (x) return x;
    if (/^\d{10}$|^\d{13}$/.test(s)) return nd(Math.floor(+s / (s.length === 10 ? 86400 : 864e5)));
    const w = clave(s).split(" "), mes = MESES.findIndex((re) => w.some((z) => re.test(z))), y = w.find((z) => /^\d{4}$/.test(z)), d = w.find((z) => /^\d{1,2}$/.test(z)); return mes >= 0 && y && d && valida(+y, mes + 1, +d) ? `${y}-${p2(mes + 1)}-${p2(+d)}` : null;
  }
  const colsHist = (fila) => {
    const h = Array.from(fila, clave), b = (...rs) => { for (const r of rs) { const j = h.findIndex((x) => r.test(x)); if (j >= 0) return j; } return -1; };
    const c = {f: b(/^(fecha|date)/), cat: b(/^(categoria|category)/), cta: b(/^(cuenta|account)/), pre: b(/^(cantidad|importe|monto|suma|amount).*(predeterminad|default|principal)/), cu: b(/^(cantidad|importe|monto|suma|amount).*(cuenta|account)/), imp: b(/^(cantidad|importe|monto|suma|amount)$/), dp: b(/^(divisa|moneda).*(predeterminad|default|principal)/, /^default currency/, /^(divisa|moneda|currency)$/), dc: b(/^(divisa|moneda|currency).*(cuenta|account)/), com: b(/^(comentario|comment|nota|descripcion)/), eti: b(/^(etiqueta|tag)/)};
    return c.f >= 0 && c.cat >= 0 && (c.pre >= 0 || c.cu >= 0 || c.imp >= 0) ? c : null;
  };
  // Hoja de transferencias entre cuentas: Fecha y hora, Saliente, Entrante, Cantidad en divisa saliente, Divisa saliente, Cantidad en divisa entrante, Divisa entrante y Comentario
  const colsTras = (fila) => {
    const h = Array.from(fila, clave), b = (r) => h.findIndex((x) => r.test(x)), c = {f: b(/^(fecha|date)/), sal: b(/^(saliente|origen|outgoing|from)/), ent: b(/^(entrante|destino|incoming|to$)/), is: b(/^(cantidad|importe|amount).*(saliente|outgoing)/), ds: b(/^(divisa|moneda|currency).*(saliente|outgoing)/), ie: b(/^(cantidad|importe|amount).*(entrante|incoming)/), de: b(/^(divisa|moneda|currency).*(entrante|incoming)/), im: b(/^(cantidad|importe|amount)$/), com: b(/^(comentario|comment|nota)/)};
    return c.f >= 0 && c.sal >= 0 && c.ent >= 0 && (c.is >= 0 || c.ie >= 0 || c.im >= 0) ? c : null;
  };
  // Cómo es un dato sin enseñarlo: las letras pasan a «a» y las cifras a «9»
  const forma = (v) => v == null || v === "" ? "vacío" : typeof v === "number" ? "un número" : String(v).slice(0, 30).replace(/\d/g, "9").replace(/\p{L}/gu, "a");
  function leerHist(hojas) {
    const hist = [], tras = [], otras = []; let malas = 0, mf = null, mi = null;
    for (const {n, filas} of hojas) {
      let q = null; const j = filas.slice(0, 200).findIndex((f) => (q = colsTras(f)));
      if (j >= 0) {
        const t = (r, k) => k < 0 ? "" : String(r[k] ?? "").replace(/\s+/g, " ").trim(), eur = (x) => !x || /eur|€/i.test(x);
        for (const r of filas.slice(j + 1)) {
          if (!Array.from(r).some((x) => String(x ?? "").trim())) continue; const f = fechaLibre(r[q.f]), v = q.is >= 0 && eur(t(r, q.ds)) ? r[q.is] : q.ie >= 0 && eur(t(r, q.de)) ? r[q.ie] : q.im >= 0 ? r[q.im] : NaN, imp = Math.abs(numero(v));
          if (!f || !isFinite(imp)) { malas++; if (!f) mf ??= forma(r[q.f]); else mi ??= forma(v); continue; } if (imp) tras.push({f, hora: String(r[q.f]), sal: t(r, q.sal), ent: t(r, q.ent), imp: r2(imp), nota: t(r, q.com).slice(0, 120)});
        }
        continue;
      }
      let c = null; const i = filas.slice(0, 200).findIndex((f) => (c = colsHist(f))); if (i < 0) { if (filas.length > 1) otras.push(n); continue; }
      const t = (r, j) => j < 0 ? "" : String(r[j] ?? "").replace(/\s+/g, " ").trim(), eur = (x) => !x || /eur|€/i.test(x), l = [];
      for (const r of filas.slice(i + 1)) {
        if (!Array.from(r).some((x) => String(x ?? "").trim())) continue; const f = fechaLibre(r[c.f]), v = c.pre >= 0 && eur(t(r, c.dp)) ? r[c.pre] : c.cu >= 0 && eur(t(r, c.dc)) ? r[c.cu] : c.imp >= 0 ? r[c.imp] : NaN, imp = numero(v);
        if (!f || !isFinite(imp)) { malas++; if (!f) mf ??= forma(r[c.f]); else mi ??= v !== v ? `divisa ${t(r, c.dp) || t(r, c.dc)}` : forma(v); continue; } if (imp) l.push({f, hora: String(r[c.f]), cat: t(r, c.cat), cta: t(r, c.cta), imp: r2(imp), nota: [t(r, c.com), t(r, c.eti)].filter(Boolean).join(" · ").slice(0, 120)});
      }
      const neg = l.filter((x) => x.imp < 0).length, s = /gasto|expense/.test(clave(n)) ? -1 : /ingreso|income/.test(clave(n)) ? 1 : 0;
      for (const x of l) { if (s < 0 && neg <= l.length / 2) x.imp = -x.imp; x.sg = s || (neg ? Math.sign(x.imp) : 0); hist.push(x); }
    }
    if (!hist.length && !tras.length && malas) return {fallo: `Reconozco las columnas, pero no entiendo ${mf ? `las fechas. Tienen esta forma: ${mf}` : `los importes. Tienen esta forma: ${mi}`}`};
    return hist.length || tras.length ? {hist, tras, malas, otras, movs: [], cuadra: null, fin: null} : null;
  }
  // Para el mensaje de error: qué títulos tiene cada hoja, sin los textos que lleven cifras
  const titulos = (hojas) => hojas.slice(0, 5).map(({n, filas}, j) => { const f = filas.slice(0, 200).map((r) => Array.from(r, (x) => typeof x === "string" && x.trim() && !/\d/.test(x) ? x.trim().slice(0, 50) : "").filter(Boolean)).sort((a, b) => b.length - a.length)[0] || []; return `Hoja ${j + 1} (${filas.length} ${filas.length === 1 ? "fila" : "filas"}): ${f.slice(0, 14).join(" | ") || "sin títulos"}`; }).join(". ");
  const HCAT = [["Comida a domicilio", "domicilio|delivery"], ["Restaurantes", "restaurantes?|restauracion|cafes?|cafeterias?|bar|bares|cenas?|copas|comer fuera"], ["Supermercado", "supermercados?|comestibles|alimentacion|alimentos|comida|despensa"], ["Transporte", "transportes?|coche|gasolina|combustible|taxi|autobus|metro|parking|moto|vehiculos?"], ["Luz, agua e internet", "luz|agua|internet|facturas?|telefono|movil|suministros"], ["Casa", "casa|hogar|alquiler|hipoteca|vivienda"], ["Suscripciones", "suscripcion(es)?"], ["Salud y deporte", "salud|deportes?|gimnasio|gym|farmacia|medico|belleza|peluqueria"], ["Ocio y viajes", "ocio|viajes?|entretenimiento|vacaciones|fiestas?|salidas"], ["Seguros", "seguros?"], ["Estudios", "estudios|educacion|formacion|libros?"], ["Banco e impuestos", "banco|impuestos?|comision(es)?"], ["Compras", "compras?|ropa|regalos?|tecnologia|electronica"], ["Inversión", "inversion(es)?|ahorros?"]].map(([c, r]) => [c, new RegExp(`(^| )(${r})( |$)`)]);
  function catHist(nom, sg) {
    const k = clave(nom), nomi = /(^| )(nominas?|salarios?|sueldos?)( |$)/.test(k); if (sg > 0 || (!sg && (nomi || /(^| )(ingresos?|intereses|paga|dividendos)( |$)/.test(k)))) return nomi ? "Nómina" : /bizum/.test(k) ? "Cobros por Bizum" : "Otros ingresos";
    const r = HCAT.find(([, re]) => re.test(k)); return r ? r[0] : porRegla(nom) || "Otros";
  }
  function textoBBVA([con, mov, obs], imp) {
    const o = {}, todo = clave([con, mov, obs].join(" ")), tipo = (x) => TIPO_BBVA.test(clave(x));
    if (/(^| )bizum( |$)/.test(todo) && !/compra con bizum/.test(todo)) {
      const l = [con, mov, obs].filter(Boolean), re = /(?:enviado a|recibido de|bizum (?:de|a)|^(?:de|a))\s*:?\s+(.+)$/i, q = l.find((x) => re.test(x)), notas = l.filter((x) => x !== q).map((x) => x.replace(/\b(bizum|enviad[oa]|recibid[oa]|realizad[oa]|transferencia|sin concepto)\b\s*[:.]?/gi, " ").replace(/\s+/g, " ").trim()).filter((x) => clave(x));
      o.bz = 1; if (q) o.quien = persona(q.match(re)[1]);
      return {...o, c: [`BIZUM ${o.quien ? `${imp > 0 ? "DE" : "A"} ${o.quien}` : imp > 0 ? "RECIBIDO" : "ENVIADO"}`, ...new Set(notas)].join(" · ").slice(0, 160)};
    }
    if (/(^| )tarjeta( |$)/.test(todo) && !/cajero|reintegro|retirada|disposicion|liquidacion|cuota|comision/.test(todo) && !esRecarga({c: todo})) o.tj = 1;
    const l = [con, mov, o.tj && con && !tipo(con) ? "" : obs].filter((x) => clave(x)), claves = l.map(clave), sin = l.filter((x, j) => claves.indexOf(claves[j]) === j); // en una compra, Observaciones repite el comercio con la dirección
    return {...o, c: [...sin.filter((x) => !tipo(x)), ...sin.filter(tipo)].join(" · ").slice(0, 160) || "Movimiento"};
  }

  // ---------- Excel y CSV ----------
  function filasCSV(t) {
    const lin = t.replace(/^\ufeff/, ""), m = lin.split(/\r?\n/).slice(0, 15).join("\n");
    const sep = [";", "\t", ","].map((s) => [s, m.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const filas = []; let fila = [], cur = "", q = false;
    for (let i = 0; i < lin.length; i++) {
      const ch = lin[i];
      if (q) { if (ch === '"') { if (lin[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { fila.push(cur.trim()); cur = ""; }
      else if (ch === "\n") { fila.push(cur.replace(/\r$/, "").trim()); filas.push(fila); fila = []; cur = ""; }
      else cur += ch;
    }
    if (cur || fila.length) { fila.push(cur.trim()); filas.push(fila); }
    return filas.filter((f) => f.some(Boolean));
  }
  function leerFilas(filas) {
    const bb = leerBBVA(filas) || leerPrepago(filas); if (bb) return bb;
    for (let i = 0; i < Math.min(filas.length, 40); i++) {
      const h = filas[i].map(clave), b = (re) => h.findIndex((x) => re.test(x));
      const iV = b(/^(fecha|f|data) valor$|^value date$/);
      let iF = h.findIndex((x, j) => j !== iV && /^(fecha|f operacion|data|date|booking date)( |$)/.test(x)); if (iF < 0) iF = iV;
      let iI = b(/^(importe|cantidad|amount|import)( |$)/); const iD = b(/^(cargo|debe|gasto)s?( |$)/), iH = b(/^(abono|haber|ingreso)s?( |$)/);
      const iS = b(/^(saldo|balance|disponible)/);
      const iC = b(/^(movimiento|concepto|descripcion|detalle|operacion|description|partner name)( |$)/), iX = h.findIndex((x, j) => j !== iC && /^(mas datos|concepto|observaciones|beneficiario|comentario|referencia|movimiento)( |$)/.test(x));
      if (iF < 0 || iC < 0 || (iI < 0 && (iD < 0 || iH < 0))) continue;
      const movs = []; let malas = 0;
      for (const r of filas.slice(i + 1)) {
        const f = fecha(r[iF]); if (!f) { if (r.some((x) => String(x ?? "").trim())) malas++; continue; }
        const imp = iI >= 0 ? numero(r[iI]) : (numero(r[iH]) || 0) - Math.abs(numero(r[iD]) || 0);
        if (!isFinite(imp)) { malas++; continue; } if (!imp) continue;
        const s = iS >= 0 ? numero(r[iS]) : NaN;
        movs.push({f, fv: iV >= 0 ? fecha(r[iV]) : null, imp: r2(imp), c: [r[iC], iX >= 0 ? r[iX] : ""].map((x) => String(x ?? "").trim()).filter(Boolean).join(" · ").replace(/\s+/g, " ") || "Movimiento", saldo: isFinite(s) ? r2(s) : null, src: "otro", cta: ""});
      }
      if (movs.length) { const u = movs[0].f >= movs.at(-1).f ? movs[0] : movs.at(-1); return {movs, malas, cuadra: cuadraSaldos(movs), fin: u.saldo, hasta: movs.reduce((a, m) => m.f > a ? m.f : a, ""), suma: null}; }
    }
    return null;
  }
  // Con columna de saldo se comprueba que cada línea encaja con la siguiente (en cualquiera de los dos órdenes)
  function cuadraSaldos(ms) {
    if (ms.length < 2 || ms.some((m) => m.saldo == null)) return null;
    const ok = (a, b) => Math.abs(a.saldo + b.imp - b.saldo) < 0.011;
    return ms.slice(1).every((m, i) => ok(ms[i], m)) || ms.slice(1).every((m, i) => ok(m, ms[i]));
  }

  // ---------- comercio y categoría ----------
  const REGLAS = [
    ["Inversión", "myinvestor|indexa( capital)?|trade republic|degiro|etoro|xtb|scalable( capital)?|interactive brokers|finizens|inbestme|renta 4|binance|coinbase|bit2me|kraken|bitvavo|suscripcion (de )?fondos?|compra (de )?valores|plan de pensiones|fondos? de inversion"],
    ["Traspaso propio", "traspaso( propio| entre cuentas| a cuenta| a hucha)?|hucha"],
    ["Comida a domicilio", "glovo\\w*|just ?eat|uber ?eats|telepizza|dominos?( pizza)?"],
    ["Suscripciones", "netflix|spotify|hbo( max)?|max com|disney( plus)?|prime video|amazon prime|apple com bill|icloud|youtube|google one|google play|dazn|filmin|chatgpt|openai|claude|anthropic|adobe|canva|dropbox|audible|kindle|patreon|notion|github|microsoft 365|playstation plus|xbox game pass|twitch"],
    ["Compras", "media ?markt|amazon|amzn|aliexpress|zara|primark|mango|decathlon|ikea|el corte ingles|fnac|leroy merlin|shein|temu|pull (and )?bear|h m|bershka|stradivarius|massimo dutti|wallapop|vinted|pccomponentes|apple store|nike|uniqlo|lefties|sprinter|bricomart|obramat|tiger|normal"],
    ["Supermercado", "mercadona|carrefour|lidl|aldi|supermercados? dia|dia|eroski|alcampo|consum|hipercor|supercor|ahorra ?mas|ahorramas|bonpreu|caprabo|supermercados?|gadis|froiz|la despensa|bm|el arbol|fruteria|carniceria|panaderia"],
    ["Restaurantes", "restaurante|rest|bar|cafe|cafeteria|cerveceria|taberna|meson|asador|pizzeria|hamburgueseria|starbucks|mc ?donalds?|burger king|kfc|vips|foster\\w*|100 montaditos|goiko|five guys|taco bell|la surena|ginos|tgb|sushi|kebab|tapas|bodega|gastrobar|heladeria|rodilla|manolo bakes|honest greens"],
    ["Luz, agua e internet", "iberdrola|endesa|naturgy|holaluz|totalenergies|octopus energy|repsol electricidad|canal de isabel( ii)?|aguas|movistar|telefonica|vodafone|orange|digi|yoigo|masmovil|pepephone|lowi|simyo|o2|jazztel|finetwork"],
    ["Casa", "alquiler|hipoteca|comunidad( de)? propietarios|inmobiliaria|fianza"],
    ["Seguros", "seguros?|mapfre|mutua|linea directa|allianz|axa|generali|zurich|caser|reale|verti|segurcaixa|pelayo"],
    ["Transporte", "repsol|cepsa|moeve|bp|galp|shell|petronor|plenoil|ballenoil|petroprix|gasolinera|renfe|cabify|uber|bolt|metro( de)? madrid|crtm|emt|autobus(es)?|parking|aparcamiento|telpark|easypark|peaje|autopistas?|blablacar|ouigo|iryo|alsa|taxi|free ?now|itv|taller|acciona mobility|zity|bicimad|avanza"],
    ["Salud y deporte", "farmacia|clinica|dentista|dental|optica|hospital|sanitas|adeslas|asisa|dkv|gimnasio|gym|basic ?fit|mcfit|vivagym|altafit|fisioterapia|fisio|crossfit|padel|peluqueria|barberia"],
    ["Ocio y viajes", "booking|airbnb|ryanair|vueling|iberia|easyjet|air europa|hotel|hostal|cines?|yelmo|cinesa|kinepolis|ticketmaster|entradas|eventbrite|dice|fever|steam|playstation|nintendo|xbox|teatro|museo|discoteca|viajes|edreams"],
    ["Estudios", "unir|universidad|academia|colegio|udemy|coursera|libreria|matricula|casa del libro"],
    ["Banco e impuestos", "comision(es)?|mantenimiento|intereses|hacienda|agencia tributaria|aeat|seguridad social|tgss|ayuntamiento|multa|dgt|tasas?"]
  ].map(([c, r]) => [c, new RegExp(`(^| )(${r})( |$)`)]);
  // Cómo aparecen en la tarjeta algunos comercios, su nombre normal y su categoría
  const ALIAS = [["seitt", "Peaje radiales", "Transporte"], ["(plenergy|plenoil)", "Plenergy", "Transporte"], ["nyx ?airserv\\w*", "Aire y agua (gasolinera)", "Transporte"], ["bk ?\\d+", "Burger King", "Restaurantes"], ["dia ?\\d+", "Dia", "Supermercado"], ["carref(our)?", "Carrefour", "Supermercado"], ["condis", "Condis", "Supermercado"], ["(taxi )?(lic|licencia) ?\\d+", "Taxi", "Transporte"], ["taxi", "Taxi", "Transporte"], ["ubr|uber trip|pending uber", "Uber", "Transporte"], ["bolt( eu\\w*)?", "Bolt", "Transporte"], ["app crtm|crtm", "CRTM", "Transporte"], ["metro de madrid", "Metro de Madrid", "Transporte"], ["empresa municipal", "EMT Madrid", "Transporte"], ["easypark", "EasyPark", "Transporte"], ["motocard|motocicletas?|motocicle\\w*|moto|motos", null, "Transporte"], ["pegasus", "Pegasus Airlines", "Ocio y viajes"], ["trainline( com)?", "Trainline", "Ocio y viajes"], ["airalo", "Airalo", "Ocio y viajes"], ["revolut", "Revolut", "Otros"], ["playtomic( io)?", "Playtomic", "Salud y deporte"], ["gympass", "Wellhub", "Salud y deporte"], ["wellhub|welhub", null, "Salud y deporte"], ["escalada|barbers?|fcia", null, "Salud y deporte"], ["anthropic", "Claude", "Suscripciones"], ["ticketmaster", "Ticketmaster", "Ocio y viajes"], ["apple com bill", "Apple", "Suscripciones"], ["adidas\\w*", "Adidas", "Compras"], ["(world )?duty free", "Duty Free", "Compras"], ["ferreteria|estanco|bazar", null, "Compras"], ["\\w*mutua madrilena", "Mutua Madrileña", "Seguros"], ["ayto|ayuntamiento", null, "Banco e impuestos"], ["alimentac\\w*|alim|mini ?mar(ket)?", null, "Supermercado"], ["rte|tavern|burger|popeyes|crepes|churr\\w*|copas|cena|canas", null, "Restaurantes"], ["entradas?", null, "Ocio y viajes"]].map(([x, n, c]) => [new RegExp(`(^| )(${x})( |$)`), n, c]);
  const alias = (c) => { const k = clave(c); return ALIAS.find(([re]) => re.test(k)) || null; };
  const PLATS = [["Trade Republic", "trade republic"], ["MyInvestor", "myinvestor"], ["Indexa Capital", "indexa"], ["DEGIRO", "degiro"], ["eToro", "etoro"], ["XTB", "xtb"], ["Scalable Capital", "scalable"], ["Interactive Brokers", "interactive brokers"], ["Finizens", "finizens"], ["inbestMe", "inbestme"], ["Renta 4", "renta 4"], ["Binance", "binance"], ["Coinbase", "coinbase"], ["Bit2Me", "bit2me"], ["Kraken", "kraken"], ["Bitvavo", "bitvavo"], ["Revolut", "revolut"]];
  const plataforma = (t) => { const k = ` ${clave(t)} `, p = PLATS.find(([, x]) => k.includes(` ${x} `)); return p ? p[0] : null; };
  const idSaldo = (n) => "s-" + clave(n).replace(/ /g, "-");
  // A qué va una operación: su producto o, si es una transferencia a una plataforma conocida, el saldo de esa plataforma
  const destino = (m) => { if (m.inv) return m.inv; const p = plataforma(`${m.c || ""} ${m.com || ""}`); return p ? idSaldo(p) : null; };
  const esBizum = (m) => m.bz === 1 || (m.bz == null && /(^| )bizum( |$)/.test(clave(m.c)) && !/compra con bizum/.test(clave(m.c)));
  const esCompra = (m) => m.tj === 1 || m.cod === "12" || /(^| )(compra|tarjeta|tarj|tpv|tarjetas|contactless|apple pay)( |$)/.test(clave(m.c));
  function comercio(c) {
    let s = String(c || "").split(" · ").find((x) => /[a-záéíóúñ]{3}/i.test(x) && !/^(compra|pago|cargo|recibo|adeudo|bizum|transferencia|tarjeta)( \w+)?$/i.test(x.trim())) || String(c || "");
    s = s.replace(/^\s*(sumup|sq|tm|nyx|ubr|paypal|pp|izi|zettle|iz)\s*\*\s*/i, "").replace(/\b[\dx*•]{4,}\b|[*#]+/gi, " ").replace(/\b\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b/g, " ").replace(/\b\d{1,2}:\d{2}\b/g, " ");
    const pre = /^\s*(compra|pago|cargo|recibo|adeudo|domiciliaci[oó]n|operaci[oó]n|con|en|de|a|tarj\.?|tarjeta|tpv|contactless|apple pay|google pay)\b\.?\s*/i;
    for (let i = 0; i < 6 && pre.test(s); i++) s = s.replace(pre, "");
    s = s.replace(/\b(s\.?l\.?u?|s\.?a\.?u?|sociedad limitada)\.?(?=\s|$)/gi, " ").replace(/\.(com|es|net|eu)\b/gi, " ").replace(/\b\d{3,}\b/g, " ").replace(/\s+/g, " ").trim();
    s = s.split(" ").slice(0, 4).join(" ").replace(/[\s,.;:-]+$/, "");
    if (!/[a-záéíóúñ]/i.test(s)) s = String(c || "Movimiento").slice(0, 32);
    return s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|\s)([a-záéíóúñ])/g, (_, a, b) => a + b.toUpperCase()) : s;
  }
  const claveCom = (c) => clave(comercio(c)) || clave(c);
  function porRegla(t) { const k = clave(t); for (const [c, re] of REGLAS) if (re.test(k)) return c; return null; }
  // Devuelve {cat, com, duda}. duda = no hay regla: se pregunta al usuario
  function clasificar(m, aprendido) {
    const k = claveCom(m.c), al = alias(m.c), a = aprendido && aprendido[k], t = clave(m.c);
    if (a) return {cat: a.cat, com: a.com || comercio(m.c), duda: 0, inv: a.inv};
    if (m.nom) return {cat: "Nómina", com: "Nómina", duda: 0};
    if (m.propio && /verificacion/.test(t)) return {cat: "Traspaso propio", com: `Verificación ${plataforma(m.c) || "de cuenta"}`, duda: 0}; // céntimos de ida y vuelta para dar de alta la cuenta
    if (m.propio) return {cat: plataforma(m.c) ? "Inversión" : "Traspaso propio", com: plataforma(m.c) || "Traspaso propio", duda: 0};
    if (m.bz) { const x = m.c.split(" · ")[1] || "", y = x && ((alias(x) || [])[2] || porRegla(x)); return {cat: m.imp > 0 ? "Cobros por Bizum" : y && GASTO.includes(y) ? y : "Bizum enviado", com: m.quien || "Bizum", duda: 0}; }
    if (esBizum(m)) return {cat: m.imp > 0 ? "Cobros por Bizum" : porRegla(t.replace(/bizum/g, "")) || "Bizum enviado", com: nombreBizum(m.c), duda: 0};
    if (m.cod === "09") return {cat: "Inversión", com: comercio(m.c), duda: 0};
    if (m.imp > 0 && (m.cod === "15" || /(^| )(nomina|salario|sueldo|pension|beca)( |$)/.test(t))) return {cat: "Nómina", com: "Nómina", duda: 0};
    if (m.imp < 0 && (m.cod === "11" || /(^| )(cajero|reintegro|disposicion|retirada)( |$)/.test(t))) return {cat: "Efectivo sin detallar", com: "Cajero", duda: 0};
    if (al) return {cat: al[2], com: al[1] || comercio(m.c), duda: 0};
    const r = porRegla(t), com = comercio(m.c);
    if (r) return {cat: r, com, duda: 0};
    if (m.imp > 0) return {cat: "Otros ingresos", com, duda: 0};
    if (/(^| )(transferencia|transf)( |$)/.test(t) || m.cod === "04") return {cat: "Otros", com, duda: 0};
    return {cat: "Otros", com, duda: 1};
  }
  function nombreBizum(c) { const s = String(c).replace(/\b(bizum|enviado|recibido|envio|recepcion|de|a|transferencia|inmediata|pago|cobro)\b[:.]?/gi, " ").replace(/·/g, " ").replace(/\b[\dx*]{4,}\b/gi, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 4).join(" "); return s ? "Bizum · " + s.toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase()) : "Bizum"; }

  // ---------- fecha de compra ----------
  function ponFechaCompra(m, retraso) {
    m.fc = m.f; m.est = 0;
    if (m.fr) { const d = dn(m.f) - dn(m.fr); if (d >= 0 && d <= 40) m.fc = m.fr; return m; } // el banco dice el día exacto
    const enConcepto = String(m.c).match(/(?:^|\D)(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?!\d)/);
    if (m.imp < 0 && esCompra(m)) {
      if (enConcepto) { const y = enConcepto[3] ? (enConcepto[3].length === 2 ? 2000 + +enConcepto[3] : +enConcepto[3]) : +m.f.slice(0, 4); for (const yy of [y, y - 1]) if (valida(yy, +enConcepto[2], +enConcepto[1])) { const x = `${yy}-${p2(+enConcepto[2])}-${p2(+enConcepto[1])}`, d = dn(m.f) - dn(x); if (d >= 0 && d <= 10) { m.fc = x; return m; } } }
      if (m.fv && m.fv < m.f && dn(m.f) - dn(m.fv) <= 10) { m.fc = m.fv; return m; }
      if (retraso > 0) { m.fc = masDias(m.f, -retraso); m.est = 1; }
    }
    return m;
  }

  // ---------- importar: descarta repetidos y casa con los apuntes hechos a mano ----------
  // lotes = [[movs del fichero 1], [movs del fichero 2]…]; existentes = lista de movimientos guardados
  // cu: cuenta del movimiento; sin él es la principal. Cada cuenta se compara solo consigo misma
  const cuentaDe = (m) => m.cu || "principal", otraCu = (m) => (cuentaDe(m) === "principal" ? "" : "|" + m.cu) + (m.tp ? "|tp" : ""); // lo de la tarjeta prepago tampoco se compara con lo de la cuenta
  function preparar(lotes, existentes, op) {
    const rota = (m) => m.o === "b" && /^\d\d · \d{3}$/.test(m.c || ""), tirar = existentes.filter((m) => rota(m) && !m.del), banco = existentes.filter((m) => m.o === "b" && !rota(m)), nuevos = []; let repes = 0; // una versión anterior leía mal este Excel
    const kE = (m) => `${m.f}|${m.imp}|${clave(m.c)}|${m.cta || ""}${otraCu(m)}`, kS = (m) => `${m.f}|${m.imp}${otraCu(m)}`;
    for (const lote of lotes) {
      const src = lote[0]?.src, previos = [...banco, ...nuevos];
      const ex = new Map(), otra = new Map(), n = new Map();
      for (const m of previos) if (m.src === src) ex.set(kE(m), (ex.get(kE(m)) || 0) + 1); else otra.set(kS(m), (otra.get(kS(m)) || 0) + 1);
      for (const m of lote) {
        const k = kE(m), i = (n.get(k) || 0) + 1; n.set(k, i);
        if (i <= (ex.get(k) || 0)) { repes++; continue; }
        if (otra.get(kS(m)) > 0) { otra.set(kS(m), otra.get(kS(m)) - 1); repes++; continue; } // mismo día e importe, ya leído de otro formato
        const x = {id: "b" + huella(k + "|" + i), o: "b", f: m.f, imp: m.imp, c: m.c.slice(0, 160), src: m.src, cta: m.cta || ""};
        if (cuentaDe(m) !== "principal") x.cu = m.cu; if (m.tp) x.tp = 1;
        const rc = !(op.reglas || {})[claveCom(m.c)] && recargaSola(m), cl = rc ? {cat: "Traspaso propio", com: "Recarga de la tarjeta prepago"} : clasificar(m, op.reglas); if (rc) x.rc = 1; x.cat = cl.cat; x.com = cl.com; if (cl.duda) x.duda = 1; if (cl.inv) x.inv = cl.inv;
        ponFechaCompra(Object.assign(x, {fv: m.fv, cod: m.cod, fr: m.fr, tj: m.tj}), op.retraso); for (const z of ["fv", "cod", "fr", "tj"]) delete x[z];
        if (m.bz) { x.bz = 1; x.quien = m.quien; } else if (m.src === "xls" || m.cp) x.bz = 0;
        nuevos.push(x);
      }
    }
    const casados = casar(nuevos, existentes), tr = traspasos(nuevos, banco);
    return {nuevos, repes, tirar, casados, traspasos: tr, ...cruzaHist(op.hist || [], nuevos, banco, existentes, new Set(tr.filter((t) => t.seguro).flatMap((t) => [t.s.id, t.e.id])))};
  }
  // Una recarga se reconoce aunque falte el otro fichero: en la tarjeta, por ser dinero que entra; en la cuenta, si lo dice claramente
  const recargaSola = (m) => { const t = ` ${clave(m.c)} `; return m.tp ? !m.bz && / (recargas?|cargas?|descargas?|traspasos?|transferencias?|abono|ingreso) /.test(t) && !/ (compra|devolucion) /.test(t) : !m.bz && / (recargas?|cargas?|descargas?) /.test(t) && / (tarjetas?|prepago|monedero) /.test(t) && !/ (compra|movil|telefono|telefonica|movistar|vodafone|orange|lebara|transporte|metro|bono) /.test(t); };
  // Cruza el histórico de la app anterior con el banco: mismo importe y fecha cercana es el mismo pago. Manda el banco y el histórico le pone categoría y nota
  // hp: parejas [histórico, banco]; hn: los que solo están en el histórico. dud: 1 si el banco ya cubre ese día, porque entonces puede ser el mismo pago con otro importe
  function cruzaHist(hist, nuevos, banco, existentes, fuera) {
    const n = new Map(), ids = new Set(existentes.map((m) => m.id)), hx = new Set(banco.map((m) => m.hx).filter(Boolean)), l = []; let hrep = 0;
    for (const m of hist) { const k = m.hk, i = (n.get(k) || 0) + 1; n.set(k, i); const id = "h" + huella(k + "|" + i); if (ids.has(id) || hx.has(id)) hrep++; else l.push({...m, id}); }
    const nv = new Set(nuevos), libres = (b) => !b.del && !b.hx && !b.ap && !fuera.has(b.id) && !b.tr && !b.rc, por = new Map(), pos = [], c = (x) => cuentaDe(x) + Math.round(x.imp * 100);
    for (const b of [...nuevos, ...banco]) if (libres(b)) { const k = c(b); if (!por.has(k)) por.set(k, []); por.get(k).push(b); }
    const viejos = existentes.filter((m) => m.h && !m.abs && !m.del);
    for (const m of [...l, ...viejos]) if (m.pago !== "efectivo" && !m.org) for (const b of por.get(c(m)) || []) {
      if (m.fc && !nv.has(b)) continue; const pt = aPlat(m); if (pt ? b.tp || esCompra(b) || b.bz : b.cat === "Traspaso propio") continue; const d = dn(b.f) - dn(m.fc || m.f); if (d < -2 || d > 6) continue;
      const t = clave(b.c), dice = clave(`${m.com} ${m.nota || ""}`).split(" ").some((w) => w.length > 3 && t.includes(w)); pos.push({m, b, p: Math.abs(d) + (d < 0 ? 0.5 : 0) - (dice ? 2 : 0) - (pt === (b.cat === "Inversión") ? 1 : 0)});
    }
    const ya = new Set(), hp = []; for (const x of pos.sort((a, b) => a.p - b.p)) if (!ya.has(x.m.id) && !ya.has(x.b.id)) { ya.add(x.m.id); ya.add(x.b.id); hp.push([x.m, x.b]); }
    const rango = (cu, tp) => { const f = [...nuevos, ...banco].filter((b) => !b.del && cuentaDe(b) === cu && !!b.tp === tp).map((b) => b.f).sort(); return f.length ? [f[0], f.at(-1)] : null; }, rs = {};
    const cubre = (m) => { const cu = cuentaDe(m), [a, t] = rs[cu] ||= [rango(cu, false), rango(cu, true)], en = (r) => m.f >= r[0] && m.f <= r[1]; return !!a && en(a) && (!t || en(t)); };
    return {hp, hrep, hn: l.filter((m) => !ya.has(m.id)).map((m) => ({...m, dud: m.pago !== "efectivo" && !m.org && cubre(m) ? 1 : 0}))};
  }
  const aPlat = (m) => m.cat === "Inversión" && /^s-/.test(m.inv || ""); // dinero que va o viene de una plataforma
  // Lo que el histórico aporta a un movimiento del banco. Si ya estaba guardado, solo se cambia la categoría cuando no tenía una clara
  function deHist(m, b, nuevo) {
    if (aPlat(m)) return {hx: m.id, ...(b.inv ? {} : {cat: "Inversión", inv: m.inv, com: m.com, duda: null}), ...((m.notaB || m.nota) && !b.nota ? {nota: m.notaB || m.nota} : {})}; // si ya lo habías asignado a una inversión, se respeta
    const p = {hx: m.id}, flojo = b.duda || ["Otros", "Bizum enviado", "Otros ingresos"].includes(b.cat), d = dn(b.f) - dn(m.fc || m.f);
    if (m.cat !== b.cat && !NEUTRO.includes(b.cat) && (m.cat === "Otros" || m.cat === "Otros ingresos" ? false : b.imp > 0 ? flojo : nuevo || flojo)) p.cat = m.cat;
    if (p.cat || m.cat === "Otros") p.duda = null; if ((m.notaB || m.nota) && !b.nota) p.nota = m.notaB || m.nota; if (nuevo && d > 0) { p.fc = m.fc || m.f; p.est = 0; } return p;
  }
  // Comercios que en el histórico tenían siempre la misma categoría: se recuerda para los próximos ficheros
  function reglasHist(hp, reglas) {
    const g = new Map(), o = {}; for (const [m, b] of hp) if (b.imp < 0 && !b.bz && !esBizum(b) && m.cat !== "Otros" && esGasto(m) && !/(^| )(transferencia|transf|traspaso|cajero|reintegro|retirada)( |$)/.test(clave(b.c))) { const k = claveCom(b.c); if (!g.has(k)) g.set(k, {com: b.com, s: new Set()}); g.get(k).s.add(m.cat); }
    for (const [k, {com, s}] of g) if (k && s.size === 1 && !(reglas || {})[k]) o[k] = {cat: [...s][0], com}; return o;
  }
  // Traspasos entre cuentas propias: sale de una y entra lo mismo en otra, con tres días de margen. Si los dos textos hablan de una transferencia es seguro; si solo uno, se pregunta
  // Recargar o vaciar la tarjeta prepago: habla de una tarjeta, pero no es una compra
  const esRecarga = (m) => { const t = ` ${clave(m.c)} `; return / (recargas?|cargas?|descargas?|traspasos?|transferencias?|abono|ingreso|devolucion saldo) /.test(t) && / (tarjetas?|prepago|monedero) /.test(t) && !/ compra /.test(t); };
  function traspasos(nuevos, banco) {
    const dice = (m) => m.cat === "Traspaso propio" || esRecarga(m) || /(^| )(transferencias?|transf|traspasos?|recarga|top up|deposito|envio|ingreso)( |$)/.test(clave(m.c));
    const vale = (m) => !m.del && !m.tr && !m.ap && !m.un && !m.per && !esBizum(m) && (!esCompra(m) || esRecarga(m)) && (["Otros", "Otros ingresos", "Traspaso propio"].includes(m.cat) || (m.cat === "Inversión" && !m.inv && !m.uds)) && /* si la plataforma es también una cuenta tuya, es un traspaso */ !/(^| )(nomina|recibo|adeudo|cajero|reintegro|retirada)( |$)/.test(clave(m.c));
    const nv = new Set(nuevos.map((m) => m.id)), l = [...nuevos, ...banco].filter(vale), pos = [];
    for (const s of l) if (s.imp < 0) for (const e of l) if (e.imp > 0 && Math.abs(s.imp + e.imp) < 0.005 && (cuentaDe(s) !== cuentaDe(e) || !s.tp !== !e.tp) && (nv.has(s.id) || nv.has(e.id))) {
      const d = Math.abs(dn(e.f) - dn(s.f)), n = +dice(s) + +dice(e), tp = !s.tp !== !e.tp, si = n === 2 || (tp && n === 1); if (d <= 3 && (n || tp)) pos.push({s, e, seguro: si, p: d + (si ? 0 : 10)}); // entre la cuenta y su tarjeta basta con que lo diga uno
    }
    const ya = new Set(), out = []; for (const x of pos.sort((a, b) => a.p - b.p || a.s.f.localeCompare(b.s.f))) if (!ya.has(x.s.id) && !ya.has(x.e.id)) { ya.add(x.s.id); ya.add(x.e.id); out.push(x); }
    return out.sort((a, b) => b.s.f.localeCompare(a.s.f));
  }
  // Saldo de hoy: el último que se conoce más lo que se ha movido después. Lo pagado con la tarjeta prepago ya salió de la cuenta al recargarla
  // m.pl: gasto o cobro hecho con el saldo de una plataforma («s-…»). Cuenta como gasto o ingreso, pero no pasa por el banco
  const delBanco = (m) => m.pago !== "efectivo" && !m.pl && !m.org && !m.tp && !m.h;
  // Lo apuntado a mano después de conocer el saldo y que el banco aún no ha traído también cuenta, aunque sea del mismo día
  const posterior = (m, s) => (m.f || m.fc) > s.f || (m.o === "m" && !m.f && m.t > (s.t || 0) && dn(s.f) - dn(m.fc) <= 9);
  function saldoCuenta(v, cu, s, hoy) { return !s || s.imp == null ? null : r2(s.imp + v.filter((m) => cuentaDe(m) === cu && delBanco(m) && posterior(m, s) && (m.f || m.fc) <= hoy).reduce((a, m) => a + m.imp, 0)); }
  // Un apunte a mano y un cargo del banco son lo mismo si coinciden en importe y el banco lo cobra entre 1 día antes y 9 después
  function casar(nuevos, existentes) {
    const libres = existentes.filter((m) => m.o === "m" && !m.h && !m.abs && !m.del && m.pago !== "efectivo" && !m.org && !m.pl), pares = [];
    for (const b of [...nuevos].sort((x, y) => x.f.localeCompare(y.f))) {
      let mejor = null, dm = 99;
      for (const m of libres) if (!m._u && Math.abs(m.imp - b.imp) < 0.005) {
        const d = dn(b.f) - dn(m.fc); if (d < -1 || d > 9) continue; if (m.cu && cuentaDe(m) !== cuentaDe(b)) continue;
        const otro = (m.pago === "bizum") !== esBizum(b); if (otro && m.pago !== "cuenta") continue; // «cuenta»: no se ha dicho si fue Bizum o tarjeta, así que vale con cualquiera
        const p = (otro ? 2 : 0) + Math.abs(d - (esBizum(b) ? 0 : 2)) - (clave(b.c).includes(clave(m.com).split(" ")[0] || "¬") ? 3 : 0);
        if (p < dm) { dm = p; mejor = m; }
      }
      if (mejor) { mejor._u = 1; pares.push([mejor, b]); Object.assign(b, {fc: mejor.fc, est: 0, cat: mejor.cat, ap: mejor.id}, mejor.com ? {com: mejor.com} : {}, mejor.per ? {per: mejor.per} : {}, mejor.nota ? {nota: mejor.nota} : {}, mejor.un ? {un: mejor.un} : {}, mejor.inv ? {inv: mejor.inv} : {}, mejor.uds ? {uds: mejor.uds, pu: mejor.pu, cms: mejor.cms || null} : {}); delete b.duda; }
    }
    libres.forEach((m) => delete m._u);
    return pares;
  }

  // ---------- cálculos ----------
  // Une apuntes con su cargo, resta los cobros unidos y devuelve la lista que se enseña
  function vista(todos) {
    const por = new Map(todos.filter((m) => !m.del).map((m) => [m.id, m]));
    const dest = (id) => { const m = por.get(id); return m && m.abs && por.has(m.abs) ? m.abs : id; };
    const out = [];
    for (const m of por.values()) if (!(m.abs && por.has(m.abs))) out.push(Object.assign({}, m, {uns: m.un ? String(m.un).split(",").map(dest) : [], un: null, k: m.fc.slice(0, 7), unidos: [], neto: m.imp, usado: 0}));
    const v = new Map(out.map((m) => [m.id, m]));
    for (const m of [...out].sort((a, b) => a.fc.localeCompare(b.fc) || a.id.localeCompare(b.id))) if (m.uns.length && m.imp > 0) {
      m.uns = m.uns.filter((id) => v.get(id)?.imp < 0); m.un = m.uns[0] || null;
      for (const id of m.uns) { const g = v.get(id), u = Math.min(m.neto, r2(-g.neto)); g.neto = r2(g.neto + u); g.unidos.push(m.id); m.usado = r2(m.usado + u); m.neto = r2(m.neto - u); } // si sobra, el resto sigue siendo cobro
    }
    return out.sort((a, b) => b.fc.localeCompare(a.fc) || a.id.localeCompare(b.id));
  }
  const esGasto = (m) => esCatGasto(m.cat), esNeutro = (m) => NEUTRO.includes(m.cat);
  function resumen(v, k) {
    const ms = v.filter((m) => m.k === k), cat = {}; let nomina = 0, bizum = 0, otros = 0, saca = 0, cash = 0;
    for (const m of ms) {
      if (esNeutro(m)) continue;
      if (m.imp > 0 && !esGasto(m)) { if (m.cat === "Nómina") nomina += m.neto; else if (m.cat === "Cobros por Bizum") bizum += m.neto; else otros += m.neto; continue; }
      if (m.imp > 0 && m.un) { cat[m.cat] = (cat[m.cat] || 0) - m.neto; continue; }
      if (m.cat === "Efectivo sin detallar") { saca -= m.neto; continue; }
      if (m.pago === "efectivo") cash -= m.neto;
      cat[m.cat] = (cat[m.cat] || 0) - m.neto; // una devolución (positiva) resta en su categoría
    }
    if (saca - cash > 0.004) cat["Efectivo sin detallar"] = saca - cash; // lo apuntado en efectivo ya está en su categoría
    for (const c in cat) cat[c] = r2(cat[c]);
    const gas = r2(Object.values(cat).reduce((a, b) => a + b, 0)), ing = r2(nomina + bizum + otros);
    return {k, ms, cat, gas, ing, nomina: r2(nomina), bizum: r2(bizum), otros: r2(otros), aho: r2(ing - gas)};
  }

  // Gastos que se repiten, con su periodo real: un pago anual no se multiplica por 12
  const PER = [[1, 24, 38], [2, 54, 68], [3, 84, 100], [6, 170, 195], [12, 350, 380]];
  const VARIABLE = ["Casa", "Luz, agua e internet", "Seguros"];
  function fijos(v, marcas, hoy) {
    const g = new Map(); marcas = marcas || {}; const ult = v.reduce((a, m) => m.o === "b" && m.f > a ? m.f : a, ""), tope = hoy && ult && ult < hoy ? ult : hoy; // sin fichero nuevo, un pago no se da por terminado
    for (const m of v) if (m.imp < 0 && esGasto(m) && !["Efectivo sin detallar", "Bizum enviado"].includes(m.cat)) { const k = clave(m.com); if (!g.has(k)) g.set(k, []); g.get(k).push(m); }
    const out = [];
    for (const [k, ms] of g) {
      const marca = marcas[k]; if (marca && marca.no) continue;
      ms.sort((a, b) => (a.f || a.fc).localeCompare(b.f || b.fc));
      const grupos = [];
      if (marca && marca.per) grupos.push(ms);
      else if (VARIABLE.includes(ms[0].cat)) grupos.push(ms);
      else for (const m of ms) { const s = grupos.find((x) => Math.abs(x.at(-1).imp - m.imp) <= Math.max(0.5, -m.imp * 0.22) && dn(m.f || m.fc) - dn(x.at(-1).f || x.at(-1).fc) > 20); if (s) s.push(m); else grupos.push([m]); }
      grupos.forEach((x, i) => {
        const F = x.map((m) => dn(m.f || m.fc)), gaps = F.slice(1).map((d, j) => d - F[j]);
        let per = marca && marca.per; const visto = gaps.length && PER.find(([, a, b]) => gaps.every((z) => z >= a && z <= b));
        if (!per && visto) { const vs = x.map((m) => -m.imp); if (!["Suscripciones", ...VARIABLE, "Salud y deporte", "Banco e impuestos", "Estudios"].includes(x[0].cat) && (x.length < 3 || grupos.length > 1)) return; /* el súper o un bar no son un recibo aunque dos compras se parezcan */ if (visto[0] > 1 && x.length < 3 && ![...VARIABLE, "Suscripciones"].includes(x[0].cat)) return; if (VARIABLE.includes(x[0].cat) && Math.max(...vs) > Math.min(...vs) * 3) return; per = visto[0]; }
        const u = x.at(-1), a = x.length > 1 ? x.at(-2) : null, uf = u.f || u.fc;
        if (!per) { if (x.length === 1 && ms.length === 1 && ["Suscripciones", "Seguros"].includes(u.cat)) out.push({k, id: k, com: u.com, cat: u.cat, imp: -u.imp, per: 0, uf, anual: 0}); return; }
        let px = masMeses(uf, per); const vivo = !hoy || dn(tope) - dn(px) <= 12;
        if (!vivo && !(marca && marca.per)) return;
        while (hoy && dn(hoy) - dn(px) > 12) px = masMeses(px, per);
        const pv = x.slice(-4, -1).map((m) => -m.imp), igual = pv.every((z) => Math.abs(z - pv[0]) < 0.01); // en luz y agua solo es subida si antes era una tarifa plana
        const dev = x.some((m) => m.unidos && m.unidos.length && -m.neto <= -m.imp * 0.05) ? 1 : 0; // otra persona te lo paga
        const d = pv.length ? r2(-u.imp - Math.min(...pv)) : 0;
        out.push({k, id: k + (i ? "#" + i : ""), com: u.com, cat: u.cat, imp: -u.imp, ant: a ? -a.imp : null, per, uf, px, dev, anual: r2(-u.imp * 12 / per), sube: a && d >= 0.3 && d > -a.imp * 0.02 && (u.cat !== "Luz, agua e internet" || (igual && pv.length > 1)) ? d : 0});
      });
    }
    // Los que has puesto tú y aún no tienen pagos con ese nombre. Si aparece uno parecido en su fecha, se da por pagado y pasa al siguiente
    for (const [k, x] of Object.entries(marcas)) if (x && x.man && !x.no && x.per && x.f && !out.some((o) => o.k === k && o.per)) {
      const ps = k.split(" ").filter((w) => w.length > 3), pago = (f) => v.some((m) => m.imp < 0 && esGasto(m) && Math.abs(dn(m.fc) - dn(f)) <= 10 && (clave(m.com) === k || (ps.length && ps.every((w) => clave(m.com).includes(w))) || (m.cat === x.cat && Math.abs(-m.imp - x.imp) <= Math.max(0.5, x.imp * 0.03))));
      let n = 0; for (let px = x.f; hoy && n < 600; px = masMeses(x.f, x.per * n)) { if (!pago(px) && dn(hoy) - dn(px) <= 12) break; n++; }
      const i = out.findIndex((o) => o.k === k); if (i >= 0) out.splice(i, 1); out.push({k, id: k, com: x.com, cat: x.cat || "Otros", imp: x.imp, ant: null, per: x.per, uf: null, px: masMeses(x.f, x.per * n), dev: 0, anual: r2(x.imp * 12 / x.per), sube: 0, man: 1});
    }
    return out.sort((a, b) => b.anual - a.anual || b.imp - a.imp);
  }
  // Pagos que podrían ser fijos aunque no cumplan todo lo que se exige para darlos por hechos: se proponen y decides tú
  function posiblesFijos(v, marcas, hoy, fx) {
    const g = new Map(), ya = new Set(fx.map((x) => x.k)), out = []; marcas = marcas || {};
    for (const m of v) if (m.imp < 0 && esGasto(m) && m.pago !== "efectivo" && !m.bz && !["Efectivo sin detallar", "Bizum enviado"].includes(m.cat)) { const k = clave(m.com); if (!g.has(k)) g.set(k, []); g.get(k).push(m); }
    for (const [k, ms] of g) {
      if (!k || ya.has(k) || marcas[k] || ms.length < 2) continue; ms.sort((a, b) => a.fc.localeCompare(b.fc)); const F = ms.map((m) => dn(m.fc)), vs = ms.map((m) => -m.imp), u = ms.at(-1);
      if (new Set(ms.map((m) => m.k || m.fc.slice(0, 7))).size < ms.length * 0.8 || Math.max(...vs) > Math.min(...vs) * (VARIABLE.includes(u.cat) ? 3 : 1.5)) continue;
      const gaps = F.slice(1).map((d, i) => d - F[i]).sort((a, b) => a - b), md = gaps[gaps.length >> 1], p = PER.find(([n]) => Math.abs(md - n * 30.44) <= 5 + n * 3); if (!p || dn(hoy) - F.at(-1) > p[0] * 31 + 45) continue;
      if (gaps.filter((z) => Math.abs(z - Math.max(1, Math.round(z / (p[0] * 30.44))) * p[0] * 30.44) <= 5 + p[0] * 3).length < gaps.length * 0.7) continue;
      out.push({k, com: u.com, cat: u.cat, imp: -u.imp, per: p[0], n: ms.length, uf: u.fc});
    }
    return out.sort((a, b) => b.imp * b.n - a.imp * a.n).slice(0, 12);
  }
  // Cargos fijos que faltan por llegar entre dos fechas
  function proximos(fx, desde, hasta) {
    const out = [];
    for (const x of fx) if (x.per) for (let d = x.px, i = 0; d <= hasta && i < 24; d = masMeses(d, x.per), i++) if (d >= desde) out.push({f: d, com: x.com, imp: x.imp, id: x.id}); else if (i === 0 && dn(desde) - dn(d) <= 12) out.push({f: desde, com: x.com, imp: x.imp, id: x.id, tarde: 1});
    return out.sort((a, b) => a.f.localeCompare(b.f));
  }
  // Pequeños que se repiten: 3 veces o más en el mes en el mismo sitio, de menos de 20 €
  function calderilla(v, k) {
    const g = new Map();
    for (const m of v) if (m.k === k && m.imp < 0 && -m.imp < 20 && ["Restaurantes", "Comida a domicilio", "Compras", "Ocio y viajes", "Supermercado", "Otros"].includes(/^cg-/.test(m.cat) ? "Otros" : m.cat)) { const c = clave(m.com); if (!g.has(c)) g.set(c, {k: c, com: m.com, n: 0, tot: 0}); const e = g.get(c); e.n++; e.tot = r2(e.tot - m.neto); }
    return [...g.values()].filter((e) => e.n >= 3 && e.tot > 0).sort((a, b) => b.tot - a.tot);
  }

  // ---------- Bizums: a qué gasto puede corresponder cada cobro ----------
  const COMPARTIBLE = {"Restaurantes": 3, "Ocio y viajes": 2.4, "Comida a domicilio": 2.2, "Supermercado": 1.2, "Transporte": 1.2, "Compras": 1, "Casa": 1, "Luz, agua e internet": 1, "Otros": 0.8, "Suscripciones": 0.8};
  const NADA = new Set(["bizum", "pago", "sin", "concepto", "para", "transferencia", "recibido", "enviado", "resto", "todo", "euros"]);
  const pal = (t) => clave(t).split(" ").filter((w) => w.length > 3 && !NADA.has(w));
  const parecida = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, 5)) || b.startsWith(a.slice(0, 5))));
  const COMIDA = /cena|comida|comer|canas|birra|hambur|hanburg|burger|pizza|tapas|copas|sisha|bar|guines|cerve|servesa|cafe/, FIESTA = /entrada|fiesta|graduacion|concierto|teatro|cine|festival/, VIAJE = /billete|vuelo|viaje|hotel|avion|tren|estambul|turquia/;
  function candidatos(v, b) {
    const db = dn(b.fc), nota = String(b.c || "").split(" · ").slice(b.bz ? 1 : 0).join(" ") + " " + (b.nota || ""), txt = pal(nota), tx = clave(nota), gente = b.quien ? clave(b.quien).split(" ").filter((w) => w.length > 3) : [], efe = /cash|efectivo|cambio|liras|metalico/.test(tx);
    const cerca = v.filter((x) => x.cat === "Cobros por Bizum" && Math.abs(dn(x.fc) - db) <= 5), iguales = cerca.filter((x) => Math.abs(x.imp - b.imp) < 0.005).length, out = [];
    for (const m of v) {
      const falta = -m.neto; if (m.imp >= 0 || falta < 0.01 || (b.nb && String(b.nb).split(",").includes(m.id))) continue; const d = db - dn(m.fc); // nb: gastos que ya dijiste que no son
      // devuelve justo lo que le enviaste, o al revés
      if (m.cat === "Bizum enviado" || m.bz) { if (b.quien && m.quien && clave(m.quien).slice(0, 14) === clave(b.quien).slice(0, 14) && Math.abs(-m.imp - b.imp) < 0.005 && Math.abs(d) <= 15) out.push({m, p: 5}); continue; }
      if (m.cat === "Efectivo sin detallar") { if (efe && falta >= b.imp && d >= -1 && d <= 10) out.push({m, p: 4.5 - d * 0.1}); continue; }
      if (!COMPARTIBLE[m.cat] && !/^cg-/.test(m.cat) && m.cat !== "Salud y deporte" && m.cat !== "Estudios") continue;
      const suyo = pal(`${m.com} ${m.nota || ""} ${m.c || ""}`), ig = gente.filter((w) => suyo.some((z) => w.startsWith(z) || z.startsWith(w))), nombre = ig.length > 1 || (ig.length === 1 && ig[0] === gente[0] && gente[0].length > 4 && suyo.some((z) => z.length > 4 && (gente[0].startsWith(z) || z.startsWith(gente[0])))); // el nombre de pila, o dos trozos del nombre
      if (falta < b.imp - Math.max(1, b.imp * 0.03) && !nombre) continue;
      if (d < (m.est ? -3 : -1) || d > (nombre ? 75 : 30)) continue;
      const via = VIAJE.test(tx) && m.cat === "Ocio y viajes"; let p = (COMPARTIBLE[m.cat] || 0.4) - Math.max(0, d) * (nombre ? 0.02 : via ? 0.05 : 0.16) - (d < 0 && !m.est ? 1.3 : 0); const n = -m.imp / b.imp, ent = Math.round(n);
      if (nombre) p += 4;
      if (m.per > 1 && Math.abs(-m.imp / m.per - b.imp) < 0.06) p += 4; else if (ent >= 2 && ent <= 14 && Math.abs(-m.imp - ent * b.imp) <= 0.011 * ent) p += 2; else if (ent >= 2 && ent <= 14 && Math.abs(n - ent) < 0.03) p += 1.2;
      if (n < 1.5 && !nombre) p -= 1.6; if (n > 16) p -= 1.5;
      if (iguales > 1 && ent >= iguales) p += Math.min(1.5, iguales * 0.3);
      if (m.unidos.length && v.some((x) => m.unidos.includes(x.id) && Math.abs(x.imp - b.imp) < 0.005)) p += 1.5;
      else if (m.unidos.length && v.some((x) => m.unidos.includes(x.id) && [2, 3, 4].some((k) => Math.abs(b.imp - k * x.imp) < 0.02))) p += 1.2; // paga por dos o tres
      if (txt.some((w) => suyo.some((z) => parecida(w, z)))) p += 3;
      if ((COMIDA.test(tx) && ["Restaurantes", "Comida a domicilio"].includes(m.cat)) || (FIESTA.test(tx) && m.cat === "Ocio y viajes") || via || (/uber|taxi|bolt|gasolina|parking/.test(tx) && m.cat === "Transporte") || (/gimnasio|wel{1,2}hub|padel/.test(tx) && m.cat === "Salud y deporte")) p += via ? 3 : 2;
      else if (m.duda) p += COMIDA.test(tx) ? 0.5 : 0; // comercio sin clasificar: podría ser un bar
      else if ((COMIDA.test(tx) && m.cat !== "Supermercado") || FIESTA.test(tx) || VIAJE.test(tx)) p -= 1.5;
      out.push({m, p});
    }
    return out.sort((a, b2) => b2.p - a.p || b2.m.fc.localeCompare(a.m.fc));
  }
  // Devuelve los gastos a los que unirlo. Suele ser uno; si el cobro cubre dos o tres cuotas iguales, son varias
  function propuesta(v, b) {
    const c = candidatos(v, b), m = c[0] && c[0].p >= 3 ? c[0].m : null; if (!m) return null; if (-m.neto >= b.imp - Math.max(1, b.imp * 0.03)) return [m];
    const mas = c.filter((x) => x.m !== m && clave(x.m.com) === clave(m.com) && Math.abs(x.m.imp - m.imp) < 1).map((x) => x.m), l = [m]; for (const x of mas) { if (-l.reduce((a, z) => a + z.neto, 0) >= b.imp - Math.max(1, b.imp * 0.03)) break; l.push(x); }
    return Math.abs(-l.reduce((a, z) => a + z.neto, 0) - b.imp) <= Math.max(1, b.imp * 0.03) ? l : null;
  }

  // Reparte todos los cobros por Bizum empezando por los más claros, sin asignar a un gasto más de lo que costó
  function reparto(v0) {
    const v = v0.map((m) => ({...m, unidos: [...m.unidos]})), pi = new Map(v.map((m) => [m.id, m])), g = new Map(), solos = [], b0 = v.filter((m) => m.cat === "Cobros por Bizum" && !m.un && !m.ok);
    const ord = b0.map((b) => [b, (candidatos(v, b)[0] || {p: 0}).p]).sort((a, z) => z[1] - a[1] || a[0].fc.localeCompare(z[0].fc));
    for (const [b] of ord) { const l = propuesta(v, b); if (!l) { solos.push(b.id); continue; } let q = b.imp; for (const m of l) { const u = Math.min(q, r2(-m.neto)); m.neto = r2(m.neto + u); q = r2(q - u); m.unidos.push(b.id); } const k = l.map((m) => m.id).join(","); if (!g.has(k)) g.set(k, []); g.get(k).push(b.id); }
    return {grupos: [...g].map(([k, bs]) => ({ms: k.split(","), bs})), solos};
  }

  // ---------- el número grande: lo que queda para gastar ----------
  // ---------- plan de inversión del mes ----------
  // aj.invertir = cuánto quieres invertir al mes; aj.rep = {id: {imp, nom}} = cómo lo repartes: un producto, la cuenta de una plataforma («s-…») o algo que aún no tienes («n-…»). aj.meta = cuánto quieres guardar
  // Mientras no haya aj.invertir ni aj.rep, aj.meta significa lo de antes: el ahorro, con lo invertido dentro
  const esCta = (id) => String(id).startsWith("s-");
  function repartoInv(aj, ps) {
    ps = ps || {}; const plat = (id) => PLATS.find(([n]) => idSaldo(n) === id)?.[0];
    const l = Object.entries(aj.rep || {}).filter(([id, x]) => x && x.imp > 0 && (id.startsWith("n-") || esCta(id) || (ps[id] && !ps[id].del))).map(([id, x]) => ({id, imp: x.imp, nom: ps[id] ? ps[id].nom : esCta(id) ? `Cuenta de ${plat(id) || x.nom || "la plataforma"}` : x.nom || "Sin nombre", donde: ps[id]?.donde || ""}));
    const suma = r2(l.reduce((a, x) => a + x.imp, 0)); return {l, suma, hay: aj.invertir != null || l.length > 0, pide: Math.max(aj.invertir || 0, suma)};
  }
  // Lo invertido en un mes: lo que sale del banco hacia inversiones (menos lo que vuelve de las cuentas) o lo que se compra, lo que sea mayor: meter dinero en la plataforma y comprar con él es el mismo dinero
  // ctas: cuentas que están en el plan. Meter dinero en ellas ya cuenta, así que lo que se compre después con ese saldo no vuelve a contar
  function puesto(vt, ps, k, ctas) {
    ps = ps || {}; const t = (l) => r2(-l.reduce((a, m) => a + m.imp, 0)), ms = vt.filter((m) => m.cat === "Inversión" && m.k === k && m.org !== "previa"), deCta = (m) => m.org === "plat" && ps[m.inv]?.donde ? idSaldo(ps[m.inv].donde) : "", co = ms.filter((m) => m.imp < 0 && ps[m.inv] && !ps[m.inv].del);
    const banco = t(ms.filter((m) => !m.org && (m.imp < 0 || esCta(destino(m))))); return {co, t, banco, deCta, entra: (id) => t(ms.filter((m) => !m.org && destino(m) === id)), hecho: Math.max(0, banco, t(co.filter((m) => !(ctas || []).includes(deCta(m)))))};
  }
  function inversionMes(vt, ps, aj, k) {
    const {l, suma, hay, pide} = repartoInv(aj, ps), ctas = l.filter((x) => esCta(x.id)).map((x) => x.id), {co, t, banco, hecho, deCta, entra} = puesto(vt, ps, k, ctas), casi = (h, x) => h >= x * 0.97, plan = new Set(l.map((x) => x.id)); // comprando por importe, la compra rara vez clava la cifra
    const ls = l.map((x) => { const c = esCta(x.id) ? vt.filter((m) => m.cat === "Inversión" && m.k === k && !m.org && m.imp < 0 && destino(m) === x.id) : co.filter((m) => m.inv === x.id), h = esCta(x.id) ? Math.max(0, r2(entra(x.id) - t(co.filter((m) => plan.has(m.inv) && deCta(m) === x.id)))) : t(c), ok = casi(h, x.imp); return {...x, cta: esCta(x.id), hecho: h, f: c.map((m) => m.fc).sort().at(-1) || "", ok, falta: ok ? 0 : r2(x.imp - h)}; });
    const libre = r2(pide - suma), todo = ls.every((x) => x.ok), enL = ls.reduce((a, x) => a + Math.min(x.hecho, x.imp), 0), de = r2((todo ? hecho : t(co) + ls.filter((x) => x.cta).reduce((a, x) => a + x.hecho, 0)) - enL), fl = Math.max(0, r2(libre - Math.max(0, de)));
    return {l: ls, hay, pide, hecho, banco, libre, faltaLibre: libre > 0 && !casi(libre - fl, libre) ? fl : 0, ok: pide > 0 && casi(hecho, pide) && todo};
  }
  // Lo de cada mes para la gráfica. Negativo si salió más de lo que entró
  const aportes = (vt, ps, aj, ks) => { const ctas = repartoInv(aj, ps).l.map((x) => x.id).filter(esCta); return ks.map((k) => { const x = puesto(vt, ps, k, ctas); return x.hecho || x.banco; }); };
  // Una transferencia a una plataforma puede pagar varias compras que ya habías apuntado a mano: pasan a salir de su saldo, para no contar el dinero dos veces
  function reune(bs, ms, ps) {
    const out = [], us = new Set(); ps = ps || {};
    for (const b of [...bs].sort((x, y) => x.f.localeCompare(y.f))) {
      if (b.imp >= 0 || b.ap || b.uds || b.tp || b.bz || b.cat === "Traspaso propio") continue; const i = destino(b), d = !i ? null : esCta(i) ? i : ps[i]?.donde ? idSaldo(ps[i].donde) : null; if (!d) continue;
      let q = r2(-b.imp); const l = [];
      for (const m of ms.filter((x) => x.o === "m" && !x.del && !x.abs && !x.org && !x.h && x.cat === "Inversión" && x.imp < 0 && !us.has(x.id) && ps[x.inv] && !ps[x.inv].del && ps[x.inv].donde && idSaldo(ps[x.inv].donde) === d && dn(x.fc) - dn(b.f) >= -9 && dn(x.fc) - dn(b.f) <= 6).sort((x, y) => x.fc.localeCompare(y.fc))) if (-m.imp <= q + 0.01) { l.push(m); q = r2(q + m.imp); }
      if (l.length) { l.forEach((m) => us.add(m.id)); out.push({b, ms: l, d}); }
    }
    return out;
  }
  // Dinero que entra con una categoría de gasto: solo es una devolución si lo dice, si es un abono de la tarjeta o si antes pagaste ahí al menos eso. Si no, es un ingreso (una beca de «Fundación Universidad…» no es «Estudios»)
  function corrigeCobros(ms) {
    const dudosos = ms.filter((m) => m.imp > 0 && !m.del && !m.un && esCatGasto(m.cat)); if (!dudosos.length) return ms;
    const gas = new Map(), pon = (k, m) => { if (!k) return; if (!gas.has(k)) gas.set(k, []); gas.get(k).push(m); }, ks = (m) => [...new Set([m.c ? claveCom(m.c) : "", clave(m.com)])].filter(Boolean);
    for (const m of ms) if (m.imp < 0 && !m.del && !m.abs && esCatGasto(m.cat)) for (const k of ks(m)) pon(k, m);
    for (const m of dudosos) {
      const t = clave(`${m.c || ""} ${m.com || ""}`), dice = /(^| )(devolucion(es)?|devuelto|reembolsos?|retrocesion|anulacion|anulada?|refund)( |$)/.test(t) && !/(^| )(hacienda|aeat|tributaria|irpf|renta)( |$)/.test(t);
      const antes = Math.max(0, ...ks(m).map((k) => (gas.get(k) || []).filter((g) => { const d = dn(m.fc) - dn(g.fc); return d >= -3 && d <= 400; }).reduce((a, g) => a - g.imp, 0)));
      if (dice || (!esBizum(m) && (m.tp || esCompra(m))) || antes >= m.imp - 0.01) m.dev = 1; else m.cat = esBizum(m) ? "Cobros por Bizum" : "Otros ingresos";
    }
    return ms;
  }
  // Lo gastado (o lo ingresado) por categoría en un mes, o en todos si k está vacío. Mismas cuentas que el resumen del mes
  function tarta(v, k, cobros) {
    const c = {}; let tot = 0;
    for (const x of k ? [k] : [...new Set(v.map((m) => m.k))]) {
      const r = resumen(v, x); tot += cobros ? r.ing : r.gas;
      if (cobros) { for (const m of r.ms) if (!esNeutro(m) && m.imp > 0 && !esGasto(m)) c[m.cat] = (c[m.cat] || 0) + m.neto; } else for (const y in r.cat) c[y] = (c[y] || 0) + r.cat[y];
    }
    const l = Object.entries(c).map(([id, x]) => ({id, v: r2(x)})).filter((x) => x.v > 0.004).sort((a, b) => b.v - a.v), suma = l.reduce((a, x) => a + x.v, 0); for (const x of l) x.p = x.v / suma * 100;
    return {tot: r2(tot), l};
  }
  // ---------- objetivos de ahorro ----------
  // aj.objs = {id: {nom, obj, cada, fin, ap: {id: {f, imp}}}}: cuánto hace falta, cuánto se aparta al mes, para qué mes y lo que se ha ido poniendo
  function objetivo(o, hoy) {
    const k = hoy.slice(0, 7), ap = Object.entries(o.ap || {}).filter(([, x]) => x && Number.isFinite(x.imp)).map(([id, x]) => ({id, f: String(x.f || ""), imp: x.imp, ini: id === "inicio"})).sort((a, b) => b.f.localeCompare(a.f)), lleva = r2(ap.reduce((a, x) => a + x.imp, 0)), falta = Math.max(0, r2((o.obj || 0) - lleva)), ok = falta < 0.005;
    const ya = ap.some((x) => x.f.slice(0, 7) === k && x.imp > 0 && !x.ini) ? 1 : 0, cada = o.cada > 0 ? o.cada : 0, fin = /^\d{4}-\d\d$/.test(o.fin || "") ? o.fin : ""; // si este mes ya has puesto, el siguiente pago es el mes que viene
    const n = cada && !ok ? Math.ceil(falta / cada - 1e-9) : 0, cuando = n && n <= 600 ? mesMas(k, n - 1 + ya) : "";
    const dif = fin ? (+fin.slice(0, 4) - +k.slice(0, 4)) * 12 + +fin.slice(5) - +k.slice(5) : 0, quedan = fin ? dif + 1 - ya : 0, pide = fin && !ok && quedan > 0 ? Math.ceil(falta / quedan * 100 - 1e-6) / 100 : 0;
    return {ap, lleva, falta, ok, cada, fin, cuando, pide, pasado: !!fin && !ok && quedan <= 0, tarde: !!fin && !!cuando && cuando > fin};
  }
  function plan(v, k, aj, hoy, ps) {
    const r = resumen(v, k), fx = fijos(v, aj.fijos, hoy), actual = k === hoy.slice(0, 7), futuro = k > hoy.slice(0, 7), fin = `${k}-${p2(diasMes(k))}`;
    const antes = [1, 2, 3].map((i) => resumen(v, mesMas(k, -i))).filter((x) => x.ms.length);
    const conNom = antes.filter((x) => x.nomina > 0);
    const nomPrev = aj.nomina || (conNom.length ? r2(conNom.reduce((a, x) => a + x.nomina, 0) / conNom.length) : 0);
    const pend = k < hoy.slice(0, 7) ? [] : proximos(fx, futuro ? k + "-01" : hoy, fin).filter((p) => !r.ms.some((m) => m.o === "m" && clave(m.com) === clave(p.com) && Math.abs(m.imp + p.imp) < 1));
    const tp = r2(pend.reduce((a, p) => a + p.imp, 0)), entra = r2(Math.max(r.nomina, k >= hoy.slice(0, 7) ? nomPrev : 0) + r.bizum + r.otros), inv = r2(-r.ms.filter((m) => m.cat === "Inversión" && !m.org).reduce((a, m) => a + m.imp, 0)), rp = repartoInv(aj, ps), meta0 = aj.meta || 0, invertir = rp.hay ? Math.max(rp.pide, inv) : Math.max(0, inv), guardar = rp.hay ? meta0 : Math.max(0, r2(meta0 - invertir)), meta = r2(invertir + guardar); // si inviertes más de lo previsto, queda menos
    // lo pagado o cobrado con el saldo de una plataforma no toca lo que queda en el banco
    const pl = r.ms.filter((m) => m.pl && m.cat !== "Nómina" && !esNeutro(m)), gasPl = r2(pl.reduce((a, m) => a - Math.min(0, m.imp), 0)), ingPl = r2(pl.reduce((a, m) => a + (m.imp > 0 && !esGasto(m) ? m.neto : 0), 0));
    const dias = actual ? diasMes(k) - +hoy.slice(8) + 1 : diasMes(k), queda = r2(entra - r.gas - tp - meta - pl.reduce((a, m) => a + m.imp, 0));
    return {...r, fx, pend, tp, gasPl, pls: [...new Set(pl.filter((m) => m.imp < 0).map((m) => m.pl))], entra: r2(entra - ingPl), nomPrev, meta, invertir, guardar, pide: rp.pide, inv, queda, dias, actual, futuro, antes, prevista: r.nomina === 0 && nomPrev > 0};
  }
  function acumulado(v, k, hasta) {
    const n = diasMes(k), a = Array(n).fill(0); let s = 0;
    for (const m of v) if (m.k === k && !esNeutro(m) && esGasto(m) && !(m.imp > 0 && m.un)) a[+m.fc.slice(8) - 1] -= m.neto;
    return a.slice(0, hasta || n).map((x) => (s = r2(s + x)));
  }
  // Gasto puntual: uno solo que se lleva más de la quinta parte de la nómina (la moto, un vuelo). No cuenta para «lo normal»
  function puntuales(v, nomina, fx) { const lim = Math.max(250, (nomina || 0) * 0.2), rep = new Set((fx || []).filter((x) => x.per).map((x) => x.k)); for (const m of v) m.pt = m.imp < 0 && esGasto(m) && (m.punt === 1 || (m.punt !== 0 && -m.neto > lim && m.cat !== "Casa" && !rep.has(clave(m.com)))); return v; }
  // Primer mes entero que cubre el banco: lo comprado antes y cobrado después no hace un mes
  function primerMes(todos) { const f = todos.filter((m) => (m.o === "b" || m.h) && !m.del).map((m) => m.f || m.fc).reduce((a, f) => !a || f < a ? f : a, ""); return !f ? "" : +f.slice(8) <= 3 ? f.slice(0, 7) : mesMas(f.slice(0, 7), 1); }
  const mediana = (l) => { const a = [...l].sort((x, y) => x - y), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  // Presupuesto propuesto: el mes del medio de tu historial, sin gastos puntuales, redondeado a 5 €
  function proponer(v, meses) {
    const nv = v.filter((m) => !m.pt), rs = meses.map((k) => resumen(nv, k)).filter((r) => r.ms.length), out = {};
    if (!rs.length) return out;
    for (const c of new Set(rs.flatMap((r) => Object.keys(r.cat)))) { const t = mediana(rs.map((r) => r.cat[c] || 0)); if (t >= 5) out[c] = Math.max(5, Math.round(t / 5) * 5); }
    return out;
  }
  // ---------- histórico ----------
  function historico(v, a, cat) {
    const ms = [...new Set(v.map((m) => m.k))].filter((k) => k.startsWith(a)).sort().map((k) => resumen(v, k)), cats = {}, sit = new Map();
    for (const x of ms) for (const c in x.cat) cats[c] = r2((cats[c] || 0) + x.cat[c]);
    for (const m of v) if (m.k.startsWith(a) && esGasto(m) && !(m.imp > 0 && m.un) && m.cat !== "Efectivo sin detallar" && (!cat || m.cat === cat)) { const k = clave(m.com); if (!sit.has(k)) sit.set(k, {com: m.com, n: 0, tot: 0}); const e = sit.get(k); if (m.imp < 0) e.n++; e.tot = r2(e.tot - m.neto); }
    const val = (x) => cat ? x.cat[cat] || 0 : x.gas, inv = (k) => r2(-v.filter((m) => m.k === k && m.cat === "Inversión" && !m.org).reduce((t, m) => t + m.imp, 0));
    return {meses: ms.map((x) => ({k: x.k, v: val(x), cat: x.cat, gas: x.gas, ing: x.ing, aho: x.aho, inv: inv(x.k)})), inv: r2(ms.reduce((t, x) => t + inv(x.k), 0)), tot: r2(ms.reduce((t, x) => t + val(x), 0)), ing: r2(ms.reduce((t, x) => t + x.ing, 0)), gas: r2(ms.reduce((t, x) => t + x.gas, 0)), cats: Object.entries(cats).filter(([, x]) => Math.abs(x) >= 0.5).sort((x, y) => y[1] - x[1]), sitios: [...sit.values()].filter((e) => e.tot > 0).sort((x, y) => y.tot - x.tot)};
  }

  // ---------- inversiones ----------
  // Producto: {nom, tipo, donde, tick: ticker o ISIN, modo: "uds" | "val", pre: {fecha: precio}} con unidades y precio,
  // o, para cuentas y depósitos, {base, basef, val: {fecha: {v: valor, n: aportado ese mismo día antes de apuntar el valor}}}
  // ISIN: dos letras, nueve caracteres y un dígito de control. null = no tiene esa forma (puede ser un ticker)
  function isin(t) {
    t = String(t || "").toUpperCase().replace(/[\s-]/g, ""); if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(t)) return null;
    const d = [...t].map((c) => parseInt(c, 36)).join(""); let s = 0; [...d].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; }); return s % 10 === 0;
  }
  // De un texto pegado se queda con el ISIN, aunque venga con más cosas alrededor o con espacios
  function codigo(t) { const u = String(t || "").toUpperCase(), a = u.match(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/) || u.replace(/[\s-]/g, "").match(/[A-Z]{2}[A-Z0-9]{9}\d/); return a && isin(a[0]) ? a[0] : String(t || "").trim().replace(/\s+/g, " ").slice(0, 40); }
  const r8 = (n) => Math.round(n * 1e8) / 1e8;
  const puOp = (m) => m.pu || (m.uds ? (Math.abs(m.imp) + (m.imp < 0 ? -1 : 1) * (m.cms || 0)) / m.uds : null);
  function precios(p, ops, t) { // un precio por día: manda el actualizado; si no hay, el de compra o venta de ese día
    const x = {}; for (const m of ops) if (m.uds && m.fc <= t) x[m.fc] = puOp(m); for (const f in p.pre || {}) if (p.pre[f] != null && f <= t) x[f] = p.pre[f];
    return Object.entries(x).sort((a, b) => a[0].localeCompare(b[0])).map(([f, v]) => ({f, v}));
  }
  function producto(p, id, v, t) {
    const ap = v.filter((m) => m.cat === "Inversión" && m.inv === id && m.fc <= t).sort((a, b) => a.fc.localeCompare(b.fc) || a.id.localeCompare(b.id));
    if (p.modo === "uds") {
      let uds = 0, coste = 0, real = 0, sin = 0;
      for (const m of ap) {
        if (!m.uds) { sin -= m.imp; continue; } // falta decir cuántas acciones: cuenta por lo que costó
        if (m.imp < 0) { uds = r8(uds + m.uds); coste -= m.imp; } else { const u = Math.min(m.uds, uds), c = uds ? coste * u / uds : 0; real += m.imp - c; coste -= c; uds = r8(uds - u); }
      }
      const ps = precios(p, ap, t), u = ps.at(-1), precio = u ? u.v : null, medio = uds ? coste / uds : null, valor = r2(uds * (precio || 0) + sin); coste = r2(coste + sin); const lat = r2(valor - coste); real = r2(real);
      return {id, ...p, uds, medio, precio, uf: u ? u.f : null, ps, coste, puesto: coste, valor, lat, real, gana: r2(lat + real), pct: coste > 0 ? lat / coste * 100 : null, sin: r2(sin), ap};
    }
    const base = p.base && (p.basef || "") <= t ? p.base : 0, su = (f) => -ap.filter(f).reduce((a, m) => a + m.imp, 0), puesto = r2(base + su(() => true));
    const vs = Object.keys(p.val || {}).filter((f) => p.val[f] != null && f <= t).sort(), uf = vs.at(-1) || null, x = uf && p.val[uf];
    // lo que se aporta después del último valor apuntado se suma por lo que costó
    const valor = uf ? r2((x.v ?? x) + su((m) => m.fc > uf) + (x.n == null ? 0 : su((m) => m.fc === uf) - x.n)) : puesto, lat = r2(valor - puesto);
    return {id, ...p, uds: null, coste: puesto, puesto, valor, uf, lat, real: 0, gana: lat, pct: puesto > 0 ? lat / puesto * 100 : null, delDia: r2(su((m) => m.fc === t)), ps: vs.map((f) => ({f, v: p.val[f].v ?? p.val[f]})), ap};
  }
  function cartera(ps, v, t) {
    ps = ps || {}; const vivo = (id) => ps[id] && !ps[id].del, l = Object.keys(ps).filter(vivo).map((id) => producto(ps[id], id, v, t)), sal = {}, ints = {}, sueltas = []; // int: intereses que ha dado el saldo de una plataforma. Cuentan como ganancia, no como dinero puesto
    for (const m of v) if (m.cat === "Inversión" && m.fc <= t) { const id = destino(m); if (id && id.startsWith("s-")) { sal[id] = (sal[id] || 0) - m.imp; if (m.int) ints[id] = (ints[id] || 0) - m.imp; } else if (vivo(id)) { if (m.org === "plat" && ps[id].donde) { const k = idSaldo(ps[id].donde); sal[k] = (sal[k] || 0) + m.imp; } } else if (!m.org) sueltas.push(m); }
    for (const m of v) if (m.pl && m.cat !== "Inversión" && m.fc <= t) sal[m.pl] = (sal[m.pl] || 0) + m.imp; // gastos y cobros con ese saldo
    const nombres = [...PLATS.map((x) => x[0]), ...Object.values(ps).map((p) => p && p.donde).filter(Boolean)];
    const saldos = Object.entries(sal).map(([id, x]) => ({id, nom: nombres.find((n) => idSaldo(n) === id) || "la plataforma", valor: Math.max(0, r2(x)), int: r2(ints[id] || 0)})).filter((x) => x.valor > 0.004);
    const valor = r2(l.reduce((a, x) => a + x.valor, 0) + saldos.reduce((a, x) => a + x.valor, 0)), gana = r2(l.reduce((a, x) => a + x.gana, 0) + Object.values(ints).reduce((a, x) => a + x, 0)), puesto = r2(valor - gana);
    return {l: l.sort((a, b) => b.valor - a.valor), sal, saldos, sueltas, valor, gana, puesto, pct: puesto > 0 ? gana / puesto * 100 : null, hay: l.length > 0 || saldos.length > 0};
  }
  // En qué se ha metido dinero durante un año. Lo vendido resta, y comprar con saldo de una plataforma pasa dinero de su saldo al producto. La suma es lo que ha salido del banco
  function invertido(ps, v, a, hoy) {
    ps = ps || {}; const s = {}, mas = (id, x) => { s[id] = r2((s[id] || 0) + x); }, vivo = (id) => ps[id] && !ps[id].del;
    for (const m of v) if (m.cat === "Inversión" && m.fc.startsWith(a) && m.org !== "previa") { const id = destino(m), ok = id && (id.startsWith("s-") || vivo(id)); if (!ok && m.org) continue; mas(ok ? id : "", -m.imp); if (m.org === "plat") mas(ps[id] && ps[id].donde ? idSaldo(ps[id].donde) : "s-", m.imp); }
    const fin = a + "-12-31", t = fin < hoy ? fin : hoy, c = cartera(ps, v, t), c0 = cartera(ps, v, `${+a - 1}-12-31`), nombres = [...PLATS.map((x) => x[0]), ...Object.values(ps).map((p) => p && p.donde).filter(Boolean)];
    const l = Object.entries(s).filter(([, x]) => Math.abs(x) > 0.004).map(([id, x]) => ({id, imp: x, nom: vivo(id) ? ps[id].nom : id ? `Saldo en ${nombres.find((n) => idSaldo(n) === id) || "la plataforma"}` : "Sin asignar", prod: vivo(id) ? 1 : 0})).sort((x, y) => y.imp - x.imp);
    return {l, tot: r2(l.reduce((q, x) => q + x.imp, 0)), c, t, ganaAnio: r2(c.gana - c0.gana)};
  }
  // Lo que ha entrado y salido del saldo de una plataforma: [{f, x}] por fecha
  function flujoSaldo(ps, v, id) {
    const l = []; for (const m of v) if (m.pl && m.cat !== "Inversión") { if (m.pl === id) l.push({f: m.fc, x: m.imp}); } else if (m.cat === "Inversión") { if (destino(m) === id) l.push({f: m.fc, x: -m.imp}); else if (m.org === "plat" && m.inv && ps[m.inv] && !ps[m.inv].del && ps[m.inv].donde && idSaldo(ps[m.inv].donde) === id) l.push({f: m.fc, x: m.imp}); }
    return l.sort((a, b) => a.f.localeCompare(b.f));
  }
  // Intereses estimados con una TAE desde un día: lo que había entonces más lo que ha entrado después, cada cosa por sus días
  function interesTAE(flujo, tae, desde, hoy, base) {
    const r = tae / 100, g = (x, f) => x * (Math.pow(1 + r, Math.max(0, dn(hoy) - dn(f)) / 365) - 1), s0 = base != null ? base : flujo.reduce((a, z) => z.f <= desde ? a + z.x : a, 0);
    return Math.max(0, r2(g(Math.max(0, s0), desde) + flujo.reduce((a, z) => z.f > desde && z.f <= hoy ? a + g(z.x, z.f) : a, 0)));
  }
  // Todo lo que tenías cada día: los saldos de las cuentas hacia atrás, restando lo que se movió después, más las inversiones de ese día
  // cs: [[id, {saldo}]]. Empieza en el primer movimiento del banco de la cuenta principal; antes no se sabe cuánto había
  function evolucion(ps, v, vt, cs, hoy) {
    const con = cs.filter(([, c]) => c.saldo && c.saldo.imp != null); if (!con.some(([id]) => id === "principal")) return []; const ini = v.reduce((a, m) => m.o === "b" && !m.tp && cuentaDe(m) === "principal" && (!a || m.f < a) ? m.f : a, ""); if (!ini || ini >= hoy) return [];
    const n = dn(hoy) - dn(ini), fs = new Set([ini, hoy]); for (let i = 1; i < 110; i++) fs.add(masDias(hoy, -Math.round(n * i / 110))); for (let k = ini.slice(0, 7); k < hoy.slice(0, 7); k = mesMas(k, 1)) fs.add(`${k}-${p2(diasMes(k))}`);
    const ids = new Set(con.map(([id]) => id)), mv = v.filter((m) => ids.has(cuentaDe(m)) && delBanco(m)).map((m) => [m.f || m.fc, m.imp]).filter(([f]) => f <= hoy).sort((a, b) => b[0].localeCompare(a[0])), vi = vt.filter((m) => m.cat === "Inversión" || m.pl);
    let s = con.reduce((a, [id, c]) => a + saldoCuenta(v, id, c.saldo, hoy), 0), i = 0; const l = [];
    for (const f of [...fs].filter((f) => f >= ini).sort().reverse()) { while (i < mv.length && mv[i][0] > f) s -= mv[i++][1]; l.push({f, v: r2(s + cartera(ps, vi, f).valor)}); } return l.reverse();
  }
  // Cuánto tendrás si sigues igual: lo de hoy, más la nómina en su día, menos los pagos fijos en el suyo y menos el resto de tu gasto normal repartido por días
  function prevision(v, aj, hoy, meses, total) {
    const k0 = hoy.slice(0, 7), med = (l) => { l = [...l].sort((a, b) => a - b); const n = l.length; return !n ? 0 : n % 2 ? l[n >> 1] : (l[n / 2 - 1] + l[n / 2]) / 2; }, todos = [...new Set(v.map((m) => m.k))].filter((k) => k < k0).sort(), ks = (todos.length > 1 ? todos.slice(1) : todos).slice(-6); if (!ks.length) return null;
    const fx = fijos(v, aj.fijos, hoy).filter((x) => x.per), nf = new Map(fx.map((x) => [x.k, x.man ? x.k.split(" ").filter((w) => w.length > 3) : []])), esF = (m) => { const k = clave(m.com); if (nf.has(k)) return true; for (const ws of nf.values()) if (ws.length && ws.every((w) => k.includes(w))) return true; return false; };
    const rs = ks.map((k) => { const r = resumen(v, k); return {r, otro: r.gas - r.bizum - r.ms.filter((m) => m.imp < 0 && esGasto(m) && m.cat !== "Efectivo sin detallar" && esF(m)).reduce((a, m) => a - m.neto, 0)}; });
    const otro = Math.max(0, r2(med(rs.map((x) => x.otro)))), noms = v.filter((m) => m.cat === "Nómina" && m.imp > 0 && m.fc <= hoy).sort((a, b) => a.fc.localeCompare(b.fc)), un = noms.at(-1), viva = un && dn(hoy) - dn(un.fc) <= 62, nom = aj.nomina || (viva ? r2(med(rs.map((x) => x.r.nomina).filter((x) => x > 0)) || un.imp) : 0); if (!nom) return {sin: 1};
    const km = masMeses(hoy, meses).slice(0, 7), kf = +hoy.slice(8) <= 15 ? mesMas(km, -1) : km, fin = `${kf}-${p2(diasMes(kf))}`, ev = new Map(), pon = (f, x) => ev.set(f, (ev.get(f) || 0) + x), m1 = masDias(hoy, 1), base = viva ? noms.find((m) => m.k === un.k || m.fc.slice(0, 7) === un.fc.slice(0, 7)).fc : `${k0}-01`; // acaba a fin de mes, para no colar una nómina de más
    for (let n = 1, f; (f = masMeses(base, n)) <= fin; n++) if (f > hoy) pon(f, nom); else if (dn(hoy) - dn(f) <= 7) pon(m1, nom);
    for (const p of proximos(fx, m1, fin)) pon(p.f, -p.imp);
    const dia = otro * 12 / 365, l = [{f: hoy, v: total}]; let s = total; for (let f = m1; f <= fin; f = masDias(f, 1)) { s += (ev.get(f) || 0) - dia; l.push({f, v: r2(s)}); }
    return {l, nom, otro, fijo: r2(fx.reduce((a, x) => a + x.imp * 12 / x.per, 0) / 12)};
  }
  function serieCartera(ps, v, hoy, desde) {
    const fs = new Set([hoy]); for (const p of Object.values(ps || {})) if (p && !p.del) { if (p.base) fs.add(p.basef); for (const c of ["val", "pre"]) for (const f in p[c] || {}) if (p[c][f] != null) fs.add(f); }
    for (const m of v) if (m.cat === "Inversión" || m.pl) fs.add(m.fc);
    let l = [...fs].filter((f) => f && f <= hoy).sort(); if (desde) { const antes = l.filter((f) => f < desde); l = [...(antes.length ? [desde] : []), ...l.filter((f) => f >= desde)]; }
    if (l.length > 150) { const n = l.length / 150; l = l.filter((_, i) => Math.floor(i / n) !== Math.floor((i - 1) / n) || i === l.length - 1); }
    return l.map((f) => { const c = cartera(ps, v, f); return {f, valor: c.valor, puesto: c.puesto}; });
  }
  // Lo que lleva el Excel que se descarga. a = año ("" = todos), aviso = texto bajo el título. Quien lo escribe es excel.js, que explica el formato.
  // Cada celda es un texto, un número, {f: fecha}, {e: euros}, {p: precio}, {pc: porcentaje} o {tx: texto calculado}. s: 1 = suma de su columna; fx = su fórmula, a partir de su fila y sus columnas
  const TENUE = "66666C", ROJO = "D70015", VERDE = "1A7F37", AZUL = "0071E3", PLATA = "8E8E93", VARIOS = ["0071E3", "FF9500", "00A8A0", "AF52DE", "FF2D55"], CLARO = "C7C7CC", MES3 = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  function hojas(v, vt, ps, a, hoy, nom, aviso) {
    ps = ps || {}; const h = historico(v, a, ""), ms = h.meses, n = ms.length, e = (x) => ({e: r2(x)}), suma = (x) => ({e: r2(x), s: 1}), tot = (g) => r2(ms.reduce((t, m) => t + g(m), 0)), mes = (k) => MES3[+k.slice(5) - 1] + (a ? "" : " " + k.slice(2, 4)), de = a || "Todos los años", o = [];
    const pct = (x, y) => y > 0 ? Math.round(x / y * 100) + "%" : "", largo = (f) => `${+f.slice(8)} de ${["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"][+f.slice(5, 7) - 1]} de ${f.slice(0, 4)}`;

    // Resumen. Columnas: mes, ingresado, gastado, invertido, sin invertir, ahorrado y lo ahorrado hasta entonces
    const ing = tot((m) => m.ing), gas = tot((m) => m.gas), iv = tot((m) => m.inv), aho = r2(ing - gas), sin = r2(aho - iv); let ac = 0;
    const parte = (c, x) => ({tx: ing > 0 && x > 0 ? pct(x, ing) + " de lo ingresado" : "", fx: (r, C, d, t) => `IF(AND(${C(1)}${t}>0,${C(c)}${t}>0),TEXT(${C(c)}${t}/${C(1)}${t},"0%")&" de lo ingresado","")`});
    const zm = (c, r) => ({t: 0, r: r || [1, n], c: [c, c]}), zs = (c, x) => ({n: zm(c, [0, 0]), x: zm(0), y: zm(c), ...x});
    o.push({n: "Resumen", color: AZUL, tit: a ? `Gastos ${a}` : "Gastos", sub: [a ? "" : "Todos los años.", aviso || ""].filter(Boolean).join(" "), an: [90, 113, 113, 113, 113, 113, 113],
      tar: n ? [["Ingresado", 1, TENUE], ["Gastado", 2, ROJO], ["Invertido", 3, AZUL], ["Ahorrado", 5, aho < 0 ? ROJO : VERDE]].map(([t, c, color]) => ({t, color, rojo: c === 5, v: zm(c, [n + 1, n + 1]), nota: zm(c, [n + 2, n + 2])})) : [],
      gr: n ? [[{t: "Ingresado y gastado", w: 2, k: "col", s: [zs(1, {color: PLATA}), zs(2, {color: ROJO})]}, ...(ing > 0 && iv >= 0 && sin >= 0 ? [{t: "A dónde fue", k: "dona", s: [{n: "A dónde fue", x: {t: 0, r: [0, 0], c: [2, 4]}, y: {t: 0, r: [n + 1, n + 1], c: [2, 4]}, colores: [ROJO, AZUL, "2FA84F"]}]}] : [])],
        [{t: "Ahorrado cada mes", k: "col", s: [zs(5, {color: "2FA84F", neg: ROJO})]}, {t: "Ahorro acumulado", k: "linea", s: [zs(6, {color: aho < 0 ? ROJO : "2FA84F", area: 1})]}]] : [],
      ta: [{tit: "Mes a mes", tot: 1, pie: 1, neg: [4, 5, 6], fuerte: 5, f: [["Mes", "Ingresado", "Gastado", "Invertido", "Sin invertir", "Ahorrado", "Acumulado"],
        ...ms.map((m) => { const q = r2(m.ing - m.gas); ac = r2(ac + q); return [mes(m.k), e(m.ing), e(m.gas), e(m.inv), {e: r2(q - m.inv), fx: (r, C) => `${C(5)}${r}-${C(3)}${r}`}, {e: q, fx: (r, C) => `${C(1)}${r}-${C(2)}${r}`}, {e: ac, fx: (r, C, d) => `SUM(${C(5)}$${d[0]}:${C(5)}${r})`}]; }),
        ["Total", suma(ing), suma(gas), suma(iv), suma(sin), suma(aho), ""], ["", {tx: `en ${n} ${n === 1 ? "mes" : "meses"}`, fx: (r, C, d) => `"en "&ROWS(${C(1)}${d[0]}:${C(1)}${d[1]})&" ${n === 1 ? "mes" : "meses"}"`}, parte(2, gas), parte(3, iv), parte(4, sin), aho < 0 ? {tx: "más gasto que ingreso", fx: (r, C, d, t) => `IF(${C(5)}${t}<0,"más gasto que ingreso",TEXT(${C(5)}${t}/${C(1)}${t},"0%")&" de lo ingresado")`} : parte(5, aho), ""]]}]});
    if (!n) { o[0].ta[0].f.splice(1); Object.assign(o[0].ta[0], {tot: 0, pie: 0}); }

    // Movimientos: la tabla tal cual
    const en = v.filter((m) => m.k.startsWith(a)).sort((x, y) => x.fc.localeCompare(y.fc) || x.id.localeCompare(y.id)), tipo = (m) => m.cat === "Inversión" ? "Inversión" : esNeutro(m) ? "Traspaso" : esGasto(m) ? "Gasto" : "Ingreso", por = new Map(v.map((m) => [m.id, m]));
    o.push({n: "Movimientos", plano: 1, color: PLATA, an: [116, 106, 80, 210, 160, 90, 90, 80, 74, 210, 196, 420], f: [["Fecha de compra", "Fecha de cargo", "Tipo", "Dónde", "Categoría", "Importe", "Coste real", "Pago", "Puntual", "Unido a", "Nota", "Concepto del banco"], ...en.map((m) => [{f: m.fc}, m.f ? {f: m.f} : "", tipo(m), m.com || nom(m.cat), nom(m.cat), e(m.imp), e(m.neto), m.pl ? (PLATS.find(([n]) => idSaldo(n) === m.pl) || ["otra cuenta"])[0] : m.pago === "cuenta" ? "banco" : m.pago || (m.bz ? "bizum" : m.o === "b" ? "banco" : ""), m.pt ? "sí" : "", (m.uns || []).map((i) => por.get(i)).filter(Boolean).map((g) => `${g.com} (${g.fc})`).join(", "), m.nota || "", m.c || ""])]});

    // Categorías, de más a menos gasto. Si hay muchas, el gráfico por meses lleva las cinco primeras y el resto juntas, en la última fila
    const cs = {}; for (const m of ms) for (const c in m.cat) cs[c] = r2((cs[c] || 0) + m.cat[c]);
    const lc = Object.entries(cs).filter(([, x]) => Math.abs(x) > 0.004).sort((x, y) => y[1] - x[1]), k = lc.length, top = k > 6 ? 5 : k, tc = r2(lc.reduce((t, [, x]) => t + x, 0)), resto = k > top, fila = (r) => ({n: {t: 0, r: [r, r], c: [0, 0]}, x: {t: 0, r: [0, 0], c: [1, n]}, y: {t: 0, r: [r, r], c: [1, n]}});
    const alto = Math.max(16, Math.min(40, Math.ceil(k * 1.15) + 4));
    if (k) o.push({n: "Categorías", color: ROJO, tit: "En qué se va", sub: de, an: [178, ...ms.map(() => 84), 100, 88],
      tar: [{t: "Gastado", color: ROJO, v: {t: 0, r: [k + 1, k + 1], c: [n + 1, n + 1]}, nota: {h: "Resumen", ...zm(1, [n + 2, n + 2])}}, ...lc.slice(0, 3).map(([c], i) => ({t: nom(c), color: TENUE, v: {t: 0, r: [i + 1, i + 1], c: [n + 1, n + 1]}, nota: {t: 0, r: [i + 1, i + 1], c: [n + 2, n + 2]}}))],
      gr: [[{t: "Por categoría", k: "bar", filas: alto, s: [{n: "Gastado", x: {t: 0, r: [1, k], c: [0, 0]}, y: {t: 0, r: [1, k], c: [n + 1, n + 1]}, color: ROJO}]}, {t: "Mes a mes", k: "pila", filas: alto, s: [...lc.slice(0, top).map((_, i) => ({...fila(i + 1), color: VARIOS[i] || PLATA})), ...(resto ? [{...fila(k + 2), color: CLARO}] : [])]}]],
      ta: [{tit: "Categorías mes a mes", sub: "Cuanto más rojo, más gasto", tot: 1, pie: resto ? 1 : 0, calor: [1, n], fuerte: n + 1, f: [["Categoría", ...ms.map((m) => mes(m.k)), "Total", "% del total"],
        ...lc.map(([c, t]) => [nom(c), ...ms.map((m) => e(m.cat[c] || 0)), {e: t, fx: (r, C) => `SUM(${C(1)}${r}:${C(n)}${r})`}, {pc: tc ? t / tc : 0, fx: (r, C, d, q) => `IF(${C(n + 1)}$${q}=0,0,${C(n + 1)}${r}/${C(n + 1)}$${q})`}]),
        ["Total", ...ms.map((m) => suma(lc.reduce((t, [c]) => t + (m.cat[c] || 0), 0))), suma(tc), ""],
        ...(resto ? [["Las demás", ...ms.map((m, j) => ({e: r2(lc.slice(top).reduce((t, [c]) => t + (m.cat[c] || 0), 0)), fx: (r, C, d) => `SUM(${C(j + 1)}${d[0] + top}:${C(j + 1)}${d[1]})`})), {e: r2(lc.slice(top).reduce((t, [, x]) => t + x, 0)), fx: (r, C, d) => `SUM(${C(n + 1)}${d[0] + top}:${C(n + 1)}${d[1]})`}, ""]] : [])]}]});

    // Inversiones: lo que se ha metido en cada producto y todas las operaciones
    const ops = vt.filter((m) => m.cat === "Inversión" && m.fc.startsWith(a)).sort((x, y) => x.fc.localeCompare(y.fc) || x.id.localeCompare(y.id)), pr = (m) => { const id = destino(m); return ps[id] && !ps[id].del ? ps[id] : null; };
    if (ops.length) {
      const x = invertido(ps, vt, a, hoy), j = x.l.length, cms = r2(ops.reduce((t, m) => t + (m.cms || 0), 0)), io = j ? 1 : 0, mesI = ms.some((m) => m.inv);
      const gm = {t: "Invertido cada mes", w: 3, k: "col", s: [{n: {h: "Resumen", ...zm(3, [0, 0])}, x: {h: "Resumen", ...zm(0)}, y: {h: "Resumen", ...zm(3)}, color: AZUL, neg: PLATA}]}, gp = {t: "En qué", w: 2, k: "bar", s: [{n: "Invertido", x: {t: 0, r: [1, j], c: [0, 0]}, y: {t: 0, r: [1, j], c: [1, 1]}, color: AZUL, neg: PLATA}]};
      o.push({n: "Inversiones", color: AZUL, tit: "Inversiones", sub: de, an: [190, 96, 90, 86, 96, 80, 96, 112, 122, 160],
        tar: [...(j ? [{t: "Invertido", color: AZUL, v: {t: 0, r: [j + 1, j + 1], c: [1, 1]}}] : []), {t: "Operaciones", color: TENUE, es: "n", v: {t: io, r: [ops.length + 1, ops.length + 1], c: [2, 2]}}, ...(cms ? [{t: "Comisiones", color: TENUE, v: {t: io, r: [ops.length + 1, ops.length + 1], c: [5, 5]}}] : [])],
        gr: [[...(mesI ? [gm] : []), ...(j > 1 ? [gp] : [])]].filter((f) => f.length),
        ta: [...(j ? [{tit: "En qué has invertido", sub: "Dinero nuevo que ha salido de tu banco", tot: 1, neg: [1], fuerte: 1, f: [["Producto", "Invertido"], ...x.l.map((p) => [p.nom, e(p.imp)]), ["Total", suma(x.tot)]]}] : []),
          {tit: "Operaciones", tot: 1, f: [["Producto", "Fecha", "Operación", "Unidades", "Precio", "Comisión", "Total", "Plataforma", "Código", "De dónde sale"], ...ops.map((m) => { const p = pr(m), id = destino(m) || "", u = m.uds ? puOp(m) : null; return [p ? p.nom : id.startsWith("s-") ? "Saldo en la plataforma" : m.com || "Sin asignar", {f: m.fc}, m.int ? "Intereses" : m.aju ? "Ajuste de saldo" : m.imp > 0 ? "Venta" : m.uds ? "Compra" : "Aportación", m.uds || "", u ? {p: u} : "", m.cms ? e(m.cms) : "", e(-m.imp), p && p.donde || plataforma(m.com) || "", p && p.tick || "", m.org === "plat" ? "Saldo de la plataforma" : m.org === "previa" ? "Ya la tenía" : "Cuenta del banco"]; }),
            ["Total", "", {tx: ops.length, fx: (r, C, d) => `COUNTA(${C(2)}${d[0]}:${C(2)}${d[1]})`}, "", "", suma(cms), suma(-ops.reduce((t, m) => t + m.imp, 0)), "", "", ""]]}]});
    }

    // Cartera: qué hay a final de año (o hoy) y cuánto valía al acabar cada mes
    const fin = a ? a + "-12-31" : hoy, t = fin < hoy ? fin : hoy, c = cartera(ps, vt, t), l = c.l.filter((p) => p.valor > 0.004 || p.real);
    if (l.length || c.saldos.length) {
      const q = l.length + c.saldos.length, puesto = r2(l.reduce((s, p) => s + p.coste, 0) + c.saldos.reduce((s, x) => s + x.valor - x.int, 0)), gana = r2(l.reduce((s, p) => s + p.gana, 0) + c.saldos.reduce((s, x) => s + x.int, 0)), m0 = a ? a + "-01" : [...vt.map((m) => m.k), ...Object.values(ps).flatMap((p) => p && !p.del ? [p.basef, ...Object.keys(p.val || {})].filter(Boolean).map((f) => f.slice(0, 7)) : [])].sort()[0], ev = [];
      for (let m = m0; m && m <= t.slice(0, 7); m = mesMas(m, 1)) { const f = `${m}-${String(diasMes(m)).padStart(2, "0")}`, z = cartera(ps, vt, f < t ? f : t); if (ev.length || z.valor > 0.004 || z.puesto > 0.004) ev.push([m, z.puesto, z.valor]); }
      const w = ev.length, zc = (c1) => ({t: 0, r: [1, q], c: [c1, c1]}), ze = (c1, r) => ({t: 1, r: r || [1, w], c: [c1, c1]}), vivos = [...l.map((p) => p.valor), ...c.saldos.map((x) => x.valor)], todo = vivos.every((x) => x > 0);
      const gl = {t: "Cómo ha ido, mes a mes", k: "linea", s: [{n: ze(2, [0, 0]), x: ze(0), y: ze(2), color: AZUL, area: 1}, {n: ze(1, [0, 0]), x: ze(0), y: ze(1), color: PLATA, raya: 1}]};
      const gb = {t: "Has puesto y valor", w: 3, k: "bar", filas: Math.max(16, Math.min(40, q * 3 + 5)), s: [{n: {t: 0, r: [0, 0], c: [6, 6]}, x: zc(0), y: zc(6), color: PLATA}, {n: {t: 0, r: [0, 0], c: [7, 7]}, x: zc(0), y: zc(7), color: AZUL}]}, gd = {t: "Reparto", w: 2, k: "dona", s: [{n: "Valor", x: zc(0), y: zc(7), colores: [...VARIOS, PLATA]}]};
      o.push({n: "Cartera", color: "2FA84F", tit: "Cartera", sub: `A ${largo(t)}`, an: [190, 176, 112, 90, 96, 90, 96, 96, 96, 76],
        tar: [["Valor", 7, AZUL], ["Has puesto", 6, TENUE], ["Ganancia", 8, gana < 0 ? ROJO : VERDE], ["Rentabilidad", 9, gana < 0 ? ROJO : VERDE]].map(([x, c1, color]) => ({t: x, color, rojo: c1 > 7, es: c1 > 8 ? "pc" : "", v: {t: 0, r: [q + 1, q + 1], c: [c1, c1]}})),
        gr: [...(w > 1 ? [[gl]] : []), ...(q > 1 || w < 2 ? [[gb, ...(todo && q > 1 && q <= 6 ? [gd] : [])]] : [])],
        ta: [{tit: "Lo que tienes", tot: 1, neg: [8, 9], fuerte: 7, f: [["Producto", "Tipo", "Plataforma", "Unidades", "Precio medio", "Precio", "Has puesto", "Valor", "Ganancia", "%"], ...l.map((p) => [p.nom, p.tipo || "", p.donde || "", p.uds || "", p.medio ? {p: p.medio} : "", p.precio ? {p: p.precio} : "", e(p.coste), e(p.valor), e(p.gana), p.pct == null ? "" : {pc: p.pct / 100}]), ...c.saldos.map((x) => [x.nom, "Saldo sin invertir", x.nom, "", "", "", e(x.valor - x.int), e(x.valor), e(x.int), ""]), ["Total", "", "", "", "", "", suma(puesto), suma(c.valor), suma(gana), {pc: (c.pct || 0) / 100, fx: (r, C) => `IF(${C(7)}${r}-${C(8)}${r}>0,${C(8)}${r}/(${C(7)}${r}-${C(8)}${r}),0)`}]]},
          ...(w ? [{tit: "Al acabar cada mes", neg: [3], fuerte: 2, f: [["Mes", "Has puesto", "Valor", "Ganancia"], ...ev.map(([m, x, y]) => [mes(m), e(x), e(y), {e: r2(y - x), fx: (r, C) => `${C(2)}${r}-${C(1)}${r}`}])]}] : [])]});
    }
    return o;
  }
  // Comercios que ninguna regla reconoce, para preguntar una vez qué son. Nunca Bizums ni transferencias
  function sinCategoria(movs) {
    const s = new Map();
    for (const m of movs) if (m.duda && !m.del && !esBizum(m) && !/(^| )(transferencia|transf|traspaso)( |$)/.test(clave(m.c))) { const k = claveCom(m.c), e = s.get(k) || {k, com: m.com, c: m.c, n: 0, tot: 0, uf: "", ids: []}; e.n++; e.tot = r2(e.tot - m.imp); if (m.fc > e.uf) { e.uf = m.fc; e.c = m.c; } e.ids.push(m.id); s.set(k, e); }
    return [...s.values()].sort((a, b) => b.tot - a.tot);
  }
  // Reglas que se deducen de lo ya guardado: comercios que hoy se clasificarían de otra forma. Sirve al traer una copia de otra versión
  function reglasDe(movs, reglas) {
    const o = {}, v = new Map(); for (const m of [...movs].sort((a, b) => a.fc.localeCompare(b.fc))) if (m.o === "b" && !m.del && !m.duda && !m.ap && m.c && !m.bz && !esBizum(m) && !m.inv && esGasto(m) && m.imp < 0) v.set(claveCom(m.c), m);
    for (const [k, m] of v) { if (!k || (reglas && reglas[k]) || /(^| )(transferencia|transf|traspaso|cajero|reintegro)( |$)/.test(clave(m.c))) continue; const c = clasificar({c: m.c, imp: m.imp}, null); if (c.duda || c.cat !== m.cat || c.com !== m.com) o[k] = {cat: m.cat, com: m.com}; }
    return o;
  }
  return {corrigeCobros, tarta, objetivo, repartoInv, inversionMes, aportes, reune, evolucion, prevision, posiblesFijos, flujoSaldo, interesTAE, titulos, leerHist, catHist, deHist, reglasHist, cuentaDe, traspasos, saldoCuenta, CLAVES, esIng, esCatGasto, catDe, ordenCats, reparto, interpreta, leerBBVA, puntuales, primerMes, alias, isin, codigo, r8, PLATS, plataforma, idSaldo, destino, GASTO, COBRO, NEUTRO, CATS, clave, claveCom, r2, dn, nd, masDias, masMeses, mesMas, diasMes, fecha, numero, huella, esN43, leerN43, filasCSV, leerFilas, comercio, porRegla, clasificar, esBizum, esCompra, ponFechaCompra, preparar, casar, vista, resumen, fijos, proximos, calderilla, candidatos, propuesta, plan, acumulado, proponer, historico, producto, cartera, serieCartera, hojas, invertido, reglasDe, sinCategoria, esGasto, esNeutro};
});
