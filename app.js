/* Gastos · pantalla y funcionamiento. Los cálculos están en logica.js (objeto L) y el guardado, en almacen.js. */
{
const VER = "270102-dinerico20"; // lo pone hacer.sh
const $ = (id) => document.getElementById(id);
const E = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const F0 = new Intl.NumberFormat("es-ES", {style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always"}), F2 = new Intl.NumberFormat("es-ES", {style: "currency", currency: "EUR", minimumFractionDigits: 2, useGrouping: "always"});
const eu = (n) => F0.format(Math.round(n) || 0), ec = (n) => F2.format(n || 0);
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const loc = (f, o) => { const [y, m, d] = f.split("-").map(Number); return new Date(y, m - 1, d || 1).toLocaleDateString("es-ES", o); };
const pc = (n) => (n > 0 ? "+" : "") + n.toLocaleString("es-ES", {maximumFractionDigits: 1, minimumFractionDigits: 1}) + "\u00a0%";
const mesL = (k) => { const t = loc(k, {month: "long"}); return t; }, Mes = (k) => { const t = mesL(k); return t[0].toUpperCase() + t.slice(1) + " " + k.slice(0, 4); };
const dia = (f) => loc(f, {day: "numeric", month: "short"}).replace(".", "");
const diaL = (f) => { const d = L.dn(hoy()) - L.dn(f); return d === 0 ? "Hoy" : d === 1 ? "Ayer" : (([a, ...r]) => a.toUpperCase() + r.join(""))(loc(f, {weekday: "long", day: "numeric", month: "long"})); };
const nombreCat = (c) => aj.cats?.c?.[c]?.nom || (/^c[gi]-/.test(c) ? "Sin nombre" : c === "Transporte" ? "Gasolina" : c); // «Transporte» es el nombre interno: lo reconoce la app sola y se enseña como Gasolina
const catsDe = (t, base) => L.ordenCats(aj.cats, t, base || (t === "g" ? freq() : L.COBRO));

// ---------- guardado: cada cambio se anota primero en una cola, por si la app se cierra a medias, y de ahí pasa al almacén del móvil ----------
const COLA = "gastos-cola-v1";
const marca = (k, v) => { try { if (v === undefined) return localStorage.getItem("gastos-" + k); v === null ? localStorage.removeItem("gastos-" + k) : localStorage.setItem("gastos-" + k, v); } catch {} return null; };
let remoto = {}, cola = [], demo = null, col = null, listo = false, fallo = "", vaciando = false;
try { cola = JSON.parse(localStorage.getItem(COLA) || "[]"); } catch { cola = []; }
const esObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const fus = (a, b) => { const o = {...a}; for (const k in b) o[k] = esObj(b[k]) ? fus(esObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
const inverso = (a, p) => { const o = {}; for (const k in p) o[k] = esObj(p[k]) && esObj(a?.[k]) ? inverso(a[k], p[k]) : a?.[k] ?? null; return o; };
const persiste = () => { try { localStorage.setItem(COLA, JSON.stringify(cola)); return true; } catch { return false; } };
function docs() { if (demo) return demo; let d = remoto; for (const x of cola) d = {...d, [x.d]: fus(d[x.d] || {}, x.p)}; return d; }
let D = {}, aj = {}, inv = {}, taes = {}, todos = [], casa = {}, V = [], VT = [], porId = new Map();
function calcula() {
  D = docs(); aj = D.ajustes || {}; inv = D.inversiones?.p || {}; taes = D.inversiones?.t || {}; todos = []; casa = {};
  for (const d in D) if (d.startsWith("m-")) for (const [id, m] of Object.entries(D[d]?.movs || {})) if (m && m.fc) { todos.push({...m, id, cat: L.catDe(m.cat, aj.cats?.c)}); casa[id] = d; }
  L.corrigeCobros(todos);
  aspecto(); CA = BZ = null; VT = L.vista(todos); V = VT.filter((m) => !m.org); /* lo comprado con saldo de la plataforma no pasa por el banco */ porId = new Map(VT.map((m) => [m.id, m]));
  const nm = V.filter((m) => m.cat === "Nómina"); L.puntuales(V, aj.nomina || (nm.length ? nm.reduce((a, m) => a + m.imp, 0) / nm.length : 0), L.fijos(V, aj.fijos, hoy()));
}
function guarda(ps, msg) {
  ps = ps.filter((x) => Object.keys(x.p).length).map((x) => ({d: x.d, p: JSON.parse(JSON.stringify(x.p))})); if (!ps.length) return;
  const inv = ps.map((x) => ({d: x.d, p: inverso(D[x.d], x.p)}));
  aplica(ps); if (msg) toast(msg, () => { if (OR) cierra(); aplica(inv); if (CE) pintaCE(); toast("Deshecho"); });
}
function aplica(ps, callado) {
  if (demo) for (const x of ps) demo[x.d] = fus(demo[x.d] || {}, x.p);
  else { for (const x of ps) { const u = cola.at(-1); if (u && u.d === x.d && !(vaciando && cola.length === 1)) u.p = fus(u.p, x.p); else cola.push(x); } persiste(); vacia(); if (!callado) marca("tocado", 1); }
  calcula(); pintar(callado);
}
async function vacia() {
  if (vaciando || !col || !cola.length) return pintaEstado();
  vaciando = true;
  try { while (cola.length) { const {d, p} = cola[0]; await col.guarda(d, p); remoto = {...remoto, [d]: fus(remoto[d] || {}, p)}; cola.shift(); persiste(); } fallo = ""; }
  catch { fallo = "lleno"; }
  vaciando = false; pintaEstado();
}
const parche = (id, p) => ({d: casa[id], p: {movs: {[id]: p}}});
function pintaEstado() {
  const t = demo ? "Datos inventados: no se guarda nada" : fallo === "sin" ? "Este navegador no deja guardar datos. Abre la app desde la pantalla de inicio." : fallo ? "Hay cambios que no se han podido guardar. Haz una copia de seguridad en Ajustes." : !listo ? "Abriendo tus datos…" : "Guardado en este móvil";
  $("estado").textContent = t; const e = $("estado2"); if (e) e.textContent = t;
}

// ---------- estado de la pantalla ----------
const S = {v: "resumen", k: hoy().slice(0, 7), a: hoy().slice(0, 4), hc: "", q: "", cat: "", cu: "", tipo: "todos", n: 80, r: "todo", tc: false, d: "gas"};
const ini = () => demo ? "0000-00" : aj.desde || hoy().slice(0, 7); // primer mes que cuenta para el plan; lo anterior es historial
const SEC = [["resumen", "Inicio"], ["movimientos", "Gastos"], ["inversiones", "Inversiones"], ["cuentas", "Cuentas"], ["historico", "Histórico"], ["bizums", "Bizums"], ["fijos", "Fijos y recortes"], ["plan", "Planes"], ["ajustes", "Ajustes"]];
const ICO = {cuentas: "M3 10l9-6 9 6zM6 10v7M10 10v7M14 10v7M18 10v7M3 20h18", resumen: "M4 5h7v8H4zM13 5h7v5h-7zM4 16h7v3H4zM13 13h7v6h-7z", movimientos: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01", inversiones: "M3 17l6-6 4 4 8-9M15 6h6v6", mas: "M12 3a9 9 0 100 18 9 9 0 000-18zM8 12h.01M12 12h.01M16 12h.01", historico: "M4 20V10M10 20V4M16 20v-7M21 20H3", bizums: "M7 7h12l-3-3M17 17H5l3 3", fijos: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", plan: "M12 3a9 9 0 109 9h-9zM16 3.9A9 9 0 0120.1 8H16z", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5", gasto: "M6 8h12l1 12H5zM9 8V6a3 3 0 016 0v2", cobro: "M12 4v12M7 11l5 5 5-5M5 20h14", orden: "M4 7h16M7 12h10M10 17h4", cartera: "M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H4zM4 7V5h12v2M16 13.5h.01", mas2: "M12 5v14M5 12h14", lupa: "M11 5a6 6 0 100 12 6 6 0 000-12zM20 20l-4.5-4.5", subir: "M12 16V4M7 9l5-5 5 5M4 20h16"};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[n]}"/></svg>`;
const bzLibres = () => V.filter((m) => m.cat === "Cobros por Bizum" && !m.un && !m.ok).sort((a, b) => b.fc.localeCompare(a.fc));
let BZ = null; function bzPropuestas() { if (BZ) return BZ; const x = L.reparto(V), g = (i) => porId.get(i); return BZ = {grupos: x.grupos.map(({ms, bs}) => ({ms: ms.map(g), m: g(ms[0]), bs: bs.map(g)})).sort((a, b) => b.m.fc.localeCompare(a.m.fc)), solos: x.solos.map(g).sort((a, b) => b.fc.localeCompare(a.fc))}; }
const bzTotal = ({ms}) => L.r2(-ms.reduce((a, m) => a + m.neto, 0)), bzIds = (l) => l.map((x) => x.id).join(","), bzQueda = (x) => Math.max(0, L.r2(bzTotal(x) - x.bs.reduce((a, b) => a + b.imp, 0)));
const PM = () => L.primerMes(todos), normal = () => V.filter((m) => !m.pt); // lo normal: sin gastos puntuales
let CA = null; const cart = () => CA ||= L.cartera(inv, VT, hoy());
function nav() {
  const n = bzPropuestas().grupos.reduce((a, g) => a + g.bs.length, 0);
  $("nav").innerHTML = SEC.map(([v, t]) => `<a href="#${v}" ${S.v === v ? 'aria-current="page"' : ""}>${ic(v)}${t}${v === "bizums" && n ? `<span class="gl num">${n}</span>` : ""}</a>`).join("");
  // La barra se construye una vez para que la gota se deslice de una pestaña a otra
  const T = [["resumen", "Inicio"], ["movimientos", "Gastos"], null, ["inversiones", "Inversiones"], ["mas", "Más"]], b = $("barra"), act = T.findIndex((x) => x && (x[0] === S.v || (x[0] === "mas" && !["resumen", "movimientos", "inversiones"].includes(S.v))));
  if (!b.firstChild) b.innerHTML = '<span class="gota" aria-hidden="true"></span>' + T.map((x) => x ? `<a href="#${x[0]}">${ic(x[0])}${x[1]}</a>` : `<button data-a="mas" aria-label="Añadir" aria-haspopup="true" aria-expanded="false">${ic("mas2")}</button>`).join("");
  [...b.children].slice(1).forEach((x, i) => { if (x.matches("a")) i === act ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"); });
  const g = b.firstChild, de = g.dataset.i; g.dataset.i = act; g.style.transform = `translateX(${act * 100}%)`;
  if (de != null && +de !== act && !matchMedia("(prefers-reduced-motion:reduce)").matches) { const n = Math.abs(act - de); g.animate([{transform: `translateX(${de * 100}%)`}, {transform: `translateX(${(+de + act) * 50}%) scale(${1 + n * 0.16},.84)`, offset: 0.42}, {transform: `translateX(${act * 100}%) scale(.93,1.07)`, offset: 0.76}, {transform: `translateX(${act * 100}%)`}], {duration: 380 + n * 50, easing: "cubic-bezier(.35,.6,.35,1)"}); }
}
const tit = (t, x) => `<div class="tit"><h1>${t}</h1>${x || ""}</div>`;
const pasoMes = () => `<div class="paso2"><button data-a="mes" data-n="-1" aria-label="Mes anterior">‹</button><span>${loc(S.k, {month: "short"}).replace(".", "")} ${S.k.slice(0, 4)}</span><button data-a="mes" data-n="1" aria-label="Mes siguiente">›</button></div>`;
const cb = (i, c, t, d, h) => h ? `<a class="cb" style="--t:var(--${c})" href="#${h}">${ic(i)}<span>${t}</span><span class="ch">${d || ""}</span></a>` : `<div class="cb" style="--t:var(--${c})">${ic(i)}<span>${t}</span>${d ? `<span>${d}</span>` : ""}</div>`;
const pil = (g, t) => `<span class="pil num ${g < 0 ? "x" : g > 0 ? "" : "n"}">${t}</span>`;
function spark(v, c) { if (v.length < 2) return "<svg></svg>"; const a = Math.min(...v), b = Math.max(...v), y = (z) => 37 - ((z - a) / ((b - a) || 1)) * 34, d = v.map((z, i) => `${i ? "L" : "M"}${(i / (v.length - 1) * 100).toFixed(1)} ${y(z).toFixed(1)}`).join(""); return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L100 40L0 40Z" fill="${c}" opacity=".14"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`; }

let sucio = false;
function pintar(remota) {
  const a = document.activeElement; if (remota && a && $("main").contains(a) && a.matches("input,select,textarea")) { sucio = true; return; }
  if (remota && $("fbi")) return; // no borra lo que estés escribiendo en la bienvenida
  document.body.classList.toggle("fuera", !demo && (puertaPuesta || (listo && nuevo0())));
  sucio = false; const foco = a?.dataset?.a && $("main").contains(a) ? [a.dataset.a, a.dataset.id || a.dataset.n || ""] : null;
  $("cinta").hidden = !demo; nav(); pintaEstado();
  const vacio = !todos.length && !demo;
  $("main").innerHTML = puertaPuesta && !demo ? puerta() : !listo && vacio ? `${tit("Dinerico")}<p class="mut">Abriendo tus datos…</p>` : !demo && nuevo0() ? bienvenida() : vacio && ["resumen", "movimientos", "bizums", "historico", "fijos"].includes(S.v) ? inicio() : ({resumen, movimientos, bizums, historico, inversiones, cuentas: vCuentas, fijos: vFijos, plan: vPlan, ajustes: vAjustes, mas: vMas}[S.v] || resumen)();
  if (S.v === "historico") $("main").querySelector(".una [aria-pressed=true]")?.scrollIntoView({block: "nearest", inline: "center"});
  if (S.v === "historico" && !window.Excel) setTimeout(() => trae().catch(() => {}), 400); // listo de antemano: el iPhone solo deja compartir justo después de tocar
  if (S.v === "resumen") { dibuja(); dibujaEvo(); } if (S.v === "inversiones") dibujaInv(); if (foco) [...$("main").querySelectorAll(`[data-a="${foco[0]}"]`)].find((x) => (x.dataset.id || x.dataset.n || "") === foco[1])?.focus({preventScroll: true});
}
$("main").addEventListener("focusout", () => setTimeout(() => sucio && pintar(true), 50));

// La app solo se usa instalada: en el iPhone, Safari y la app de la pantalla de inicio guardan los datos por separado
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), ANDROID = /Android/.test(navigator.userAgent);
const instalada = () => navigator.standalone === true || ["standalone", "fullscreen", "minimal-ui"].some((m) => matchMedia(`(display-mode:${m})`).matches);
let puertaPuesta = !instalada() && !(marca("aqui") && !IOS), avisoInst = null;
const nuevo0 = () => !todos.length && !aj.desde && !Object.keys(inv).length;
const COMP = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-4px"><path d="M12 15V3M8 6.5L12 3l4 3.5M7 10H5v11h14V10h-2"/></svg>`;
function puerta() {
  const pa = IOS ? [`Toca <b>Compartir</b> ${COMP}. Si no lo ves, está dentro del botón <b>···</b>.`, "Elige <b>Añadir a pantalla de inicio</b>. Quizá tengas que bajar o tocar «Ver más».", "Si aparece <b>Abrir como app web</b>, déjalo activado y toca <b>Añadir</b>.", "Cierra esto y abre <b>Dinerico</b> desde la pantalla de inicio."] : ANDROID ? ["Abre el menú <b>⋮</b> del navegador.", "Elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b>.", "Abre <b>Dinerico</b> desde la pantalla de inicio."] : ["Abre esta misma dirección en el <b>móvil</b>.", "Sigue los pasos que verás allí para añadirla a la pantalla de inicio."];
  return `<div class="ini"><img src="iconos/192.png" width="84" height="84" alt="" style="border-radius:20px"><h1>Instala Dinerico en tu móvil</h1><p class="mut">No hay que registrarse. Tus datos se quedan en este móvil y funciona sin conexión.</p>
  <section class="sec" style="grid-template-columns:minmax(0,1fr)"><ol class="pasos">${pa.map((x) => `<li><span>${x}</span></li>`).join("")}</ol>${avisoInst ? `<button class="b p" data-a="instalar">Instalar</button>` : ""}</section>
  <button class="b t" data-a="demo">Ver antes la app con datos inventados</button>${IOS ? "" : `<button class="b t" data-a="aqui">Usarla en este navegador</button>`}</div>`;
}
function bienvenida() {
  const k = hoy().slice(0, 7), pre = +hoy().slice(8) > 20 ? 1 : 0;
  return `<form class="ini" id="fbi" autocomplete="off" novalidate><h1>Vamos a prepararla</h1><p class="mut">Tarda un momento y todo se puede cambiar luego.</p>
  <div class="gru">${fr("Nómina al mes", `<input id="bi-n" inputmode="decimal" placeholder="Neta, opcional">`)}${fr("Quiero invertir", `<input id="bi-i" inputmode="decimal" placeholder="Al mes, opcional">`)}${fr("Quiero guardar", `<input id="bi-m" inputmode="decimal" placeholder="Al mes, opcional">`)}${fr("Contar desde", `<select id="bi-d">${[1, 0, -1, -2, -3].map((n) => L.mesMas(k, n)).map((x, i) => `<option value="${x}" ${i === 1 - pre ? "selected" : ""}>${Mes(x)}</option>`).join("")}</select>`)}</div>
  <p class="mut peq" style="padding:0 6px">Lo anterior a ese mes sirve de historial: detecta tus pagos fijos y tu gasto normal.</p>
  <button class="b p">Empezar</button>
  <section class="sec" style="grid-template-columns:minmax(0,1fr)"><h2>¿Ya usabas la app?</h2><p class="mut">Trae tu copia de seguridad y sigues donde estabas.</p><button type="button" class="b" data-a="restaurar">Traer una copia</button></section>
  <button type="button" class="b t" data-a="demo">Ver la app con datos inventados</button></form>`;
}
$("main").addEventListener("submit", (e) => {
  e.preventDefault(); if (e.target.id !== "fbi") return; const p = {desde: $("bi-d").value};
  for (const [i, c] of [["bi-n", "nomina"], ["bi-i", "invertir"], ["bi-m", "meta"]]) { const t = $(i).value.trim(); if (!t) continue; const v = L.numero(t); if (!(v >= 0)) return invalida($(i), "Escribe solo la cantidad, por ejemplo 1500"); p[c] = L.r2(v); }
  document.activeElement?.blur(); guarda([{d: "ajustes", p}]); scrollTo(0, 0);
});

function inicio() {
  const p = (i, c, t, d, b) => `<section class="sec"><span class="ic" style="--t:var(--${c})">${ic(i)}</span><div><h2>${t}</h2><p class="mut">${d}</p></div>${b}</section>`;
  return `<div class="ini"><h1>Tus gastos, bien contados</h1>
  ${p("subir", "boton", "Sube los últimos meses del banco", "Descarga en Excel los movimientos de tu cuenta de BBVA y elígelo aquí, o compártelo con Dinerico. Con dos o tres meses detecta tus pagos fijos y te propone presupuestos.", '<button class="b p" data-a="subir">Subir fichero</button>')}
  ${p("gasto", "rojob", "Apunta cada gasto al pagar", "Cuando subas el fichero, se une con el cargo y no se cuenta dos veces.", '<button class="b" data-a="nuevo">Apuntar gasto</button>')}
  ${p("plan", "verdeb", "Reparte tu mes", "Decide cuánto inviertes y cuánto guardas, y verás cuánto puedes gastar.", '<a class="b" href="#plan">Hacer el plan</a>')}</div>`;
}
// Copia semanal: los datos solo están aquí, así que perder el móvil sin copia es perderlo todo
const diasCopia = () => marca("copia") ? L.dn(hoy()) - L.dn(marca("copia")) : null;
const tocaCopia = () => !demo && marca("tocado") && todos.length > 4 && (diasCopia() == null || diasCopia() >= 7) && !((marca("copialuego") || "") > hoy());
const tCopia = () => { const d = diasCopia(); return d == null ? "Aún no has hecho ninguna copia" : `Última copia: ${d <= 0 ? "hoy" : d === 1 ? "ayer" : `hace ${d} días`}`; };

// ---------- situación actual: todo lo que tienes hoy, agrupado por sitio ----------
// El color es de cada sitio, no de su puesto en la lista. A partir del sexto van en gris
const colores = (ks) => { const o = {}; ks.forEach((k, i) => o[k] = `var(--s${i < 5 ? i + 1 : 0})`); return o; };
const barraR = (l) => { const t = l.reduce((a, x) => a + Math.max(0, x.v), 0); return t > 0 && l.filter((x) => x.v > 0).length > 1 ? `<div class="rep" aria-hidden="true">${l.filter((x) => x.v > 0).map((x) => `<i style="width:${x.v / t * 100}%;background:${x.c}"></i>`).join("")}</div>` : ""; };
function sitios() {
  const c = cart(), m = new Map(), en = (nom) => { const k = L.clave(nom); if (!m.has(k)) m.set(k, {k, nom, v: null, gana: 0, coste: 0, ps: []}); return m.get(k); }, pon = (s, p) => { s.ps.push(p); if (p.v != null) s.v = L.r2((s.v || 0) + p.v); if (p.coste) { s.gana = L.r2(s.gana + p.gana); s.coste = L.r2(s.coste + p.coste); } };
  for (const x of cuentas()) pon(en(x[1].nom), {t: "Cuenta", v: saldoCu(x), a: "cuenta", id: x[0]}); const nc = m.size;
  for (const x of c.saldos) pon(en(x.nom), {t: "Cuenta", v: x.valor, gana: x.int, coste: x.valor - x.int, a: "saldoplat", id: x.id});
  for (const p of c.l) if (Math.abs(p.valor) > 0.004) pon(en(p.donde || p.nom), {t: p.nom, v: p.valor, gana: p.lat, coste: p.coste, a: "prod", id: p.id});
  const l = [...m.values()], co = colores([...l.slice(0, nc), ...l.slice(nc).sort((a, b) => a.nom.localeCompare(b.nom))].map((x) => x.k)); for (const x of l) x.c = co[x.k]; return l;
}
function situacion() {
  const l = sitios(), t = L.r2(l.reduce((a, x) => a + (x.v || 0), 0)), sin = l.filter((x) => x.ps.some((p) => p.v == null)), c = cart(), pu = (x) => x.ps.some((p) => p.a === "cuenta" && p.id === PR) ? 0 : x.k === "trade republic" ? 1 : x.k === "myinvestor" ? 2 : 3, or = [...l].sort((a, b) => pu(a) - pu(b) || (b.v ?? -1e9) - (a.v ?? -1e9)); // primero BBVA, Trade Republic y MyInvestor; lo demás, por cantidad
  const der = (v, g, co, ch) => `<span class="num" ${v == null ? 'style="color:var(--mut)"' : ""}><b class="${ch ? "ch" : ""}">${v == null ? "Sin saldo" : ec(v)}</b>${co > 0 && Math.abs(g) > 0.004 ? `<small class="${g < 0 ? "mal" : "bien"}">${g > 0 ? "+" : ""}${ec(g)}</small>` : ""}</span>`;
  const fl = or.map((x) => { const pt = `<i class="pt" style="background:${x.c}"></i>`, pr = t > 0 && x.v > 0 && l.length > 1 ? `${Math.round(x.v / t * 100)} % del total` : ""; if (x.ps.length < 2) { const p = x.ps[0]; return `<button class="li con" data-a="${p.a}" data-id="${E(p.id)}"><span>${pt}</span><span><b>${E(x.nom)}</b><small>${[p.t !== x.nom ? E(p.t) : "", pr].filter(Boolean).join(" · ")}</small></span>${der(x.v, x.gana, x.coste, 1)}</button>`; }
    return `<details class="sit"><summary class="li con"><span>${pt}</span><span><b>${E(x.nom)}</b><small>${[E(x.ps.slice(0, 2).map((p) => p.t).join(", ")) + (x.ps.length > 2 ? ` y ${x.ps.length - 2} más` : ""), pr].filter(Boolean).join(" · ")}</small></span>${der(x.v, x.gana, x.coste, 1)}</summary><div class="hijos">${x.ps.map((p) => `<button class="li" data-a="${p.a}" data-id="${E(p.id)}"><span>${E(p.t)}</span>${der(p.v, p.gana, p.coste)}</button>`).join("")}</div></details>`; }).join("");
  return `<section class="sec">${cb("cartera", "ac", "Lo que tienes hoy", "")}<p class="gn num ${t < 0 ? "mal" : ""}" style="font-size:clamp(42px,12vw,64px)">${ec(t)}</p>${c.hay && Math.abs(c.gana) > 0.004 ? `<p class="fila">${pil(c.gana, `${c.gana > 0 ? "+" : ""}${ec(c.gana)}`)}<span class="mut">ganado en inversiones</span></p>` : ""}${barraR(or.map((x) => ({v: x.v || 0, c: x.c})))}<div>${fl}</div>${sin.length ? `<p class="mut peq">${sin.length === 1 ? `Toca ${E(sin[0].nom)} para poner su saldo.` : "Toca las que no tienen saldo para ponerlo."}</p>` : ""}</section>`;
}
// ---------- evolución y previsión: una sola gráfica, lo que tuviste y lo que tendrás ----------
let EV = null; const RE = [["6m", "6 M", 183], ["1a", "1 A", 365], ["todo", "Todo", 0]];
// Cambiar cuánto se invierte. La primera vez, lo que se quería ahorrar deja de incluirlo: el total apartado no cambia
const ponInv = (n) => ({invertir: n, ...(!L.repartoInv(aj, inv).hay && aj.meta > 0 && n > 0 ? {meta: L.r2(Math.max(0, aj.meta - n)) || null} : {})});
const msgInv = (p) => "meta" in p ? `Guardas ${eu(p.meta || 0)} e inviertes ${eu(p.invertir)}: antes iban juntos` : "Guardado";
function repForm() {
  form = null; quitaToast(); const ya = new Set(L.repartoInv(aj, inv).l.map((x) => x.id)), cs = misCtas().map((i) => [i, `Cuenta de ${nomCta(i)}`]), ot = [...cs, ...prods().map(([i, p]) => [i, p.nom])].filter(([i]) => !ya.has(i));
  abre(`<form id="frp" autocomplete="off" novalidate>${cabD("Añadir al plan", "Guardar")}<div class="cu"><p class="et">¿Dónde lo pones?</p><div class="chips">${[...ot, ["nuevo", ot.length ? "＋ Otra" : "＋ Nueva"]].map(([v, t]) => `<label><input type="radio" name="rp" value="${E(v)}" ${ot.length ? "" : "checked"}>${E(t)}</label>`).join("")}</div><div class="gru nu">${fr("Nombre", `<input id="rp-n" maxlength="60" placeholder="Fondo, ETF, empresa…">`)}</div><div class="gru">${fr("Cada mes", `<input id="rp-i" inputmode="decimal" placeholder="100,00 €">`)}</div><p class="mut peq nu" style="padding:0 6px">Aún no la tienes: el resto de sus datos los pondrás al apuntar la primera compra.</p></div></form>`);
}
function guardaRep(f) {
  const v = new FormData(f).get("rp"); if (!v) return toast("Elige dónde"); const nom = $("rp-n").value.trim(), n = L.numero($("rp-i").value); if (v === "nuevo" && !nom) return invalida($("rp-n"), "Ponle un nombre"); if (!(n > 0)) return invalida($("rp-i"), "Escribe cuánto, por ejemplo 100");
  const rp = L.repartoInv(aj, inv), imp = L.r2(n), p = ponInv(Math.max(rp.pide, L.r2(rp.suma + imp))), cta = esCta(v) && {nom: nomCta(v)}; cierra(); guarda([{d: "ajustes", p: {...p, rep: {[v === "nuevo" ? "n-" + Date.now().toString(36) : v]: {imp, ...(v === "nuevo" ? {nom} : cta ? {nom: cta.nom} : {})}}}}], msgInv(p));
}
const pagadas = (bs) => L.reune(bs, todos, inv).flatMap((r) => r.ms.map((m) => parche(m.id, {org: "plat"}))); // compras ya apuntadas que paga una transferencia a su plataforma
function evo() {
  if (EV?.v === V && EV.h === hoy()) return EV; const l = L.evolucion(inv, V, VT, cuentas(), hoy()), p = l.length ? L.prevision(V, aj, hoy(), 3, l.at(-1).v) : null;
  return EV = {v: V, h: hoy(), l, p, fut: p?.l || []};
}
function secEvo() {
  const {l, p, fut} = evo(); if (l.length < 2) return ""; const u = l.at(-1), fin = fut.at(-1), dif = fin ? L.r2(fin.v - u.v) : 0, mes = (f) => loc(f, {day: "numeric", month: "long"}), larga = L.dn(u.f) - L.dn(l[0].f);
  const fm = new Map(); for (const x of [...l, ...fut.slice(1)]) fm.set(x.f.slice(0, 7), {...x, pre: x.f > u.f}); const ks = [...fm.keys()].sort(), filas = ks.map((k, i) => ({k, ...fm.get(k), d: i ? L.r2(fm.get(k).v - fm.get(ks[i - 1]).v) : null})).slice(-16).reverse();
  return `<section class="sec">${cb("historico", "ac", "Evolución y previsión", "")}${fin ? `<p class="h2g num">Unos ${eu(fin.v)}</p><p class="mut">el ${mes(fin.f)}, si sigues como hasta ahora: <b class="num ${dif < 0 ? "mal" : "bien"}">${dif > 0 ? "+" : ""}${eu(dif)}</b> respecto a hoy.</p>` : `<p class="mut">${p?.sin ? `Pon tu nómina en <a href="#plan" style="color:var(--ac)">Planes</a> y verás también la previsión.` : "La previsión aparecerá cuando haya un mes completo."}</p>`}
  <svg id="grafe" class="graf" role="img" aria-label="Tu dinero en total: ${E(ec(l[0].v))} el ${dia(l[0].f)}, ${E(ec(u.v))} hoy${fin ? ` y unos ${E(eu(fin.v))} previstos el ${dia(fin.f)}` : ""}"></svg>${fin ? `<p class="fila peq mut" style="gap:14px"><span><svg width="22" height="8" aria-hidden="true"><path d="M1 4H21" stroke="var(--ac)" stroke-width="3" stroke-linecap="round"/></svg> Lo que tuviste</span><span><svg width="22" height="8" aria-hidden="true"><path d="M2 4H21" stroke="var(--ac)" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"/></svg> Previsión</span></p>` : ""}
  ${larga > 183 ? `<div class="seg">${RE.filter(([v, , n]) => !n || larga > n).map(([v, t]) => `<button data-a="rangoe" data-id="${v}" aria-pressed="${rangoE(larga) === v}">${t}</button>`).join("")}</div>` : ""}
  <details><summary style="cursor:pointer;color:var(--ac)">Ver mes a mes</summary><div class="lis" style="margin-top:8px">${filas.map((x) => `<div class="li"><span>${Mes(x.k)}${x.pre ? ` <span class="mut peq">previsto</span>` : ""}</span><span class="num"><b>${x.pre ? eu(x.v) : ec(x.v)}</b>${x.d == null ? "" : `<small class="${x.d < 0 ? "mal" : "bien"}">${x.d > 0 ? "+" : ""}${eu(x.d)}</small>`}</span></div>`).join("")}</div></details>
  ${fin ? `<details><summary style="cursor:pointer;color:var(--ac)">Cómo se calcula</summary><div class="lis" style="margin-top:8px">${[["Nómina", p.nom], ["Pagos fijos, de media", -p.fijo], ["Resto de gastos, lo normal", -p.otro]].map(([t, v]) => `<div class="li"><span>${t}</span><span class="num">${v > 0 ? "+" : ""}${eu(v)} al mes</span></div>`).join("")}</div><p class="mut peq" style="margin-top:8px">Cada pago fijo se resta entero el día que toca. No cuenta ingresos extra, intereses ni lo que suban o bajen tus inversiones.</p></details>` : ""}</section>`;
}
const rangoE = (larga) => { const r = RE.find(([v]) => v === (S.re || "1a")); return r[2] && larga > r[2] ? r[0] : "todo"; };
function dibujaEvo() {
  const s = $("grafe"); if (!s) return; const {l, fut} = evo(), r = RE.find(([v]) => v === rangoE(L.dn(l.at(-1).f) - L.dn(l[0].f))), ds = r[2] ? L.masDias(hoy(), -r[2]) : "", a = l.filter((z) => z.f >= ds), b = fut, tt = [...a, ...b.slice(1)];
  const W = s.clientWidth || 600, H = 200, mx = Math.max(...tt.map((z) => z.v)), mn = Math.min(...tt.map((z) => z.v)), lo = mn - (mx - mn) * 0.15, a0 = L.dn(tt[0].f), a1 = L.dn(tt.at(-1).f), x = (f) => ((L.dn(f) - a0) / ((a1 - a0) || 1)) * (W - 12) + 6, y = (v) => H - 26 - ((v - lo) / ((mx - lo) || 1)) * (H - 66), cam = (q) => q.map((z, i) => `${i ? "L" : "M"}${x(z.f).toFixed(1)} ${y(z.v).toFixed(1)}`).join(""), u = a.at(-1), f = b.at(-1), fm = (z) => loc(z, {day: "numeric", month: "short", ...(a1 - a0 > 300 ? {year: "2-digit"} : {})}).replace(/\./g, ""), X = x(u.f);
  s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.innerHTML = `<defs><linearGradient id="ge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ac)" stop-opacity=".26"/><stop offset="1" stop-color="var(--ac)" stop-opacity="0"/></linearGradient></defs><path d="${cam(a)}L${X} ${H - 26}L${x(a[0].f)} ${H - 26}Z" fill="url(#ge)"/>${f ? `<path d="M${X} 24V${H - 26}" stroke="var(--line)" stroke-width="1"/><path d="${cam(b)}" fill="none" stroke="var(--ac)" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"/><circle cx="${x(f.f)}" cy="${y(f.v)}" r="4.5" fill="var(--panel)" stroke="var(--ac)" stroke-width="2.5"/>` : ""}<path d="${cam(a)}" fill="none" stroke="var(--ac)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X}" cy="${y(u.v)}" r="5" fill="var(--ac)" stroke="var(--panel)" stroke-width="2.5"/>` + etq(x(a[0].f) < X - 90 ? 0 : -999, H - 6, fm(a[0].f), "var(--mut)", "start", 400) + etq(f ? X : W, H - 6, "Hoy", "var(--mut)", f ? "middle" : "end", 400) + (f && x(f.f) - X > 70 ? etq(W, H - 6, fm(f.f), "var(--mut)", "end", 400) : "") + '<g class="toca"></g>'; s._d = {d: tt.map((z) => ({f: z.f, valor: z.v, pre: z.f > u.f})), x, y, W, H, fm};
}
const yy = (l) => l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l.at(-1)}` : l[0] || "";
// Lo que toca invertir este mes. Lo que va a la cuenta de una plataforma se marca solo al subir el Excel del banco; también se puede apuntar antes
function tarInv(x) {
  const b = (id, n) => `<button class="b p" style="min-height:40px;padding:6px 16px;white-space:nowrap" data-a="invplan" data-id="${E(id)}" aria-label="Apuntar ${E(n)}">Ya lo he hecho</button>`, fi = (n, t, d) => `<div class="li"><span><b>${E(n)}</b><small>${t}</small></span>${d}</div>`, w = Math.min(1, x.hecho / x.pide) * 100, pr = x.l.some((p) => !p.cta && !p.ok);
  return `<section class="sec">${cb("inversiones", "ac", `Inversión de ${mesL(S.k)}`, "", "plan")}<p class="num pin"><b>${eu(x.hecho)}</b> <span class="mut">de ${eu(x.pide)}</span></p><div class="tr2 gor" role="img" aria-label="${Math.round(w)} % hecho"><i style="width:${w}%"></i></div>${x.hecho >= x.pide * 0.97 ? `<p class="mut">El dinero ya ha salido del banco.${pr ? " Falta apuntar qué has comprado." : ""}</p>` : ""}
  ${x.l.length ? `<div class="lis">${x.l.map((p) => fi(p.nom, p.ok ? `Hecho el ${dia(p.f)}` : p.hecho > 0 ? `Llevas ${ec(p.hecho)}, faltan ${ec(p.falta)}` : `Faltan ${ec(p.falta)}`, p.ok ? `<b class="bien num">${ec(p.hecho)} ✓</b>` : b(p.id, p.nom))).join("")}${x.faltaLibre ? fi("Lo que elijas", `Faltan ${ec(x.faltaLibre)} sin repartir`, b("", "otra inversión")) : ""}</div>` : `<button class="b p" data-a="invplan" data-id="">Apuntar inversión</button>`}${x.l.some((p) => p.cta && !p.ok) ? `<p class="mut peq">Lo que pasas a una cuenta se marca solo al subir el Excel del banco.</p>` : ""}</section>`;
}
function invPlan(id) {
  const x = L.inversionMes(VT, inv, aj, hoy().slice(0, 7)), y = x.l.find((z) => z.id === id), p = inv[id], f = y ? y.falta : x.faltaLibre || Math.max(0, L.r2(x.pide - x.hecho)); if (y?.cta) return hojaTras({a: y.id, imp: y.falta});
  const s = p?.donde && cart().saldos.find((z) => z.id === L.idSaldo(p.donde)); nuevo({tipo: "inv", cat: "Inversión", inv: y ? (p ? id : "nuevo") : prods().length ? "" : "nuevo", np_nom: y && !p ? y.nom : "", imp: f ? cm(f, 2) : "", ult: f ? ["imp"] : [], org: s && s.valor >= f * 0.97 ? "plat" : "", plan: id || "-"}); // si el dinero ya está en la plataforma, sale de su saldo
}
// ---------- transferencias entre tus cuentas ----------
// Del banco a una plataforma (o al revés) es un solo movimiento, el mismo que trae el banco. Entre dos plataformas, o entre dos cuentas del banco, son dos: «par» o «tr» los une
const esCta = (id) => String(id || "").startsWith("s-"), nomCta = (id) => cart().saldos.find((x) => x.id === id)?.nom || [...plats(), ...L.PLATS.map((x) => x[0])].find((n) => L.idSaldo(n) === id) || "Plataforma", nomSitio = (id) => esCta(id) ? nomCta(id) : nomCu(id);
const misCtas = () => [...new Set([...cart().saldos.map((x) => x.id), ...Object.keys(aj.rep || {}).filter((i) => esCta(i) && aj.rep[i]), ...prods().map(([, p]) => p.donde).filter(Boolean).map(L.idSaldo), ...["Trade Republic", "MyInvestor"].map(L.idSaldo)])];
const esTras = (m) => !m.aju && !m.int && (m.cat === "Inversión" ? esCta(L.destino(m)) && (!!m.par || !m.org) : m.cat === "Traspaso propio");
// De dónde a dónde va
function trayecto(m) {
  if (m.par || (m.tr && m.o === "m")) { const o = porId.get(m.par || m.tr), id = (x) => x ? m.par ? x.inv : L.cuentaDe(x) : ""; return m.imp < 0 ? (m.par ? [id(o), id(m)] : [id(m), id(o)]) : (m.par ? [id(m), id(o)] : [id(o), id(m)]); }
  if (m.cat !== "Inversión") return null; const b = L.cuentaDe(m), p = L.destino(m); return m.imp < 0 ? [b, p] : [p, b];
}
// x: {de, a, imp, fc} para una nueva, o {id} para ver una que ya está. Las del banco llevan fijos la cantidad y su lado
function hojaTras(x) {
  const m = x.id && porId.get(x.id), banco = m?.o === "b", t = m && esTras(m) ? trayecto(m) : null, [de, a] = t || (m ? (m.imp < 0 ? [L.cuentaDe(m), ""] : ["", L.cuentaDe(m)]) : [x.de || PR, x.a || ""]), mias = [...cuentas().map(([i, c]) => [i, c.nom]), ...misCtas().map((i) => [i, nomCta(i)])], ot = L.PLATS.map(([n]) => [L.idSaldo(n), n]).filter(([i]) => !mias.some(([j]) => j === i));
  const op = (l, v) => l.map(([i, n]) => `<option value="${E(i)}" ${i === v ? "selected" : ""}>${E(n)}</option>`).join(""), sel = (id, v, fijo) => `<select id="${id}" ${fijo ? "disabled" : ""}>${v ? "" : `<option value="">Elegir…</option>`}${op(mias, v)}<optgroup label="Otras">${op(ot, v)}</optgroup></select>`;
  form = null; quitaToast(); abre(`<form id="ftr" data-id="${E(m ? m.id : "")}" autocomplete="off" novalidate>${cabD("Transferencia", "Guardar")}<div class="cu">${banco ? `<div style="text-align:center"><p class="gm num">${ec(Math.abs(m.imp))}</p><p class="mut peq" style="margin-top:6px">${E(m.c)}</p></div>` : `<input id="a-imp" inputmode="decimal" placeholder="0,00 €" aria-label="Cantidad en euros" value="${m ? cm(Math.abs(m.imp), 2) : x.imp ? cm(x.imp, 2) : ""}">`}<div class="gru">${fr("Desde", sel("tr-de", de, banco && m.imp < 0))}${fr("Hacia", sel("tr-a", a, banco && m.imp > 0))}${fr("Fecha", `<input type="date" id="tr-f" value="${E(m ? m.fc : x.fc || hoy())}" max="${hoy()}">`)}</div>
  ${m && t ? `${banco ? `<button type="button" class="b" data-a="notras" data-id="${E(m.id)}">No es una transferencia</button>` : ""}<button type="button" class="b r" data-a="quitatras" data-id="${E(m.id)}">Quitar</button>` : ""}</div></form>`);
  if (!m && !x.imp) setTimeout(() => $("a-imp")?.focus(), 60);
}
// Los apuntes que forman una transferencia: ella, su pareja y, si se unió a un cargo del banco, lo que habías apuntado tú
const piezas = (m) => [m.id, m.par, m.o === "m" ? m.tr : null, m.ap].filter((i) => i && casa[i]);
function guardaTras(f) {
  const m = f.dataset.id && porId.get(f.dataset.id), banco = m?.o === "b", de = $("tr-de").value, a = $("tr-a").value, fc = $("tr-f").value || hoy(), n = banco ? Math.abs(m.imp) : Math.abs(L.numero($("a-imp").value));
  if (!banco && !(n > 0)) return invalida($("a-imp"), "Escribe la cantidad, por ejemplo 200"); if (!de) return invalida($("tr-de"), "Elige de qué cuenta sale"); if (!a) return invalida($("tr-a"), "Elige a qué cuenta va"); if (de === a) return invalida($("tr-a"), "Elige dos cuentas distintas");
  const imp = L.r2(n), viejas = m ? piezas(m) : [], ps = [], nid = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), base = {o: "m", f: null, fc, t: m?.t || Date.now(), pago: "tarjeta", per: null, nota: m?.nota || null, est: 0};
  if (esCta(de)) { const hay = Math.max(0, L.r2(L.cartera(inv, VT.filter((y) => !viejas.includes(y.id)), hoy()).sal[de] || 0)); if (imp > hay + 0.005 && !banco) return invalida($("a-imp"), `En ${nomCta(de)} constan ${ec(hay)}. Si tienes más, pon antes su saldo en Inversiones`); }
  const pon = (id, mo) => ps.push({d: "m-" + fc.slice(0, 7), p: {movs: {[id]: mo}}}), unaPata = (de0) => esCta(de) || esCta(a) ? {cat: "Inversión", inv: esCta(a) ? a : de, com: nomCta(esCta(a) ? a : de)} : {cat: "Traspaso propio", inv: null, com: de0 ? `Traspaso a ${nomCu(a)}` : `Traspaso desde ${nomCu(de)}`};
  const ms = (o) => pagadas([{o: "b", f: fc, imp: -imp, cat: "Inversión", inv: o}]); let unido = false; // si ya habías apuntado compras que salen de ese dinero, no se cuentan dos veces
  if (banco) { ps.push(parche(m.id, {...unaPata(m.imp < 0), fc, duda: null, per: null, uds: null, pu: null, cms: null, org: null, un: null, ...(fc !== m.fc ? {est: 0} : {})})); if (m.ap && casa[m.ap]) ps.push(parche(m.ap, unaPata(m.imp < 0))); if (esCta(a)) ps.push(...ms(a)); }
  else if (m?.h && esCta(de) !== esCta(a)) ps.push(parche(m.id, {...unaPata(true), imp: esCta(a) ? -imp : imp, fc})); // viene del histórico: se corrige en su sitio para que no vuelva a entrar
  else {
    for (const i of viejas) ps.push(parche(i, {del: 1})); const i1 = nid(), i2 = nid() + "b";
    if (esCta(de) && esCta(a)) { pon(i1, {...base, imp, cat: "Inversión", inv: de, com: nomCta(de), org: "previa", par: i2}); pon(i2, {...base, imp: -imp, cat: "Inversión", inv: a, com: nomCta(a), org: "previa", par: i1}); }
    else {
      const patas = esCta(de) || esCta(a) ? [[i1, {...base, ...unaPata(true), imp: esCta(a) ? -imp : imp, cu: esCta(a) ? de : a}]] : [[i1, {...base, ...unaPata(true), imp: -imp, cu: de, tr: i2}], [i2, {...base, ...unaPata(false), imp, cu: a, tr: i1}]];
      for (const [i, mo] of patas) { if (mo.cu === PR) delete mo.cu; const b = buscaCargo({...mo, id: i}); if (b) { unido = true; mo.abs = b.id; ps.push(parche(b.id, {del: null, fc, est: 0, cat: mo.cat, com: mo.com, inv: mo.inv, ap: i, duda: null})); } pon(i, mo); }
      if (esCta(a)) ps.push(...ms(a));
    }
  }
  if (["resumen", "movimientos"].includes(S.v)) S.k = fc.slice(0, 7); if (S.v === "movimientos") { S.tipo = "tras"; S.cat = S.cu = S.q = ""; } cierra(); guarda(ps, `${ec(imp)} de ${nomSitio(de)} a ${nomSitio(a)}${unido ? ", unido al movimiento del banco" : ""}`);
}
function resumen() {
  const p = L.plan(V, S.k, aj, hoy(), inv), m = mesL(S.k), previo = S.k < ini(), cerrado = !p.actual && !p.futuro, c = cart();
  const {grupos, solos} = bzPropuestas(), nb = grupos.reduce((a, g) => a + g.bs.length, 0), du = L.sinCategoria(V).length;
  let et, gr, sub, mal = false;
  if (cerrado || previo || (!p.entra && !p.meta)) {
    if (cerrado && p.ing) { mal = p.aho < 0; et = mal ? "Gastaste más de lo que entró" : "Ahorraste"; gr = eu(Math.abs(p.aho)); sub = `Entraron ${eu(p.ing)} y gastaste ${eu(p.gas)}.`; }
    else { et = cerrado ? "Gastaste" : "Llevas gastado"; gr = eu(p.gas); sub = cerrado ? "No hay cobros en este mes." : previo ? `El plan y el dinero que te queda empiezan en ${mesL(ini())}.` : `Pon tu nómina en el plan y verás cuánto te queda.`; }
  } else { mal = p.queda < 0; et = mal ? "Te has pasado" : "Te quedan para gastar"; gr = eu(Math.abs(p.queda)); const apP = p.gasPl >= 0.5 ? ` Aparte, ${eu(p.gasPl)} que pagaste con ${yy(p.pls.map(nomCta))}.` : ""; sub = mal ? `Ya has contado con ${yy([[p.tp, "de recibos"], [p.invertir, "para invertir"], [p.guardar, "para guardar"]].filter((x) => x[0] >= 0.5).map(([v, t]) => `${eu(v)} ${t}`)) || "tus gastos"}.` : `${ec(p.queda / p.dias)} al día durante ${p.dias === 1 ? "el último día" : p.dias + " días"}.${p.prevista ? " Cuenta con la nómina prevista." : ""}`; sub += apP; }
  const gasB = Math.max(0, L.r2(p.gas - p.gasPl)), base = Math.max(p.entra, gasB + p.tp + p.meta, 1), seg = [[p.gasPl >= 0.5 ? "Gastado del banco" : "Gastado", gasB, "var(--rojo)"], ["Recibos por llegar", p.tp, "var(--rojo2)"], [p.pide ? "Invertir" : "Invertido", p.invertir, "var(--ac)"], ["Guardar", p.guardar, "var(--naranja)"]].filter((x) => x[1] > 0), re = !cerrado && !previo && p.entra;
  const reparto = re ? `<div class="rep">${seg.map(([, v, k]) => `<i style="width:${(v / base) * 100}%;background:${k}"></i>`).join("")}</div><div class="par">${[["Entra" + (p.prevista ? " (previsto)" : ""), p.entra, "var(--gris)"], ...seg].map(([t, v, k]) => `<div style="--c:${k}"><b class="num">${eu(v)}</b><span class="peq mut">${t}</span></div>`).join("")}</div>` : "";
  const ks = [...new Set(V.map((x) => x.k))].filter((k) => k <= S.k && k >= PM()).sort().slice(-6), ev = ks.map((k) => L.resumen(V, k)), mx = Math.max(1, ...ev.map((r) => Math.max(r.ing, r.gas)));
  const grande = `<section class="sec gr">${cb("cartera", mal ? "rojo" : "verde", et, m[0].toUpperCase() + m.slice(1), "plan")}<p class="gn num ${mal ? "mal" : ""}">${gr}</p><p class="mut">${sub}</p><svg id="graf" class="graf" role="img" aria-label="Gasto acumulado día a día"></svg>${reparto}</section>`;
  const recientes = solos.filter((b) => L.dn(hoy()) - L.dn(b.fc) <= 21), bz = nb || recientes.length ? `<section class="sec">${cb("bizums", "ac", "Bizums por unir", nb + recientes.length, "bizums")}${grupos.slice(0, 2).map((x) => `<div><div class="li" style="border:0"><span><b>${E(x.m.com)}${x.ms.length > 1 ? ` (${x.ms.length} cuotas)` : ""}</b><small>${dia(x.m.fc)} · ${x.bs.length} ${x.bs.length === 1 ? "Bizum" : "Bizums"}, ${ec(x.bs.reduce((a, b) => a + b.imp, 0))}</small></span><span class="num"><b>${ec(bzQueda(x))}</b><small>en vez de ${ec(bzTotal(x))}</small></span></div><div class="fila"><button class="b p" data-a="unir" data-id="${E(bzIds(x.ms))}" data-b="${E(bzIds(x.bs))}">Unir</button>${x.bs.length > 1 ? `<a class="b" href="#bizums">Elegir cuáles</a>` : `<button class="b" data-a="elegir" data-id="${E(x.bs[0].id)}">Otro gasto</button><button class="b t" data-a="cobro" data-b="${E(bzIds(x.bs))}">Es un cobro</button>`}</div></div>`).join("")}${grupos.length > 2 ? `<a class="b" href="#bizums">Ver las ${grupos.length} propuestas</a>` : ""}${!grupos.length ? `<p class="mut">${recientes.length === 1 ? "Uno no encaja" : recientes.length + " no encajan"} con ningún gasto. Cuentan como cobro.</p>` : ""}</section>` : "";
  const cop = tocaCopia() ? `<section class="sec">${cb("subir", "ac", "Copia de seguridad", "")}<p>${diasCopia() == null ? "Tus datos solo están en este móvil. Guarda una copia por si lo pierdes." : `${tCopia()}. Guarda otra con lo nuevo.`}</p><div class="fila"><button class="b p" data-a="copia">Guardar copia</button><button class="b t" data-a="copialuego">Ahora no</button></div></section>` : "";
  const du2 = du ? `<section class="sec">${cb("orden", "naranja", "Comercios nuevos", du)}<p>${du === 1 ? "Hay uno que no reconozco" : `Hay ${du} que no reconozco`}. Di qué ${du === 1 ? "es" : "son"} una vez y la app lo recordará.</p><button class="b" data-a="ordenar">${du === 1 ? "Ponerle categoría" : "Ordenarlos"}</button></section>` : "";
  const iv = c.hay ? `<a class="sec" href="#inversiones">${cb("inversiones", c.gana < 0 ? "rojo" : "verde", "Inversiones", "", "inversiones").replace("<a ", "<div ").replace("</a>", "</div>")}<div class="dato"><div><p class="v num">${eu(c.valor)}</p><p style="margin-top:8px">${pil(c.gana, `${c.gana > 0 ? "+" : ""}${eu(c.gana)}${c.pct == null ? "" : ` · ${pc(c.pct)}`}`)}</p></div>${spark(L.serieCartera(inv, VT, hoy(), L.masDias(hoy(), -180)).map((x) => x.valor), c.gana < 0 ? "var(--rojo)" : "var(--verde)")}</div></a>` : "";
  const im0 = p.actual && !previo ? L.inversionMes(VT, inv, aj, S.k) : {pide: 0}, im = im0.pide && !im0.ok ? tarInv(im0) : "", imok = im0.ok ? `<section class="sec">${cb("inversiones", "verde", `Inversión de ${m}`, `<b class="bien num">${eu(im0.hecho)} ✓</b>`, "inversiones")}</section>` : "";
  const cs = cats(p, S.tc ? 99 : 6), lle = `<section class="sec">${cb("fijos", "ac", cerrado ? "Lo más caro del mes" : "Por llegar", !cerrado && p.tp ? ec(p.tp) : "", cerrado ? "" : "fijos")}<div class="lis">${cerrado ? p.ms.filter((x) => L.esGasto(x) && x.imp < 0).sort((a, b) => a.neto - b.neto).slice(0, 6).map(fila).join("") : p.pend.length ? p.pend.slice(0, 7).map((x) => `<div class="li"><span><b>${E(x.com)}</b><small>${x.tarde ? "Ya debería haber llegado" : dia(x.f)}</small></span><span class="num">${ec(x.imp)}</span></div>`).join("") : `<p class="mut">${p.fx.some((x) => x.per) ? "No queda ningún pago fijo este mes." : "Con dos o más meses de historial verás aquí los pagos fijos que faltan."}</p>`}</div></section>`;
  return `${tit("Inicio")}${situacion()}${secEvo()}<div class="tit" style="margin-top:8px"><h2 class="h2g">Tu mes</h2>${pasoMes()}</div><div class="tjs">${grande}<div class="col">${im}${cop}${bz}${du2}<section class="sec">${cb("gasto", "rojo", "En qué se va", eu(p.gas), "historico")}<div>${cs}</div></section></div>
  <div class="col">${imok}${iv}${lle}${ks.length > 1 ? `<section class="sec">${cb("historico", "ac", "Mes a mes", "", "historico")}<p class="peq mut">Lo que <b class="bien">entró</b> y lo que <b class="mal">gastaste</b></p><div class="evo">${ev.map((r) => `<button data-a="ir" data-n="${E(r.k)}" aria-current="${r.k === S.k}" title="Entró ${ec(r.ing)}, gastado ${ec(r.gas)}"><span class="num ${r.aho < 0 ? "mal" : "bien"}">${r.aho > 0 ? "+" : ""}${eu(r.aho)}</span><span class="co"><i style="height:${(r.ing / mx) * 100}%"></i><i class="g" style="height:${(r.gas / mx) * 100}%"></i></span><span>${loc(r.k, {month: "short"}).replace(".", "")}</span></button>`).join("")}</div></section>` : ""}</div></div>`;
}
function cats(p, lim) {
  const pr = aj.pres || {}, cs = [...new Set([...Object.keys(p.cat).filter((c) => Math.abs(p.cat[c]) > 0.5), ...(p.k >= ini() ? Object.keys(pr).filter((c) => pr[c]) : [])])].map((c) => [c, p.cat[c] || 0, p.k >= ini() ? pr[c] || 0 : 0]).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...cs.flatMap(([, a, b]) => [a, b]));
  return cs.length ? cs.slice(0, lim).map(([c, g, t]) => `<button class="cat" data-a="vercat" data-id="${E(c)}" data-lp="${E(c)}"><span class="n">${E(nombreCat(c))}</span><span class="num"><b>${eu(g)}</b>${t ? ` <span class="${g > t ? "mal" : "mut"}">${g > t ? `${eu(g - t)} de más` : `de ${eu(t)}`}</span>` : ""}</span><span class="tr"><i class="${t ? (g > t ? "x" : "d") : ""}" style="width:${Math.max(0, g / mx) * 100}%"></i>${t ? `<u style="left:calc(${(t / mx) * 100}% - 3px)"></u>` : ""}</span></button>`).join("") + (cs.length > 6 ? `<button class="b t" data-a="todascats">${S.tc ? "Ver menos" : `Ver las ${cs.length}`}</button>` : "") : `<p class="mut">Todavía no hay gastos en ${mesL(p.k)}.</p>`;
}
const etq = (X, Y, tx, c, an, w) => `<text x="${X}" y="${Y}" fill="${c}" text-anchor="${an}" font-size="14" font-weight="${w || 600}" stroke="var(--panel)" stroke-width="4" paint-order="stroke">${tx}</text>`;
function dibuja() {
  const s = $("graf"); if (!s) return; const W = s.clientWidth || 600, H = 200, n = L.diasMes(S.k), act = S.k === hoy().slice(0, 7), fut = S.k > hoy().slice(0, 7);
  const a = fut ? [] : L.acumulado(V, S.k, act ? +hoy().slice(8) : n), pr = [1, 2, 3].map((i) => L.mesMas(S.k, -i)).filter((k) => k >= PM() && V.some((m) => m.k === k && L.esGasto(m))).map((k) => L.acumulado(normal(), k));
  const u = pr.length ? Array.from({length: n}, (_, i) => pr.reduce((t, x) => t + x[Math.min(i, x.length - 1)], 0) / pr.length) : [];
  if (!a.length && !u.length) { s.style.display = "none"; return; }
  const mx = Math.max(50, ...a, ...u) * 1.14, x = (i) => (i / (n - 1)) * (W - 4) + 2, y = (v) => H - 24 - (v / mx) * (H - 44), li = (z) => z.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  let o = [0.5, 1].map((q) => `<line x1="0" x2="${W}" y1="${y(mx * q * 0.88)}" y2="${y(mx * q * 0.88)}" stroke="var(--line)"/>`).join("") + `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/>`;
  [1, 10, 20, n].forEach((d) => o += etq(d === 1 ? 0 : d === n ? W : x(d - 1), H - 5, d === 1 ? "1" : d, "var(--mut)", d === 1 ? "start" : d === n ? "end" : "middle", 400));
  const cola = Math.ceil(n * 150 / W);
  if (u.length) o += `<path d="${li(u)}" fill="none" stroke="var(--mut)" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/>` + etq(W, a.length && a.at(-1) >= u[a.length - 1] ? y(Math.min(...u.slice(-cola), ...a.slice(-cola))) + 21 : y(u.at(-1)) - 10, `Tu media ${eu(u.at(-1))}`, "var(--mut)", "end");
  if (a.length) { const f = a.at(-1), i = a.length - 1, caro = u.length && f > u[i] * 1.03, c = caro ? "var(--rojo)" : "var(--verde)", an = x(i) > W * 0.7 ? "end" : x(i) < 90 ? "start" : "middle", Y = u.length && f < u[i] && y(f) + 25 < H - 22 ? y(f) + 25 : y(f) - 13;
    o += `<defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${li(a)}L${x(i)} ${y(0)}L${x(0)} ${y(0)}Z" fill="url(#gd)"/><path d="${li(a)}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(i)}" cy="${y(f)}" r="5.5" fill="${c}" stroke="var(--panel)" stroke-width="2.5"/>` + etq(Math.max(0, Math.min(W, x(i))), Y, `${act ? "Hoy" : "Total"} ${eu(f)}`, c, an, 700); }
  s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.innerHTML = o;
}
let anchoG = 0; const roG = new ResizeObserver(() => { const w = $("main").clientWidth; if (w !== anchoG) { anchoG = w; dibuja(); dibujaInv(); dibujaEvo(); } }); roG.observe($("main"));

function fila(m) {
  const ty = esTras(m) && trayecto(m); if (ty) return `<button class="li" data-a="editar" data-id="${E(m.id)}"><span><b>${E(nomSitio(ty[0]))} → ${E(nomSitio(ty[1]))}</b>${sinConf(m) ? ' <span class="eti">sin cargo del banco</span>' : ""}<small>${E(["Transferencia", m.nota].filter(Boolean).join(" · "))}</small></span><span class="num">${ec(Math.abs(m.imp))}</span></button>`;
  const info = [nombreCat(m.cat)]; if (m.unidos?.length) info.push(`pagaste ${ec(-m.imp)}, ${m.unidos.length} ${m.unidos.length === 1 ? "Bizum" : "Bizums"}`); if (m.un) info.push(`unido a ${porId.get(m.un)?.com || "un gasto"}`);
  if (m.dev) info.push("devolución, resta de tus gastos"); if (m.pago === "efectivo") info.push("efectivo"); if (m.est) info.push("fecha estimada"); if (m.pt) info.push("puntual"); if (m.pl) info.push(`${m.imp < 0 ? "con" : "en"} ${nomCta(m.pl)}`); else if (S.v === "movimientos" && m.pago !== "efectivo" && !m.org && cuentas().length > 1) info.push(nomCu(L.cuentaDe(m))); if (m.nota) info.push(m.nota);
  const pend = sinConf(m) ? ' <span class="eti">sin cargo del banco</span>' : "", v = m.imp < 0 ? m.neto : m.un ? m.neto : m.imp;
  return `<button class="li" data-a="editar" data-id="${E(m.id)}"><span><b>${E(m.com || nombreCat(m.cat))}</b>${pend}<small>${E(info.join(" · "))}</small></span><span class="num ${v > 0 ? "bien" : ""}">${v > 0 ? "+" : ""}${ec(v)}</span></button>`;
}
// Un apunte con tarjeta que el banco ya debería haber cobrado según el último fichero
let ultB = {}; const sinConf = (m) => { const u = ultB[L.cuentaDe(m)]; return m.o === "m" && !m.h && !m.org && !m.pl && m.pago !== "efectivo" && u && L.dn(u) - L.dn(m.fc) > 7; };
const entreCu = (m) => (m.tr || m.tp || m.rc || m.h) && m.cat === "Traspaso propio"; // ya está en las dos cuentas: solo se enseña al mirar una cuenta o si se pide
function lista() {
  ultB = {}; for (const m of todos) if (m.o === "b" && m.f > (ultB[L.cuentaDe(m)] || "")) ultB[L.cuentaDe(m)] = m.f;
  const q = L.clave(S.q), ver = S.tras || S.cu || S.cat === "Traspaso propio", ms0 = [...V, ...(S.cu ? [] : VT.filter((m) => m.par && m.imp < 0))].sort((a, b) => b.fc.localeCompare(a.fc)).filter((m) => (q || S.todo || m.k === S.k) && (!S.cat || m.cat === S.cat) && (!S.cu || (L.cuentaDe(m) === S.cu && m.pago !== "efectivo" && !m.pl)) && (S.tipo === "todos" || (S.tipo === "tras" ? esTras(m) : S.tipo === "gastos" ? m.imp < 0 && !esTras(m) : S.tipo === "cobros" ? m.imp > 0 && !esTras(m) : sinConf(m))) && (!q || L.clave(`${m.com} ${m.c || ""} ${nombreCat(m.cat)} ${m.nota || ""} ${Math.abs(m.imp)}`).includes(q))), ms = ver ? ms0 : ms0.filter((m) => !entreCu(m) || (m.tr && m.o === "m" && !m.h && m.imp < 0)), oc = ms0.length - ms.length;
  let d = "", o = ""; for (const m of ms.slice(0, S.n)) { if (m.fc !== d) { if (d) o += "</div></div>"; d = m.fc; const s = ms.filter((x) => x.fc === d && (S.tipo === "cobros" ? !L.esNeutro(x) : L.esGasto(x))).reduce((a, x) => a - x.neto, 0); o += `<div class="dia"><span>${diaL(d)}${q || S.todo ? " de " + d.slice(0, 4) : ""}</span><span class="num">${s < -0.004 ? "+" + ec(-s) : s > 0.004 ? ec(s) : ""}</span></div><div class="sec"><div class="lis">`; } o += fila(m); } if (d) o += "</div></div>";
  return (ms.length ? o : `<p class="mut" style="padding:24px 0;text-align:center">${q ? "Nada coincide con esa búsqueda." : "No hay movimientos aquí."}</p>`) + (ms.length > S.n ? `<button class="b an" style="margin-top:12px" data-a="mas80">Ver más (${ms.length - S.n})</button>` : "") + (oc || S.tras ? `<button class="b t an peq" style="margin-top:8px" data-a="vertras">${S.tras ? "Ocultar los traspasos y recargas" : `${oc} ${oc === 1 ? "traspaso o recarga, oculto" : "traspasos y recargas, ocultos"} · Ver`}</button>` : "");
}
// ---------- tarta de Gastos ----------
// Cada categoría conserva su color de un mes a otro: lo decide lo que pesa en todo el historial. Las que no caben en los seis colores van juntas en gris
const COLT = ["var(--ac)", "var(--naranja)", "var(--k14)", "var(--k22)", "var(--rojo2)", "var(--mut)"], pct = (p) => p > 0 && p < 0.5 ? "<1 %" : `${Math.round(p)} %`;
function secTarta() {
  if (S.q || S.cu || !["todos", "gastos", "cobros"].includes(S.tipo)) return ""; const co = S.tipo === "cobros", k = S.todo ? "" : S.k, t = L.tarta(V, k, co), gl = S.todo ? t.l : L.tarta(V, "", co).l, n = COLT.length;
  const con = t.l.slice(0, n), resto = t.l.slice(con.length), col = {}, libres = new Set(COLT); for (const x of con) { const c = COLT[gl.findIndex((y) => y.id === x.id)]; if (c) { col[x.id] = c; libres.delete(c); } } for (const x of con) if (!col[x.id]) { const c = [...libres][0]; col[x.id] = c; libres.delete(c); }
  const sel = t.l.find((x) => x.id === S.cat), pr = resto.reduce((a, x) => a + x.p, 0), tr = [...con.map((x) => ({id: x.id, p: x.p, c: col[x.id], t: nombreCat(x.id), on: !sel || sel === x})), ...(resto.length ? [{id: null, p: pr, c: "var(--s0)", t: "El resto", on: !sel || resto.includes(sel)}] : [])];
  let a = 0; const hueco = tr.length > 1 ? 0.9 : 0, arcos = tr.map((x) => { const l = Math.max(0.4, x.p - hueco), o = `<circle cx="50" cy="50" r="41" pathLength="100" stroke="${x.c}" stroke-dasharray="${l.toFixed(2)} ${(100 - l).toFixed(2)}" stroke-dashoffset="${(-a).toFixed(2)}" ${x.on ? "" : 'class="ap"'} ${x.id ? `data-a="tcat" data-id="${E(x.id)}"` : ""}><title>${E(x.t)}: ${pct(x.p)}</title></circle>`; a += x.p; return o; }).join("");
  const fi = (x, c) => `<button class="li con ley" data-a="tcat" data-id="${E(x.id)}" ${co ? "" : `data-lp="${E(x.id)}"`} aria-pressed="${sel === x}"><i class="pt" style="background:${c}"></i><span>${E(nombreCat(x.id))}</span><span class="num"><b>${pct(x.p)}</b><small>${eu(x.v)}</small></span></button>`, de = S.todo ? "en total" : `en ${mesL(S.k)}`;
  return `<section class="sec" id="tarta"><div class="seg" role="group" aria-label="Periodo">${[["", Mes(S.k)], ["1", "Total"]].map(([v, x]) => `<button data-a="tarta" data-id="${v}" aria-pressed="${!!S.todo === !!v}">${x}</button>`).join("")}</div>
  ${t.l.length ? `<div class="donut"><svg viewBox="0 0 100 100" role="img" aria-label="${co ? "Ingresado" : "Gastado"} ${de}: ${ec(t.tot)}. ${E(tr.map((x) => `${x.t} ${pct(x.p)}`).join(", "))}"><g transform="rotate(-90 50 50)">${arcos}</g></svg><div><span class="mut peq">${sel ? E(nombreCat(sel.id)) : co ? "Ingresado" : "Gastado"}</span><b class="num">${eu(sel ? sel.v : t.tot)}</b><span class="mut peq">${sel ? `${pct(sel.p)} ${co ? "de lo ingresado" : "del gasto"}` : de}</span></div></div>
  <div class="lis">${con.map((x) => fi(x, col[x.id])).join("")}${resto.length ? `<details ${S.resto || resto.includes(sel) ? "open" : ""} data-resto><summary class="li con ley"><i class="pt" style="background:var(--s0)"></i><span>El resto <span class="mut">(${resto.length})</span></span><span class="num"><b>${pct(pr)}</b><small>${eu(resto.reduce((q, x) => q + x.v, 0))}</small></span></summary>${resto.map((x) => fi(x, "var(--s0)")).join("")}</details>` : ""}</div>` : `<p class="mut" style="text-align:center;padding:12px 0">${co ? "No hay ingresos" : "No hay gastos"} ${S.todo ? "todavía" : de}.</p>`}</section>`;
}
function movimientos() {
  const h = lista(), n = V.filter(sinConf).length;
  return `${tit("Gastos", pasoMes())}<div class="busca">${ic("lupa")}<input type="search" id="q" placeholder="Buscar en todos los meses" value="${E(S.q)}" aria-label="Buscar"></div><div class="seg" style="grid-auto-columns:auto">${[["todos", "Todos"], ["gastos", "Gastos"], ["cobros", "Cobros"], ["tras", "Transferencias"], ...(n ? [["conf", `Sin cargo (${n})`]] : [])].map(([v, t]) => `<button data-a="tipo" data-id="${v}" aria-pressed="${S.tipo === v}">${t}</button>`).join("")}</div>${secTarta()}${S.cat ? `<div class="chips"><button data-a="vercat" data-id="" aria-pressed="true">${E(nombreCat(S.cat))} ✕</button></div>` : ""}${S.cu ? `<div class="chips"><button data-a="vercuenta" data-id="" aria-pressed="true">${E(nomCu(S.cu))} ✕</button></div>` : ""}<div id="lista">${h}</div>`;
}

const noBz = new Set(), siBz = new Set(); // desmarcados en las propuestas y marcados entre los que no tienen gasto claro
const bzSel = (x) => x.bs.filter((b) => !noBz.has(b.id));
function bizums() {
  const {grupos, solos} = bzPropuestas(), nb = grupos.reduce((a, g) => a + g.bs.length, 0), un = V.filter((m) => m.unidos.length), deb = V.filter((m) => m.per > 1 && !m.unidos.length && m.imp < 0);
  const nota = (b) => String(b.c || "").split(" · ").slice(1).join(" · "), br = (b, x) => `<div class="li"><span><b>${E(b.com)}</b><small>${dia(b.fc)}${nota(b) ? " · " + E(nota(b)) : ""}</small></span><span class="num bien">+${ec(b.imp)}</span></div>${x || ""}`, bc = (b, si, c, x) => `<label class="li con"><input type="checkbox" data-c="${c}" data-id="${E(b.id)}" ${si ? "checked" : ""}><span><b>${E(b.com)}</b><small>${dia(b.fc)}${nota(b) ? " · " + E(nota(b)) : ""}</small></span><span class="num bien">+${ec(b.imp)}</span></label>${x || ""}`;
  return `${tit("Bizums")}<p class="mut">Un Bizum que te llega cuenta como cobro hasta que lo unes al gasto que pagaste tú.</p>
  ${grupos.length > 1 ? `<section class="sec"><p>He encontrado ${grupos.length} gastos para ${nb} Bizums. Desmarca los que no sean de ese gasto y, cuando estén bien, únelos de una vez.</p><button class="b p" data-a="unirtodo">Unir las ${grupos.length} propuestas</button></section>` : ""}
  ${grupos.map((x) => `<section class="sec"><div class="entre"><div><h3>${E(x.m.com)}</h3><span class="mut peq">${x.ms.map((m) => dia(m.fc)).join(" y ")} · ${E(nombreCat(x.m.cat))}</span></div><b class="num">${ec(bzTotal(x))}</b></div><div class="lis">${x.bs.map((b) => x.bs.length > 1 ? bc(b, !noBz.has(b.id), "bz") : br(b)).join("")}</div>${((s) => `<p>${s.length ? `Al ${s.length > 1 ? "unirlos" : "unirlo"}, te queda en <b class="num">${ec(bzQueda({...x, bs: s}))}</b>.` : "Marca los que sean de este gasto."}</p><div class="fila">${s.length ? `<button class="b p" data-a="unir" data-id="${E(bzIds(x.ms))}" data-b="${E(bzIds(s))}" data-n="${E(bzIds(x.bs.filter((b) => !s.includes(b))))}">${s.length > 1 ? `Unir los ${s.length}` : x.bs.length > 1 ? "Unir el marcado" : "Unir"}</button><button class="b" data-a="elegir" data-id="${E(bzIds(s))}">Otro gasto</button><button class="b t" data-a="cobro" data-b="${E(bzIds(s))}">${s.length > 1 ? "Son cobros" : "Es un cobro"}</button>` : ""}<button class="b t" data-a="bznada" data-id="${E(bzIds(x.ms))}" data-b="${E(bzIds(x.bs))}">${x.bs.length > 1 ? "Ninguno es de este gasto" : "No es de este gasto"}</button></div>`)(bzSel(x))}</section>`).join("")}
  ${solos.length ? `<section class="sec"><h2>Sin un gasto claro</h2><p class="mut">Ya cuentan como cobro. Únelos solo si recuerdas de qué eran. Marca varios si son del mismo gasto.</p>${((s) => s.length > 1 ? `<button class="b p" data-a="elegir" data-id="${E(bzIds(s))}">Unir los ${s.length} marcados a un gasto</button>` : "")(solos.filter((b) => siBz.has(b.id)))}<div>${solos.map((b) => bc(b, siBz.has(b.id), "bs", `<div class="fila" style="padding-bottom:12px"><button class="b" data-a="elegir" data-id="${E(b.id)}">Unir a un gasto</button><button class="b t" data-a="cobro" data-b="${E(b.id)}">Es un cobro</button></div>`)).join("")}</div></section>` : ""}
  ${!grupos.length && !solos.length ? `<section class="sec"><h2>Todo revisado</h2><p class="mut">Cuando subas otro fichero, los Bizums nuevos aparecerán aquí y en Inicio.</p></section>` : ""}
  ${deb.length ? `<section class="sec"><h2>Te deben</h2><div class="lis">${deb.map((m) => `<button class="li" data-a="editar" data-id="${E(m.id)}"><span><b>${E(m.com)}</b><small>${dia(m.fc)} · erais ${m.per}</small></span><span class="num">${ec(-m.imp + m.imp / m.per)}</span></button>`).join("")}</div></section>` : ""}
  ${un.length ? `<section class="sec"><h2>Gastos compartidos</h2><div class="lis">${un.slice(0, 30).map((m) => { const debe = m.per > 1 ? L.r2(-m.neto + m.imp / m.per) : 0; return `<button class="li" data-a="editar" data-id="${E(m.id)}"><span><b>${E(m.com)}</b><small>${dia(m.fc)} · pagaste ${ec(-m.imp)}${debe > 0.5 ? ` · faltan ${ec(debe)} por llegar` : ""}</small></span><span class="num">${ec(-m.neto)}</span></button>`; }).join("")}</div></section>` : ""}`;
}

const CADA = {1: "cada mes", 2: "cada 2 meses", 3: "cada 3 meses", 6: "cada 6 meses", 12: "una vez al año"};
// Añadir un pago fijo o cambiar uno. Si el nombre es de un comercio que ya tiene pagos, el importe y la próxima fecha salen de ellos
const optPer = (v) => [1, 2, 3, 6, 12].map((p) => `<option value="${p}" ${+v === p ? "selected" : ""}>${CADA[p][0].toUpperCase() + CADA[p].slice(1)}</option>`).join("");
const pagosDe = (k) => V.filter((m) => m.imp < 0 && L.esGasto(m) && L.clave(m.com) === k);
function hojaFijo(k) {
  const x = k && L.fijos(V, aj.fijos, hoy()).find((z) => z.k === k && z.per), ms = k ? pagosDe(k) : [], real = x && !x.man; form = null;
  abre(`<form id="ffi" data-id="${E(k || "")}" autocomplete="off" novalidate>${cabD(x ? E(x.com) : "Pago fijo nuevo", "Guardar")}<div class="cu">
  ${real ? `<p class="mut" style="text-align:center">${ec(x.imp)} · próximo ${dia(x.px)}<br>El importe y la fecha salen de sus pagos.</p>` : ""}<div class="gru">${real ? "" : fr("Nombre", `<input id="fi-n" list="fi-l" maxlength="60" value="${E(x?.com || "")}" placeholder="Gimnasio, alquiler…">`) + fr("Importe", `<input id="fi-i" inputmode="decimal" value="${x ? cm(x.imp, 2) : ""}" placeholder="0,00 €">`)}${fr("Cada cuánto", `<select id="fi-p">${optPer(x?.per || 1)}</select>`)}${real ? "" : fr("Próximo pago", `<input type="date" id="fi-f" value="${E(x?.px || "")}">`) + fr("Categoría", `<select id="fi-c">${catsDe("g").map((c) => `<option value="${E(c)}" ${(x?.cat || "Otros") === c ? "selected" : ""}>${E(nombreCat(c))}</option>`).join("")}</select>`)}</div>
  ${real ? "" : `<datalist id="fi-l">${[...new Set(V.filter((m) => m.imp < 0 && L.esGasto(m) && m.com).map((m) => m.com))].slice(0, 200).map((c) => `<option value="${E(c)}">`).join("")}</datalist><p class="nota mut peq" id="fi-t">Si eliges un comercio de tu lista, lo demás se rellena solo.</p>`}
  ${ms.length ? `<p class="et">Sus últimos pagos</p><div class="gru">${ms.slice(0, 6).map((m) => `<div class="li"><span>${dia(m.fc)} ${m.fc.slice(0, 4)}</span><span class="num">${ec(-m.imp)}</span></div>`).join("")}</div>` : ""}
  ${x ? `<button type="button" class="b r" data-a="fijono" data-id="${E(k)}">Quitar de pagos fijos</button><p class="nota mut peq">Sus pagos siguen en Gastos.</p>` : ""}</div></form>`);
}
function guardaFijo(f) {
  const k0 = f.dataset.id, per = +$("fi-p").value; if (!$("fi-n")) { cierra(); return guarda([{d: "ajustes", p: {fijos: {[k0]: {per, no: null}}}}], "Guardado"); }
  const nom = $("fi-n").value.trim(), k = L.clave(nom), imp = L.numero($("fi-i").value), fe = $("fi-f").value; if (!k) return invalida($("fi-n"), "Ponle un nombre"); if (!(imp > 0)) return invalida($("fi-i"), "Escribe solo la cantidad, por ejemplo 74,90"); if (!fe) return invalida($("fi-f"), "Elige cuándo toca el próximo pago");
  cierra(); guarda([{d: "ajustes", p: {fijos: {...(k0 && k0 !== k ? {[k0]: null} : {}), [k]: {man: 1, no: null, per, com: nom, cat: $("fi-c").value, imp: L.r2(imp), f: fe}}}}], `Pago fijo guardado: ${nom}`);
}
$("dl").addEventListener("input", (e) => {
  if (e.target.id !== "fi-n") return; const m = pagosDe(L.clave(e.target.value))[0]; if (!m) return; const pf = L.posiblesFijos(V, {}, hoy(), []).find((x) => x.k === L.clave(m.com)); if (pf) $("fi-p").value = pf.per;
  $("fi-i").value = cm(-m.imp, 2); let f = m.fc; while (f < hoy()) f = L.masMeses(m.fc, (+$("fi-p").value) * Math.max(1, Math.round((L.dn(f) - L.dn(m.fc)) / 30.44 / +$("fi-p").value) + 1)); $("fi-f").value = f; if ([...$("fi-c").options].some((o) => o.value === m.cat)) $("fi-c").value = m.cat;
});
function vFijos() {
  const h = hoy(), fx = L.fijos(V, aj.fijos, h), si = fx.filter((x) => x.per), no = fx.filter((x) => !x.per), an = si.reduce((a, x) => a + (x.dev ? 0 : x.anual), 0), nd = si.filter((x) => x.dev).length;
  const kc = V.some((m) => m.k === h.slice(0, 7) && m.imp < 0) ? h.slice(0, 7) : V[0]?.k || h.slice(0, 7), cd = L.calderilla(V, kc);
  const op = [...si.filter((x) => !x.dev && ["Suscripciones", "Salud y deporte", "Banco e impuestos", "Seguros"].includes(x.cat)).map((x) => ({id: "f " + x.id, t: `Sin ${x.com}`, a: x.anual})), ...cd.slice(0, 4).map((x) => ({id: "c " + x.k, t: `${x.com}, la mitad de veces`, a: L.r2(x.tot * 6)}))].sort((a, b) => b.a - a.a), rec = aj.rec || {}, tot = op.reduce((a, x) => a + (rec[x.id] ? x.a : 0), 0);
  const kx = L.mesMas(h, +h.slice(8) > 20 ? 1 : 0), n = L.diasMes(kx), px = L.proximos(fx, kx + "-01" > h ? kx + "-01" : h, `${kx}-${n}`), [y, mo] = kx.split("-").map(Number), hueco = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  const pf = L.posiblesFijos(V, aj.fijos, h, fx);
  return `${tit("Fijos y recortes", '<button class="b" data-a="fijo" data-id="">Añadir</button>')}<div class="tjs"><section class="sec gr">${cb("fijos", "ac", "Pagos que se repiten")}<p class="gm num">${eu(an)}</p><p class="mut">al año, ${eu(an / 12)} al mes de media en ${si.length - nd} ${si.length - nd === 1 ? "pago" : "pagos"}.${nd ? ` No suma ${nd === 1 ? "uno" : nd} que te devuelven por Bizum.` : ""} Lo anual y lo trimestral cuenta por lo que es.</p></section>
  ${no.length ? `<section class="sec gr"><h2>¿Cada cuánto pagas esto?</h2><p class="mut">Solo han aparecido una vez, así que aún no los sumo.</p><div>${no.map((x) => `<div class="pre" style="grid-template-columns:minmax(0,1fr) 170px"><span><b>${E(x.com)}</b><br><span class="mut peq num">${ec(x.imp)}, ${dia(x.uf)}</span></span><select data-c="per" data-id="${E(x.k)}" aria-label="Cada cuánto pagas ${E(x.com)}"><option value="">Elegir…</option>${[1, 2, 3, 6, 12].map((p) => `<option value="${p}">${CADA[p]}</option>`).join("")}<option value="no">No se repite</option></select></div>`).join("")}</div></section>` : ""}
  ${pf.length ? `<section class="sec gr"><h2>¿Son pagos fijos?</h2><p class="mut">Se repiten, pero no estoy seguro. Añade solo los que lo sean.</p><div class="lis">${pf.map((x) => `<div class="li"><span><b>${E(x.com)}</b><small class="num">${ec(x.imp)} · ${CADA[x.per]} · ${x.n} pagos</small></span><span class="fila" style="flex-wrap:nowrap;gap:4px"><button class="b" data-a="fijosi" data-id="${E(x.k)}" data-n="${E(x.per)}">Añadir</button><button class="b t" data-a="fijono" data-id="${E(x.k)}">No</button></span></div>`).join("")}</div></section>` : ""}
  <section class="sec"><h2>Tus pagos fijos</h2><div class="lis">${si.map((x) => `<button class="li" data-a="fijo" data-id="${E(x.k)}"><span><b>${E(x.com)}</b>${x.sube ? ` <span class="eti m num">sube ${ec(x.sube)}</span>` : ""}<small>${CADA[x.per]} · próximo ${dia(x.px)}${x.dev ? " · te lo devuelven" : ""}</small></span><span class="num">${ec(x.imp)}<small>${x.per === 12 ? "al año" : ec(x.anual) + " al año"}</small></span></button>`).join("") || `<p class="mut">Aún no hay ninguno. Añade los tuyos con el botón de arriba.</p>`}</div></section>
  <div class="col"><section class="sec"><h2>¿Y si lo recortas?</h2><p class="gm num ${tot ? "bien" : ""}" style="font-size:42px">${eu(tot)}</p><p class="mut">${tot ? `menos al año, ${eu(tot / 12)} al mes` : "Activa lo que podrías quitar."}</p><div>${op.map((x) => `<button class="sw" role="switch" aria-checked="${!!rec[x.id]}" data-a="rec" data-id="${E(x.id)}"><span>${E(x.t)}</span><span class="num mut">${eu(x.a)}/año</span><i></i></button>`).join("")}</div></section>
  ${cd.length ? `<section class="sec"><h2>Pequeños que se repiten en ${mesL(kc)}</h2><div class="lis">${cd.slice(0, 6).map((x) => `<button class="li" data-a="buscar" data-id="${E(x.com)}"><span><b>${E(x.com)}</b><small>${x.n} veces, ${ec(x.tot / x.n)} de media</small></span><span class="num">${ec(x.tot)}<small>${eu(x.tot * 12)} al año</small></span></button>`).join("")}</div></section>` : ""}</div>
  <section class="sec gr"><h2>Cobros de ${Mes(kx).toLowerCase()}</h2><div class="cal">${["L", "M", "X", "J", "V", "S", "D"].map((d) => `<div class="d">${d}</div>`).join("")}${'<div class="v"></div>'.repeat(hueco)}${Array.from({length: n}, (_, i) => { const c = px.filter((x) => +x.f.slice(8) === i + 1); return c.length ? `<div class="c" title="${E(c.map((x) => `${x.com}: ${ec(x.imp)}`).join(", "))}">${i + 1}<b class="num">${eu(c.reduce((a, x) => a + x.imp, 0))}</b><span>${E(c.map((x) => x.com).join(", "))}</span></div>` : `<div>${i + 1}</div>`; }).join("")}</div></section></div>`;
}

const mesesPrev = () => [...new Set(V.map((m) => m.k))].sort().filter((k) => k >= PM() && (k < hoy().slice(0, 7) || k < ini())).slice(-4);
// ---------- objetivos ----------
const objs = () => Object.entries(aj.objs || {}).filter(([, o]) => o && o.nom && o.obj > 0), deMes = (k) => `${mesL(k)}${k.slice(0, 4) === hoy().slice(0, 4) ? "" : " de " + k.slice(0, 4)}`;
function secObjs(guardar) {
  const l = objs().map(([id, o]) => ({id, o, x: L.objetivo(o, hoy())})).sort((a, b) => a.x.ok - b.x.ok), suma = L.r2(l.reduce((a, {x}) => a + (x.ok ? 0 : x.cada), 0));
  const di = ({x}) => x.ok ? `<b class="bien">Conseguido ✓</b>` : [x.cuando ? `A ${eu(x.cada)} al mes, lo tienes en ${deMes(x.cuando)}.` : `Faltan ${eu(x.falta)}.`, x.pasado ? `Lo querías para ${deMes(x.fin)}.` : x.pide && (x.tarde || !x.cada) ? `Para llegar a ${deMes(x.fin)}, pon ${ec(x.pide)} al mes.` : ""].filter(Boolean).join(" ");
  return `<section class="sec">${cb("plan", "verde", "Objetivos", "")}${l.map((y) => { const w = Math.max(0, Math.min(1, y.x.lleva / y.o.obj)) * 100; return `<div style="display:grid;gap:8px;padding-block:6px"><button class="li" style="border:0;padding-block:0" data-a="obj" data-id="${E(y.id)}"><span><b>${E(y.o.nom)}</b></span><span class="num ch"><b>${eu(y.x.lleva)}</b> <span class="mut">de ${eu(y.o.obj)}</span></span></button><div class="tr2 gor" role="img" aria-label="${Math.round(w)} % conseguido"><i style="width:${w}%"></i></div><p class="mut peq">${di(y)}</p>${y.x.ok ? "" : `<button class="b" style="justify-self:start" data-a="objap" data-id="${E(y.id)}">Añadir dinero</button>`}</div>`; }).join("") || `<p class="mut">Un viaje, un coche, un colchón… Di cuánto necesitas y verás cuándo lo tienes.</p>`}
  ${suma > 0 && suma > guardar + 0.5 ? `<p class="mut">Tus objetivos piden ${eu(suma)} al mes y en el plan guardas ${eu(guardar)}.</p><button class="b" data-a="objmeta" data-n="${suma}">Guardar ${eu(suma)} al mes</button>` : suma > 0 ? `<p class="mut peq">Salen de los ${eu(guardar)} que guardas cada mes.</p>` : ""}<button class="b ${l.length ? "" : "p"}" data-a="obj" data-id="">${l.length ? "Añadir otro" : "Crear un objetivo"}</button></section>`;
}
function hojaObj(id) {
  const o = (aj.objs || {})[id], x = o && L.objetivo(o, hoy()), v = (n) => n > 0 ? cm(n, 2) : "";
  form = null; quitaToast(); abre(`<form id="fob" data-id="${E(o ? id : "")}" autocomplete="off" novalidate>${cabD(o ? "Objetivo" : "Nuevo objetivo", "Guardar")}<div class="cu"><div class="gru">${fr("Nombre", `<input id="ob-n" maxlength="40" value="${E(o?.nom || "")}" placeholder="Viaje, coche…">`)}${fr("Necesito", `<input id="ob-o" inputmode="decimal" value="${v(o?.obj)}" placeholder="1.200,00 €">`)}${o ? "" : fr("Ya tengo", `<input id="ob-y" inputmode="decimal" placeholder="Opcional">`)}${fr("Pongo al mes", `<input id="ob-c" inputmode="decimal" value="${v(o?.cada)}" placeholder="Opcional">`)}${fr("Lo quiero para", `<input id="ob-f" type="month" value="${E(x?.fin || "")}" min="${hoy().slice(0, 7)}">`)}</div>
  <p class="nota mut peq">El dinero sigue en tu cuenta: esto solo lleva la cuenta de lo que vas apartando.</p>${x?.ap.length ? `<p class="et">Lo que has puesto</p><div class="gru">${x.ap.slice(0, 40).map((y) => `<div class="li"><span>${y.imp < 0 ? "Sacado" : "Puesto"}<small>${/^\d{4}-\d\d-\d\d$/.test(y.f) ? `${dia(y.f)} ${y.f.slice(0, 4)}` : ""}</small></span><span class="num">${ec(y.imp)} <button type="button" class="b t" data-a="quitaap" data-id="${E(id)}" data-n="${E(y.id)}">Quitar</button></span></div>`).join("")}</div>` : ""}${o ? `<button type="button" class="b r" data-a="quitaobj" data-id="${E(id)}">Quitar objetivo</button>` : ""}</div></form>`);
}
function guardaObj(f) {
  const n = (i) => { const t = $(i)?.value.trim(); return t ? L.numero(t) : null; }, nom = $("ob-n").value.trim(), obj = n("ob-o"), ya = n("ob-y"), cada = n("ob-c"), fin = $("ob-f").value;
  if (!nom) return invalida($("ob-n"), "Ponle un nombre"); if (!(obj > 0)) return invalida($("ob-o"), "Escribe cuánto necesitas, por ejemplo 1200"); if (ya != null && !(ya >= 0)) return invalida($("ob-y"), "Escribe solo la cantidad"); if (cada != null && !(cada >= 0)) return invalida($("ob-c"), "Escribe solo la cantidad");
  const id = f.dataset.id || "o" + Date.now().toString(36); cierra(); guarda([{d: "ajustes", p: {objs: {[id]: {nom, obj: L.r2(obj), cada: cada ? L.r2(cada) : null, fin: /^\d{4}-\d\d$/.test(fin) ? fin : null, ...(ya ? {ap: {inicio: {f: hoy(), imp: L.r2(ya)}}} : {})}}}}], f.dataset.id ? "Guardado" : `Objetivo creado: ${nom}`);
}
function hojaObjAp(id) {
  const o = (aj.objs || {})[id]; if (!o) return; const x = L.objetivo(o, hoy()), q = x.cada ? Math.min(x.cada, x.falta) : 0;
  form = null; quitaToast(); abre(`<form id="foa" data-id="${E(id)}" autocomplete="off" novalidate>${cabD(E(o.nom), "Guardar")}<div class="cu"><div class="seg"><label><input type="radio" name="oa" value="" checked>Añadir</label><label><input type="radio" name="oa" value="1">Sacar</label></div><input id="a-imp" inputmode="decimal" placeholder="0,00 €" aria-label="Cantidad en euros" value="${q ? cm(q, 2) : ""}"></div></form>`); if (!q) setTimeout(() => $("a-imp")?.focus(), 60);
}
function guardaObjAp(f) {
  const id = f.dataset.id, n = L.numero($("a-imp").value), saca = new FormData(f).get("oa"), x = L.objetivo(aj.objs[id], hoy()); if (!(n > 0)) return invalida($("a-imp"), "Escribe la cantidad, por ejemplo 100"); if (saca && n > x.lleva + 0.005) return invalida($("a-imp"), `Solo has puesto ${ec(x.lleva)}`);
  cierra(); guarda([{d: "ajustes", p: {objs: {[id]: {ap: {["p" + Date.now().toString(36)]: {f: hoy(), imp: L.r2(saca ? -n : n)}}}}}}], !saca && n >= x.falta - 0.005 ? `¡Conseguido! ${aj.objs[id].nom}` : saca ? `Sacados ${ec(n)}` : `Añadidos ${ec(n)}`);
}
function vPlan() {
  const h = hoy(), k = h.slice(0, 7), ks = mesesPrev(), pr = L.proponer(V, ks), pres = aj.pres || {}, p = L.plan(V, k, aj, h, inv), rp = L.repartoInv(aj, inv), val = (x) => x ? E(String(x).replace(".", ",")) : "", tot = Object.values(pres).reduce((a, b) => a + (b || 0), 0), nom = aj.nomina || p.nomPrev, fj = p.fx.filter((x) => x.per && !x.dev && !pres[x.cat]).reduce((a, x) => a + x.anual / 12, 0), sobra = nom - tot - fj - rp.pide - (aj.meta || 0);
  // los pagos fijos del mes, cada uno entero en el mes que toca: los que ya han llegado y los que faltan
  const pag = L.r2(p.fx.filter((x) => x.per && !x.dev && p.ms.some((m) => m.imp < 0 && L.clave(m.com) === x.k && Math.abs(-m.imp - x.imp) <= Math.max(0.5, x.imp * 0.22))).reduce((a, x) => a + x.imp, 0)), fm = L.r2(p.tp + pag), otros = L.r2(p.entra - Math.max(p.nomina, p.nomPrev)), bolsa = L.r2(p.entra - fm - p.meta), lleva = L.r2(p.gas - p.gasPl - pag), mal = bolsa < 0, base = Math.max(p.entra, fm + p.meta, 1);
  const seg = [[Math.max(0, bolsa), "var(--verde)"], [fm, "var(--rojo2)"], [p.invertir, "var(--ac)"], [p.guardar, "var(--naranja)"]].filter((x) => x[0] > 0), fi = (t, v, c, a) => `<${a ? `a class="li con" href="#${a}"` : 'div class="li con"'} style="min-height:48px"><i class="pt" style="background:${c}"></i><span>${t}</span><span class="num">${v}</span></${a ? "a" : "div"}>`, campo = (id, c, t, s, v, ph, x) => `<div class="pre" style="grid-template-columns:minmax(0,1fr) 130px"><label for="${id}">${t}${s ? `<br><span class="mut peq">${s}</span>` : ""}</label><input id="${id}" data-c="${c}" ${x || ""} inputmode="decimal" placeholder="${ph}" value="${val(v)}" autocomplete="off"></div>`;
  const arriba = `<section class="sec">${cb("cartera", mal ? "rojo" : "verde", p.entra ? mal ? "No te llega" : `Para gastar en ${mesL(k)}` : "Tu mes", "")}${p.entra ? `<p class="gn num ${mal ? "mal" : ""}">${eu(Math.abs(bolsa))}</p><p class="mut">${mal ? "Es lo que apartas de más: los pagos fijos, lo que inviertes y lo que guardas superan lo que entra." : `${ec(bolsa / L.diasMes(k))} al día. Ya están apartados tus pagos fijos${p.meta ? ` y lo que ${yy([p.invertir ? "inviertes" : "", p.guardar ? "guardas" : ""].filter(Boolean))}` : ""}.${lleva >= 0.5 ? ` Llevas gastados ${eu(lleva)}.` : ""}`}</p><div class="rep" aria-hidden="true">${seg.map(([v, c]) => `<i style="width:${(v / base) * 100}%;background:${c}"></i>`).join("")}</div><div>${fi("Pagos fijos", fm ? `−${eu(fm)}` : "0 €", "var(--rojo2)", "fijos")}${p.invertir || rp.hay ? fi("Invertir", `−${eu(p.invertir)}`, "var(--ac)") : ""}${p.guardar ? fi("Guardar", `−${eu(p.guardar)}`, "var(--naranja)") : ""}${otros >= 0.5 ? fi("Otros ingresos", `+${eu(otros)}`, "var(--gris)") : ""}</div>` : `<p class="mut">Pon tu nómina y verás cuánto puedes gastar.</p>`}<div>${campo("p-nom", "nomina", "<b>Nómina al mes</b>", p.nomPrev && !aj.nomina ? "la media de tu historial" : "", aj.nomina, p.nomPrev ? String(Math.round(p.nomPrev)) : "Neta")}</div></section>`;
  const invierte = `<section class="sec">${cb("inversiones", "ac", "Invertir cada mes", "")}<div>${campo("p-inv", "invertir", "<b>Quiero invertir</b>", "Al mes", rp.hay ? rp.pide : "", "0")}${rp.l.map((x, i) => campo(`rp-${i}`, "rep", E(x.nom), E(x.donde), x.imp, "0", `data-id="${E(x.id)}"`)).join("")}</div>${rp.l.length && rp.pide - rp.suma >= 0.5 ? `<p class="mut">Quedan ${ec(rp.pide - rp.suma)} sin repartir. Lo decides al invertir.</p>` : ""}<button class="b" data-a="repmas">${rp.l.length ? "Añadir otra" : "Repartirlo entre cuentas e inversiones"}</button>${rp.l.length ? `<p class="mut peq">Para quitar una, borra su cantidad.</p>` : ""}</section>`;
  const guarda0 = `<section class="sec">${cb("cartera", "naranja", "Guardar cada mes", "")}<div>${campo("p-meta", "meta", "<b>Quiero guardar</b>", rp.hay || !aj.meta ? "Se queda en tu cuenta del banco" : "Ahora incluye lo que inviertes", aj.meta, "0")}</div></section>`;
  return `${tit("Planes")}${arriba}${invierte}${guarda0}${secObjs(p.guardar)}
  ${nom && tot ? `<section class="sec"><p>${sobra >= 0 ? `Quitando presupuestos, lo que apartas${fj ? ` y ${eu(fj)} de otros pagos fijos` : ""}, te sobran <b class="num bien">${eu(sobra)}</b> al mes para imprevistos.` : `<b class="mal">No cuadra:</b> presupuestos, lo que apartas y pagos fijos superan tu nómina en <b class="num">${eu(-sobra)}</b>.`}</p></section>` : ""}
  <section class="sec"><div class="entre" style="flex-wrap:wrap;align-items:center"><h2>Presupuesto por categoría</h2>${Object.keys(pr).length ? `<button class="b" data-a="proponer">Rellenar con lo normal</button>` : ""}</div><p class="mut peq">Vacío es sin límite. Lo normal sale de ${ks.length ? ks.map(mesL).join(", ") : "tu historial, cuando lo subas"}.</p><div>${[...catsDe("g"), "Efectivo sin detallar"].map((c, i) => `<label class="pre"><span data-lp="${E(c)}">${E(nombreCat(c))}${pr[c] ? `<br><span class="mut peq num">lo normal ${eu(pr[c])}</span>` : ""}</span><input id="pr-${i}" data-c="pres" data-id="${E(c)}" inputmode="decimal" value="${pres[c] ? String(pres[c]).replace(".", ",") : ""}" placeholder="–" aria-label="Presupuesto de ${E(nombreCat(c))}"></label>`).join("")}</div><p class="entre"><b>Total</b><b class="num">${eu(tot)}</b></p></section>`;
}
let armado = 0;
// ---------- cuentas: la principal no lleva marca en sus movimientos; las demás, su id en «cu» ----------
const PR = "principal";
const cuentas = () => { const c = aj.cuentas || {}; return [[PR, {nom: "BBVA", ...(c[PR] || {}), saldo: c[PR]?.saldo || aj.saldo || null}], ...Object.entries(c).filter(([i, x]) => i !== PR && x && x.nom && !x.del)]; };
const nomCu = (id) => cuentas().find(([i]) => i === id)?.[1].nom || "Otra cuenta", buenaCu = (id) => cuentas().some(([i]) => i === id) ? id : PR;
const saldoCu = ([id, c]) => L.saldoCuenta(V, id, c.saldo, hoy()), cuP = (id, p) => ({d: "ajustes", p: {cuentas: {[id]: p}}});
const nCu = (id) => V.filter((m) => L.cuentaDe(m) === id && m.pago !== "efectivo" && !m.pl).length;
function vCuentas() {
  const l = cuentas(), s = l.map(saldoCu), con = s.filter((x) => x != null), t = L.r2(con.reduce((a, x) => a + x, 0));
  return `${tit("Cuentas", '<button class="b" data-a="cuenta" data-id="">Añadir</button>')}<section class="sec">${con.length ? `<p class="mut">${con.length < l.length ? `Total de ${con.length} de tus ${l.length} cuentas` : l.length > 1 ? "Total de tus cuentas" : "Saldo"}</p><p class="gm num ${t < 0 ? "mal" : ""}">${ec(t)}</p>` : `<p class="mut">Toca una cuenta para poner su saldo, o sube un fichero que lo traiga.</p>`}</section>
  <section class="sec" style="padding-block:4px"><div class="lis">${l.map(([id, c], i) => { const n = nCu(id); return `<button class="li" data-a="cuenta" data-id="${E(id)}"><span><b>${E(c.nom)}</b><small>${n} ${n === 1 ? "movimiento" : "movimientos"}${c.saldo?.f ? ` · saldo conocido el ${dia(c.saldo.f)}` : ""}</small></span><span class="num ch ${s[i] < 0 ? "mal" : ""}">${s[i] == null ? "Sin saldo" : ec(s[i])}</span></button>`; }).join("")}</div></section>
  <p class="mut peq nota" style="margin-top:0">Al último saldo conocido se le suma lo que se ha movido después. Si subes los ficheros de varias cuentas, los traspasos entre ellas no cuentan como gasto ni como ingreso.</p><button class="b" data-a="subir">Subir fichero</button>`;
}
function hojaCuenta(id) {
  const x = cuentas().find(([i]) => i === id), c = x?.[1], s = x ? saldoCu(x) : null, n = x ? nCu(id) : 0; form = null;
  abre(`<form id="fcu" data-id="${E(id)}" autocomplete="off" novalidate>${cabD(x ? "Cuenta" : "Cuenta nueva", "Guardar")}<div class="cu"><div class="gru">${fr("Nombre", `<input id="cu-n" maxlength="40" value="${E(c?.nom || "")}" placeholder="Ahorro, conjunta…">`)}${fr("Saldo de hoy", `<input id="cu-s" value="${s == null ? "" : cm(s, 2)}" placeholder="Opcional">`)}</div>
  ${n ? `<button type="button" class="b" data-a="vercuenta" data-id="${E(id)}">Ver sus movimientos</button>` : ""}
  ${x && id !== PR ? `${n ? `<div class="gru">${fr("Al quitarla, pasar sus movimientos a", `<select id="cu-a">${cuentas().filter(([i]) => i !== id).map(([i, y]) => `<option value="${E(i)}">${E(y.nom)}</option>`).join("")}</select>`)}</div>` : ""}<button type="button" class="b r" data-a="quitacuenta" data-id="${E(id)}">Quitar cuenta</button>` : ""}</div></form>`);
}
function guardaCuenta(f) {
  const id = f.dataset.id || "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nom = $("cu-n").value.trim(), t = $("cu-s").value.trim(), n = t ? L.numero(t) : null, x = cuentas().find(([i]) => i === id);
  if (!nom) return invalida($("cu-n"), "Ponle un nombre"); if (cuentas().some(([i, c]) => i !== id && L.clave(c.nom) === L.clave(nom))) return invalida($("cu-n"), "Ya tienes una cuenta con ese nombre");
  if (t && !isFinite(n)) return invalida($("cu-s"), "Escribe solo la cantidad, por ejemplo 1250,40");
  const p = {nom}; if (n != null && (!x || saldoCu(x) == null || Math.abs(saldoCu(x) - n) > 0.004)) p.saldo = {f: hoy(), imp: L.r2(n), t: Date.now()}; cierra(); guarda([cuP(id, p)], "Cuenta guardada");
}
function quitaCuenta(id) {
  const a = $("cu-a")?.value || PR, ps = todos.filter((m) => L.cuentaDe(m) === id).map((m) => parche(m.id, {cu: a === PR ? null : a})), nom = nomCu(id);
  cierra(); guarda([...ps, cuP(id, {del: 1})], `Quitada: ${nom}`);
}
function aspecto() { const t = "tema" in aj ? aj.tema || "" : marca("tema") || ""; window.ponModo?.(t); if (!demo) marca("tema", t); }
function vAjustes() {
  const b = todos.filter((m) => m.o === "b"), u = b.reduce((a, m) => m.f > a ? m.f : a, ""), nr = Object.values(aj.reglas || {}).filter(Boolean).length;
  return `${tit("Ajustes")}<p class="mut peq" id="estado2"></p>
  <section class="sec"><h2>Aspecto</h2><div class="seg">${[["", "Automático"], ["claro", "Claro"], ["oscuro", "Oscuro"]].map(([v, t]) => `<button data-a="tema" data-id="${v}" aria-pressed="${(aj.tema || "") === v}">${t}</button>`).join("")}</div><p class="mut peq">Automático sigue el modo del móvil.</p></section>
  <section class="sec"><h2>Categorías</h2><p>Cámbiales el nombre, ordénalas, elimina las que no uses o crea otras. También se abre al mantener pulsada una categoría.</p><button class="b" data-a="cats">Editar categorías</button></section>
  <section class="sec"><h2>Fichero del banco</h2><p>${u ? `Tienes ${b.length} movimientos del banco, el último del ${loc(u, {day: "numeric", month: "long", year: "numeric"})}. Los saldos están en <a href="#cuentas" style="color:var(--ac)">Cuentas</a>.` : "Todavía no has subido ninguno."} Lee el Excel de la cuenta y de la tarjeta prepago de BBVA, el de «Gestor de gastos», Cuaderno 43 y CSV. Los PDF, no. Puedes elegir varios a la vez: en Android, mantén pulsado el primero y toca los demás.${ANDROID ? " También puedes compartir el Excel con Dinerico desde otra app." : ""}</p><button class="b" data-a="subir">Subir fichero</button><label class="pre" style="border-top:1px solid var(--line);padding-top:12px"><span>Días que tarda la tarjeta en cobrarse<br><span class="mut peq">Solo si no apuntaste la compra y el fichero no trae su fecha</span></span><select id="aj-ret" data-c="retraso">${[0, 1, 2, 3, 4, 5].map((n) => `<option ${n === (aj.retraso ?? 0) ? "selected" : ""}>${n}</option>`).join("")}</select></label></section>
  <section class="sec"><h2>Precios de tus inversiones</h2><p>Con una clave gratuita de <a href="https://twelvedata.com/register" target="_blank" rel="noopener noreferrer" style="color:var(--ac)">Twelve Data</a> se actualizan solos al abrir la app: acciones y ETF de Estados Unidos, y cripto. Las bolsas europeas y los fondos se ponen a mano.</p><label class="campo"><span class="mut peq" style="font-weight:400">Tu clave</span><input id="aj-td" data-c="td" value="${E(marca("td") || "")}" placeholder="Pégala aquí" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"></label><p class="mut peq" id="td-e">${marca("td") ? E(tPrecios()) : "Se queda en este móvil y no va en las copias."}</p></section>
  <section class="sec"><h2>Copia de seguridad</h2><p>${tCopia()}. Tienes ${todos.length} movimientos y ${nr} comercios aprendidos.</p><div class="fila"><button class="b p" data-a="copia">Guardar copia</button><button class="b" data-a="restaurar">Traer una copia</button><button class="b" data-a="csv">Exportar a CSV</button></div><p class="mut peq">${IOS ? "Elige «Guardar en Archivos» y una carpeta de iCloud Drive, para que siga ahí si pierdes el móvil." : ANDROID ? "Se guarda en Descargas. Súbela a Google Drive, para que siga ahí si pierdes el móvil." : "Guárdala fuera de este móvil, por si lo pierdes."}</p></section>
  <section class="sec"><label class="pre" style="grid-template-columns:minmax(0,1fr) 178px"><span><b>Contar desde</b><br><span class="mut peq">Lo anterior es historial</span></span><input type="month" data-c="desde" id="aj-de" value="${E(ini())}" style="padding-inline:8px"></label></section>
  <section class="sec"><h2>Bloqueo con huella</h2><p>${marca("huella") ? "Activado. Se pide al abrir la app y al volver después de un minuto fuera." : "Pide tu huella al abrir la app y al volver después de un minuto fuera."}</p><button class="b" data-a="${marca("huella") ? "quitahuella" : "ponhuella"}">${marca("huella") ? "Quitar el bloqueo" : "Activar"}</button><p class="mut peq">La comprueba tu móvil: la app nunca ve tu huella. También vale el PIN del móvil. Ten una copia de seguridad: si el móvil deja de reconocerte, habrá que borrar los datos de la app.</p></section>
  <section class="sec"><h2>Privacidad</h2><p>Tus datos están solo en este móvil: no hay cuenta ni servidor. Del número de cuenta solo se guardan las cuatro últimas cifras.</p><p>Al buscar precios, el servicio de cotizaciones recibe el nombre o código de la inversión. Nunca cuánto tienes.</p><button class="b r" data-a="borrar">${Date.now() - armado < 5000 ? "Pulsa otra vez: se borra todo y no se puede deshacer" : "Borrar todos mis datos"}</button><p class="mut peq">Versión ${VER}</p></section>`;
}
const vMas = () => { const n = bzPropuestas().grupos.reduce((a, g) => a + g.bs.length, 0), k = {cuentas: "naranja", historico: "ac", bizums: "boton", fijos: "rojob", plan: "verdeb", ajustes: "mut"}; return `${tit("Más")}<section class="sec" style="padding-block:4px"><div class="lis">${SEC.slice(3).map(([v, t]) => `<a class="li con" href="#${v}"><span class="ic" style="--t:var(--${k[v]})">${ic(v)}</span><b style="font-weight:500">${t}</b><span class="ch">${v === "bizums" && n ? `<span class="gl num">${n}</span>` : ""}</span></a>`).join("")}</div></section><button class="b" data-a="subir">Subir fichero del banco</button><p class="mut peq" style="text-align:center"><span id="estado2"></span>. ${tCopia()}.</p>`; };

// ---------- histórico: el año (entró, gastado, ahorrado), el ahorro de cada mes y el desglose de lo gastado o lo invertido ----------
function historico() {
  const as = [...new Set(V.map((m) => m.k.slice(0, 4)))].sort(); if (as.length && !as.includes(S.a)) S.a = as.at(-1);
  const i = as.indexOf(S.a), h = L.historico(V, S.a, ""), kh = hoy().slice(0, 7), pm = PM();
  return `${tit("Histórico", `<div class="paso2"><button data-a="anio" data-n="-1" aria-label="Año anterior" ${i > 0 ? "" : "disabled"}>‹</button><span>${S.a}</span><button data-a="anio" data-n="1" aria-label="Año siguiente" ${i < as.length - 1 ? "" : "disabled"}>›</button></div>`)}
  ${hAnio(h)}${hMeses(h)}
  <div class="seg" role="group" aria-label="Desglose">${[["gas", "Gastado"], ["inv", "Invertido"]].map(([v, t]) => `<button data-a="hdes" data-id="${v}" aria-pressed="${S.d === v}">${t}</button>`).join("")}</div>
  ${S.d === "inv" ? hInvertido(h) : hGastado(kh, pm)}
  <section class="sec">${cb("cobro", "verde", "Llévatelo a Excel", "")}<p>El resumen, las categorías y las inversiones con sus gráficos, y todos los movimientos en una tabla.</p><div class="fila"><button class="b p" data-a="excel" data-id="${S.a}">Descargar ${S.a}</button>${as.length > 1 ? `<button class="b" data-a="excel" data-id="">Todos los años</button>` : ""}</div></section>`;
}
// Un mes está incompleto si es el actual, si aún no se ha subido su fichero o si solo tiene compras cobradas después
function falta(k) { const ub = todos.reduce((a, m) => m.o === "b" && m.f > a ? m.f : a, "").slice(0, 7); return k >= hoy().slice(0, 7) ? "en curso" : k < PM() || (ub && k > ub) ? "incompleto" : ""; }
function avisoH(h) {
  const pm = PM(), d0 = h.meses.find((m) => m.k >= pm)?.k, cuenta = h.meses.filter((m) => !falta(m.k)).length;
  return [d0 && d0.slice(5) !== "01" ? `Hay datos desde ${mesL(d0)}.` : "", h.meses.some((m) => falta(m.k) && m.k >= pm) ? `${cuenta === 1 ? "Solo un mes está completo" : `${cuenta || "Ningún"} ${cuenta ? "meses están completos" : "mes está completo"}`}.` : ""].filter(Boolean).join(" ");
}
function hAnio(h) {
  const {ing, gas, inv: iv} = h, aho = L.r2(ing - gas), sin = L.r2(aho - iv), p = (n) => ing > 0 && aho >= 0 ? `${Math.round(n / ing * 100)}\u00a0%` : "", w = (n) => Math.max(0, Math.min(100, n / ing * 100));
  const f = (c, t, n, x, o) => `<div class="hr ${o || ""}"><span>${c ? `<i style="background:var(--${c})"></i>` : ""}${t}</span><span class="mut num">${p(n)}</span><b class="num ${x || ""}">${eu(n)}</b></div>`;
  const avi = avisoH(h);
  return `<section class="sec">${cb("historico", "ac", ing > 0 ? "Ingresado" : "Gastado", S.a)}<p class="gm num">${eu(ing > 0 ? ing : gas)}</p>
  ${ing > 0 && aho >= 0 ? `<div class="hb" aria-hidden="true"><i style="width:${w(gas)}%;background:var(--rojo)"></i><i style="width:${Math.min(w(iv), 100 - w(gas))}%;background:var(--ac)"></i><i style="flex:1;background:var(--verde)"></i></div>` : ""}
  ${ing > 0 ? `<div>${f("rojo", "Gastado", gas)}${f("", "Ahorrado", aho, aho < 0 ? "mal" : "bien", "g")}${iv ? f("ac", iv < 0 ? "Recuperado de inversiones" : "Invertido", Math.abs(iv), "", "s") : ""}${aho >= 0 && iv > 0 && sin >= 0 ? f("verde", "Sin invertir", sin, "", "s") : ""}</div>` : `<p class="mut">Todavía no hay ingresos en ${S.a}.</p>`}
  ${ing > 0 && aho < 0 ? `<p>Gastaste <b>${eu(-aho)}</b> más de lo que entró.${iv > 0 ? ` Lo invertido salió de lo que ya tenías.` : ""}</p>` : ing > 0 && sin < 0 ? `<p>Has invertido <b>${eu(-sin)}</b> más de lo que ahorraste. Salió de lo que ya tenías.</p>` : ""}${avi ? `<p class="mut peq">${avi}</p>` : ""}</section>`;
}
function hMeses(h) {
  const mx = Math.max(1, ...h.meses.map((m) => Math.abs(m.aho)));
  return `<section class="sec"><div><h2>Mes a mes</h2><p class="mut peq">Lo que ahorraste. Toca un mes para ver sus gastos.</p></div><div>${h.meses.map((m) => { const x = falta(m.k); return `<button class="ha hm" data-a="irres" data-n="${E(m.k)}" aria-label="${Mes(m.k)}: ${m.aho < 0 ? "faltaron" : "ahorraste"} ${ec(Math.abs(m.aho))}${x ? `, ${x}` : ""}"><span class="mut">${loc(m.k, {month: "short"}).replace(".", "").slice(0, 4)}</span><span class="tr"><i style="width:${Math.abs(m.aho) / mx * 100}%;background:var(--${m.aho < 0 ? "rojo" : "verde"});${x ? "opacity:.45" : ""}"></i></span><b class="num ${m.aho < 0 ? "mal" : ""}">${eu(m.aho)}</b><small class="mut num">${x ? `${x[0].toUpperCase() + x.slice(1)}: ` : ""}${m.ing ? `${x ? "e" : "E"}ntró ${eu(m.ing)}, g` : x ? "g" : "G"}astado ${eu(m.gas)}</small></button>`; }).join("")}</div></section>`;
}
function hInvertido(h) {
  const x = L.invertido(inv, VT, S.a, hoy()), mx = Math.max(1, ...x.l.map((p) => Math.abs(p.imp))), ya = x.t === hoy(), vivos = x.c.l.filter((p) => p.valor > 0.004 || p.real);
  if (!x.l.length && !vivos.length) return `<section class="sec"><h2>Nada invertido en ${S.a}</h2><p class="mut">Cuando apuntes una compra o pases dinero a una plataforma, lo verás aquí.</p><button class="b" data-a="nuevo" data-id="inv">Añadir inversión</button></section>`;
  const n = h.meses.filter((m) => m.inv > 0).length;
  return `<section class="sec">${cb("inversiones", "ac", x.tot < 0 ? "Recuperado" : "Invertido", S.a)}<p class="gm num">${eu(Math.abs(x.tot))}</p><p class="mut">${x.tot > 0 ? `Repartido en ${n} ${n === 1 ? "mes" : "meses"}.` : x.tot < 0 ? "Vendiste más de lo que compraste." : "No has metido dinero nuevo."}</p>${x.l.length ? `<div>${x.l.map((p) => { const b = `<span class="n">${E(p.nom)}</span><b class="num">${eu(p.imp)}</b><span class="tr"><i class="${p.imp < 0 ? "d" : ""}" style="width:${Math.abs(p.imp) / mx * 100}%"></i></span>`; return p.prod ? `<button class="cat" data-a="prod" data-id="${E(p.id)}">${b}</button>` : `<div class="cat">${b}</div>`; }).join("")}</div>` : ""}</section>
  ${vivos.length ? `<section class="sec"><div class="entre"><h2>${ya ? "Cómo va" : `A 31 de diciembre`}</h2><span class="mut num">${ec(x.c.valor)}</span></div><p class="fila">${pil(x.ganaAnio, `${x.ganaAnio > 0 ? "+" : ""}${ec(x.ganaAnio)}`)}<span class="mut">${x.ganaAnio < 0 ? "perdido" : "ganado"} en ${S.a}</span></p><div class="lis">${vivos.map((p) => `<button class="li" data-a="prod" data-id="${E(p.id)}"><span><b>${E(p.nom)}</b><small class="num">Pusiste ${ec(p.coste)}</small></span><span class="num"><b>${ec(p.valor)}</b><br>${pil(p.lat || p.real, p.pct == null ? ec(p.real) : pc(p.pct))}</span></button>`).join("")}</div><p class="mut peq">El porcentaje es la ganancia desde que compraste, no solo la de este año.</p></section>` : ""}`;
}
function hGastado(kh, pm) {
  const h = L.historico(V, S.a, S.hc), mx = Math.max(1, ...h.meses.map((m) => m.v)), ce = h.meses.filter((m) => m.k < kh && m.k >= pm), pu = V.filter((m) => m.pt && m.k.startsWith(S.a) && (!S.hc || m.cat === S.hc)), nor = L.historico(normal(), S.a, S.hc).meses.filter((m) => ce.some((x) => x.k === m.k)), med = ce.length ? nor.reduce((a, m) => a + m.v, 0) / ce.length : 0;
  const cs = h.cats.map(([c]) => c); if (S.hc && !cs.includes(S.hc)) cs.unshift(S.hc); const alto = ce.length > 1 ? ce.reduce((a, m) => m.v > a.v ? m : a) : null;
  return `<div class="chips una"><button data-a="hcat" data-id="" aria-pressed="${!S.hc}">Todo</button>${cs.map((c) => `<button data-a="hcat" data-id="${E(c)}" data-lp="${E(c)}" aria-pressed="${S.hc === c}">${E(nombreCat(c))}</button>`).join("")}</div>
  <section class="sec">${cb("historico", "rojo", S.hc ? E(nombreCat(S.hc)) : "Gastado", S.a)}<p class="gm num">${eu(h.tot)}</p><p class="mut">${ce.length ? `${eu(med)} al mes de media en ${ce.length} ${ce.length === 1 ? "mes completo" : "meses completos"}${pu.length ? ", sin contar los gastos puntuales" : ""}.` : "Aún no hay ningún mes completo."}${alto && alto.v > med * 1.1 ? ` El más caro fue ${mesL(alto.k)}.` : ""}${h.meses.some((m) => m.k < pm) ? ` ${Mes(h.meses[0].k).split(" ")[0]} no cuenta para la media: solo tiene compras cobradas después.` : ""}</p>
  <div>${h.meses.map((m) => `<button class="ha" data-a="irmes" data-n="${E(m.k)}" aria-label="${Mes(m.k)}: ${ec(m.v)}"><span class="mut">${loc(m.k, {month: "short"}).replace(".", "").slice(0, 4)}</span><span class="tr"><i style="width:${Math.max(0, m.v / mx) * 100}%"></i></span><span class="num">${eu(m.v)}</span></button>`).join("")}</div></section>
  ${pu.length ? `<section class="sec"><h2>Gastos puntuales</h2><p class="mut peq">Cuentan como gasto, pero no para tu media ni para proponerte presupuestos. Pulsa uno si no lo es.</p><div class="lis">${pu.map(fila).join("")}</div></section>` : ""}
  <section class="sec"><h2>Dónde más has gastado</h2><div class="lis">${h.sitios.slice(0, 10).map((x) => `<button class="li" data-a="buscar" data-id="${E(x.com)}"><span><b>${E(x.com)}</b><small>${x.n} ${x.n === 1 ? "vez" : "veces"}</small></span><span class="num">${ec(x.tot)}</span></button>`).join("") || `<p class="mut">Nada todavía.</p>`}</div></section>
  ${S.hc ? "" : `<section class="sec"><h2>Categorías mes a mes</h2><div class="scroll" tabindex="0" role="region" aria-label="Tabla de categorías por mes"><table class="tab num"><thead><tr><th>Categoría</th>${h.meses.map((m) => `<th>${loc(m.k, {month: "short"}).replace(".", "")}</th>`).join("")}<th>Total</th></tr></thead><tbody>${h.cats.map(([c, t]) => `<tr><td>${E(nombreCat(c))}</td>${h.meses.map((m) => `<td>${m.cat[c] ? eu(m.cat[c]) : "–"}</td>`).join("")}<td class="t">${eu(t)}</td></tr>`).join("")}<tr><td>Total</td>${h.meses.map((m) => `<td class="t">${eu(m.gas)}</td>`).join("")}<td class="t">${eu(h.gas)}</td></tr></tbody></table></div></section>`}`;
}

// ---------- inversiones ----------
const TIP = {"Acciones": ["acción", "acciones", "Precio por acción", "ISIN o ticker"], "ETF": ["participación", "participaciones", "Precio por participación", "ISIN"], "Fondo": ["participación", "participaciones", "Valor liquidativo", "ISIN"], "Cripto": ["unidad", "unidades", "Precio por unidad", "Símbolo, como BTC"], "Plan de pensiones": ["participación", "participaciones", "Valor liquidativo", "Código DGS"]};
const TIPOS = ["Acciones", "ETF", "Fondo", "Cripto", "Cuenta remunerada o depósito", "Plan de pensiones", "Otro"], GRUPO = {"Acciones": "Acciones y ETF", "ETF": "Acciones y ETF", "Fondo": "Fondos", "Cripto": "Cripto", "Plan de pensiones": "Planes de pensiones"}, CTA = "Cuenta remunerada o depósito"; // las de tipo CTA van con las cuentas de las plataformas: un solo sitio para el dinero sin invertir
const fnu = (n, d) => (n || 0).toLocaleString("es-ES", {maximumFractionDigits: d ?? 8, useGrouping: "always"});
const nU = (n, t) => `${fnu(n, n >= 1 ? 4 : 8)} ${(TIP[t] || TIP.Acciones)[n === 1 ? 0 : 1]}`;
const fp = (n) => n == null ? "–" : new Intl.NumberFormat("es-ES", {style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n) < 1 ? 6 : 4, useGrouping: "always"}).format(n);
const cm = (n, d) => n == null || !isFinite(n) ? "" : String(+n.toFixed(d ?? 8)).replace(".", ",");
const hace = (f) => { const d = L.dn(hoy()) - L.dn(f); return d <= 0 ? "hoy" : d === 1 ? "ayer" : d < 60 ? `hace ${d} días` : `del ${dia(f)} ${f.slice(0, 4)}`; };
const RANGO = [["1m", "1 M", 30], ["3m", "3 M", 91], ["1a", "1 A", 365], ["todo", "Todo", 0]];
function inversiones() {
  const c = cart(), gs = {}; for (const p of c.l) if (p.tipo !== CTA) (gs[GRUPO[p.tipo] || "Otras"] ||= []).push(p);
  const nomPl = [...new Set([...c.l.map((p) => p.donde).filter(Boolean), ...L.PLATS.map((x) => x[0])])];
  const sueltas = c.sueltas.length ? `<section class="sec"><h2>¿A qué van estas transferencias?</h2><p class="mut">No cuentan como gasto. Si solo has metido dinero en la plataforma, elige su cuenta.</p><div>${c.sueltas.slice(0, 20).map((m) => `<div class="pre" style="grid-template-columns:minmax(0,1fr) 170px"><span><b>${E(m.com)}</b><br><span class="mut peq num">${ec(Math.abs(m.imp))}, ${dia(m.fc)}</span></span><select data-c="inv" data-id="${E(m.id)}" aria-label="Destino de ${E(m.com)}"><option value="">Elegir…</option>${c.l.map((p) => `<option value="${E(p.id)}">${E(p.nom)}</option>`).join("")}${nomPl.map((n) => `<option value="${L.idSaldo(n)}">Cuenta de ${E(n)}</option>`).join("")}<option value="no">No es inversión</option></select></div>`).join("")}</div></section>` : "";
  if (!c.hay) return `${tit("Inversiones")}<section class="sec"><span class="ic" style="--t:var(--verdeb)">${ic("inversiones")}</span><h2>Apunta tu primera inversión</h2><p class="mut">Pones cuánto pagaste y cuántas compraste, y la app saca el precio de cada una. Vale para acciones, ETF, fondos y cripto. No cuenta como gasto.</p><button class="b p" data-a="nuevo" data-id="inv">Añadir inversión</button></section>${sueltas}${secSaldos(c)}`;
  const ca = [...c.l.filter((p) => p.valor > 0.004).map((p) => ({k: p.id, nom: p.nom, v: p.valor})), ...c.saldos.map((x) => ({k: x.id, nom: `Cuenta de ${x.nom}`, v: x.valor}))], co = colores(ca.map((x) => x.k).sort()); for (const x of ca) x.c = co[x.k];
  const repa = ca.length > 1 ? `<section class="sec"><h2>Dónde está tu dinero</h2>${barraR([...ca].sort((a, b) => a.c.localeCompare(b.c)))}<div class="lis">${[...ca].sort((a, b) => b.v - a.v).map((x) => `<div class="li con" style="min-height:42px;padding:6px 0"><i class="pt" style="background:${x.c}"></i><span>${E(x.nom)}</span><span class="num"><b>${Math.round(x.v / c.valor * 100)} %</b></span></div>`).join("")}</div></section>` : "";
  const an = hoy().slice(0, 4), tot = L.invertido(inv, VT, an, hoy()).tot, ren = [...Object.keys(taes)].map(rinde).filter((r) => r && r.v > 0).reduce((a, r) => a + r.anual, 0), da = (b, t, k) => `<div><b class="num ${k || ""}">${b}</b><span class="mut peq">${t}</span></div>`;
  const ks = Array.from({length: 6}, (_, i) => L.mesMas(hoy().slice(0, 7), i - 5)), bm = L.aportes(VT, inv, aj, ks), im = L.inversionMes(VT, inv, aj, hoy().slice(0, 7)), mb = Math.max(1, im.pide, ...bm.map(Math.abs));
  const ritmo = `<section class="sec"><h2>Tu ritmo</h2><div class="st">${da(ec(tot), `invertido en ${an}`)}${da(ec(bm.reduce((a, x) => a + x, 0) / 6), "al mes, últimos 6 meses")}${ren > 0 ? da(ec(ren), "de intereses al año, estimado", "bien") : ""}</div>${bm.some((x) => x) || im.pide ? `<div class="bme" role="img" aria-label="${im.pide ? `Tu plan es de ${ec(im.pide)}. ` : ""}Invertido cada mes: ${ks.map((k, i) => `${mesL(k)} ${ec(bm[i])}`).join(", ")}">${ks.map((k, i) => `<div title="${Mes(k)}: ${ec(bm[i])}"><span class="num">${bm[i] ? eu(bm[i]) : "&nbsp;"}</span><span class="co"><i class="${bm[i] < 0 ? "n" : ""}" style="height:${Math.abs(bm[i]) / mb * 100}%"></i>${im.pide ? `<s style="bottom:${im.pide / mb * 100}%"></s>` : ""}</span><span class="mut">${loc(k, {month: "short"}).replace(".", "")}</span></div>`).join("")}</div>${bm.some((x) => x < 0) ? `<p class="mut peq">En gris, los meses en que sacaste más de lo que metiste.</p>` : ""}` : ""}${im.pide ? `<p class="mut"><span class="lpl" aria-hidden="true"></span>Tu plan: <b class="num">${eu(im.pide)}</b> al mes. ${im.ok ? "Este mes ya está hecho." : `Este mes llevas ${eu(im.hecho)}.`}</p>` : ""}<a class="b" href="#plan">${im.pide ? "Cambiar el plan" : "Ponerte un plan al mes"}</a></section>`;
  const conP = c.l.some((p) => p.modo === "uds" && p.uds > 0), viejo = c.l.filter((p) => p.modo === "uds" && p.uds > 0 && p.uf).map((p) => p.uf).sort()[0];
  const fi = (p) => { const u = p.modo === "uds", v = p.ps.slice(-20).map((x) => x.v); const r = rinde(p.id); return `<button class="li bol" data-a="${S.ed ? "quitaprod" : "prod"}" data-id="${E(p.id)}"><span><b>${E(p.nom)}</b><small class="num">${u ? `${nU(p.uds, p.tipo)}<br>a ${fp(p.precio)}` : E(p.donde || p.tipo) + (r ? `<br>${tTae(r.tae)}` : "")}${u && p.sin ? "<br>falta decir cuántas" : ""}</small></span>${v.length > 1 ? spark(v, p.lat < 0 ? "var(--rojo)" : "var(--verde)") : "<span></span>"}<span class="num"><b>${ec(p.valor)}</b><br>${S.ed ? QUITA : u && !p.uds && !p.sin ? pil(p.real, `${p.real > 0 ? "+" : ""}${ec(p.real)}`) : pil(p.lat, p.pct == null ? ec(p.lat) : pc(p.pct))}</span></button>`; };
  return `${tit("Inversiones", `<span class="fila" style="flex-wrap:nowrap"><button class="b t" data-a="edinv">${S.ed ? "Listo" : "Editar"}</button>${S.ed ? "" : `<button class="b" data-a="nuevo" data-id="inv">Añadir</button>`}</span>`)}${S.ed ? `<p class="mut">Toca lo que quieras quitar. Puedes deshacerlo justo después.</p>` : ""}<section class="sec"><p class="gn num" style="font-size:clamp(46px,13vw,64px)">${ec(c.valor)}</p><p class="fila">${pil(c.gana, `${c.gana > 0 ? "+" : ""}${ec(c.gana)}${c.pct == null ? "" : ` · ${pc(c.pct)}`}`)}<span class="mut">sobre ${ec(c.puesto)} que has puesto</span></p><svg id="grafi" class="graf" role="img" aria-label="Evolución del valor y de lo aportado"></svg><div class="seg" id="seg-r">${RANGO.map(([v, t]) => `<button data-a="rango" data-id="${v}" aria-pressed="${S.r === v}">${t}</button>`).join("")}</div></section>
  ${conP ? `<section class="sec"><div class="entre" style="align-items:center"><div><h2>Precios</h2><p class="mut peq">${viejo ? `El más antiguo es ${hace(viejo).replace(/^hace/, "de hace").replace(/^(hoy|ayer)$/, "de $1")}` : "Sin actualizar"}</p></div><button class="b p" style="white-space:nowrap;flex:none" data-a="precios">Actualizar precios</button></div>${marca("td") ? `<p class="mut peq">${marca("preciomal") ? E(MAL[marca("preciomal")] || "") : `Los de Estados Unidos y cripto se actualizan solos. ${E(tPrecios())}`}</p>` : `<a class="peq" style="color:var(--ac)" href="#ajustes">Actualizarlos solos con una clave gratuita</a>`}</section>` : ""}${sueltas}
  ${S.ed ? "" : repa}${Object.entries(gs).map(([g, l]) => `<section class="sec"><div class="entre"><h2>${g}</h2><span class="mut num">${ec(l.reduce((a, p) => a + p.valor, 0))}</span></div><div class="lis">${l.map(fi).join("")}</div></section>`).join("")}
  ${secSaldos(c, c.l.filter((p) => p.tipo === CTA), fi)}${S.ed ? "" : ritmo}
  <p class="mut peq">El porcentaje es la ganancia sobre lo que pagaste, no una rentabilidad anual.</p>`;
}
function dibujaInv() {
  const s = $("grafi"); if (!s) return; const n = (RANGO.find((x) => x[0] === S.r) || RANGO[3])[2], d = L.serieCartera(inv, VT, hoy(), n ? L.masDias(hoy(), -n) : ""); if (d.length < 2 || d[0].f === d.at(-1).f) { s.style.display = "none"; if (!n) $("seg-r").hidden = true; return; }
  const W = s.clientWidth || 600, H = 200, tv = d.flatMap((x) => [x.valor, x.puesto]), mx = Math.max(...tv), mn = Math.min(...tv), lo = Math.max(0, mn - (mx - mn) * 0.25), a0 = L.dn(d[0].f), a1 = L.dn(d.at(-1).f), x = (f) => ((L.dn(f) - a0) / (a1 - a0)) * (W - 8) + 4, y = (v) => H - 26 - ((v - lo) / ((mx - lo) || 1)) * (H - 58), u = d.at(-1), c = u.valor >= u.puesto ? "var(--verde)" : "var(--rojo)", li = d.map((z, i) => `${i ? "L" : "M"}${x(z.f).toFixed(1)} ${y(z.valor).toFixed(1)}`).join(""), es = d.map((z, i) => i ? `H${x(z.f).toFixed(1)}V${y(z.puesto).toFixed(1)}` : `M${x(z.f).toFixed(1)} ${y(z.puesto).toFixed(1)}`).join(""), fm = (f) => loc(f, {day: "numeric", month: "short", ...(a1 - a0 > 300 ? {year: "2-digit"} : {})}).replace(/\./g, ""), arr = u.valor >= u.puesto, min = Math.min(...d.filter((z) => x(z.f) > W - 170).flatMap((z) => [z.valor, z.puesto]));
  s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.innerHTML = `<defs><linearGradient id="gi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${li}L${x(u.f)} ${H - 26}L${x(d[0].f)} ${H - 26}Z" fill="url(#gi)"/><path d="${es}" fill="none" stroke="var(--mut)" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/><path d="${li}" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(u.f)}" cy="${y(u.valor)}" r="5" fill="${c}" stroke="var(--panel)" stroke-width="2.5"/>` + etq(W, arr ? Math.min(H - 32, y(min) + 21) : y(u.puesto) - 11, `Has puesto ${eu(u.puesto)}`, "var(--mut)", "end") + etq(0, H - 6, fm(d[0].f), "var(--mut)", "start", 400) + etq(W, H - 6, "Hoy", "var(--mut)", "end", 400) + '<g class="toca"></g>'; s._d = {d, x, y, W, H, fm};
}
// Al tocar o pasar por la gráfica se ve cuánto había ese día
function tocaInv(e) {
  const s = e.target.closest?.("#grafi,#grafe"); if (!s?._d) { for (const g of document.querySelectorAll("#main .toca")) if (g.firstChild) g.innerHTML = ""; return; } const g = s.querySelector(".toca"); const {d, x, y, W, H, fm} = s._d, px = (e.clientX - s.getBoundingClientRect().left) * W / s.clientWidth;
  const z = d.reduce((a, b) => Math.abs(x(b.f) - px) < Math.abs(x(a.f) - px) ? b : a), X = x(z.f), an = X < W / 3 ? "start" : X > W * 2 / 3 ? "end" : "middle";
  g.innerHTML = `<path d="M${X} 20V${H - 26}" stroke="var(--mut)" stroke-width="1"/><circle cx="${X}" cy="${y(z.valor)}" r="5" fill="var(--ink)" stroke="var(--panel)" stroke-width="2"/>` + etq(X, 12, `${fm(z.f)}: ${z.pre ? `unos ${eu(z.valor)}` : ec(z.valor)}`, "var(--ink)", an);
}
for (const t of ["pointermove", "pointerdown"]) $("main").addEventListener(t, tocaInv);
$("main").addEventListener("pointerleave", tocaInv);
const ip = (id, p) => ({d: "inversiones", p: {p: {[id]: p}}});
const fr = (t, i) => `<label class="fr"><span>${t}</span>${i}</label>`;
const cabD = (t, g, izq) => `<div class="cab"><button type="button" class="b" data-a="cerrar">${izq || "Cancelar"}</button><h2>${t}</h2>${g ? `<button class="b g">${g}</button>` : "<span></span>"}</div>`;
const abre = (h) => { dlc.innerHTML = h; if (!dl.open) { dl.showModal(); if (!tE.hidden) ponToast(); } dl.scrollTop = 0; };
// TAE de un saldo o de una cuenta remunerada: lo que habría generado desde el último valor conocido y lo que daría en un año. Es una estimación antes de impuestos: no se suma hasta que la apuntas
function rinde(id) {
  const x = taes[id]; if (!x || !(x.tae > 0)) return null; const h = hoy(), p = inv[id] && !inv[id].del ? L.producto(inv[id], id, VT, h) : null, s = p ? null : cart().saldos.find((z) => z.id === id), v = p ? p.valor : s?.valor || 0;
  const ult = p ? p.uf || "" : VT.reduce((a, m) => m.aju && m.inv === id && m.fc > a ? m.fc : a, ""), d = [x.f || "", ult].sort().at(-1) || h, fl = p ? p.ap.map((m) => ({f: m.fc, x: -m.imp})) : L.flujoSaldo(inv, VT, id);
  return {tae: x.tae, d, v, gen: L.interesTAE(fl, x.tae, d, h, p ? L.producto(inv[id], id, VT, d).valor : null), anual: L.r2(v * x.tae / 100)};
}
const tTae = (n) => n.toLocaleString("es-ES", {maximumFractionDigits: 3}) + " % TAE";
const camposTae = (id) => `<p class="et">Intereses</p><div class="gru">${fr("TAE en %", `<input id="ta-t" name="tae" inputmode="decimal" value="${taes[id]?.tae ? cm(taes[id].tae, 3) : ""}" placeholder="Por ejemplo, 2">`)}${fr("Contar desde", `<input type="date" id="ta-f" name="taef" value="${taes[id]?.f || hoy()}" max="${hoy()}">`)}</div>`;
// Devuelve el cambio de TAE que hay en el formulario, null si no hay ninguno o false si está mal
function leeTae(id) {
  const i = $("ta-t"); if (!i) return null; const t = i.value.trim(), n = t ? L.numero(t.replace("%", "")) : null, f = $("ta-f").value || hoy(), y = taes[id]; if (t && !(n >= 0 && n <= 100)) { invalida(i, "Escribe solo el número, por ejemplo 2,5"); return false; }
  return (n || 0) === (y?.tae || 0) && (!n || f === y?.f) ? null : {d: "inversiones", p: {t: {[id]: n ? {tae: n, f} : null}}};
}
const notaTae = (r, boton) => r ? `<section class="sec"><div class="st" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><b class="num bien">+${ec(r.gen)}</b><span class="mut peq">estimado desde el ${dia(r.d)}</span></div><div><b class="num">${ec(r.anual)}</b><span class="mut peq">en un año, unos ${ec(r.anual / 12)} al mes</span></div></div>${r.gen > 0.004 ? `<button type="button" class="b" data-a="poneint" data-n="${cm(r.v + r.gen, 2)}">${boton}</button>` : ""}<p class="mut peq">Antes de impuestos. Cuando te los paguen, pon el saldo real.</p></section>` : "";
// Saldo que hay en una plataforma sin invertir, como una cuenta remunerada. Sale solo de las transferencias; al poner el de verdad, la diferencia se apunta como intereses o como dinero que ya estaba
const QUITA = `<span class="pil x">Quitar</span>`;
const secSaldos = (c, l = [], fi) => `<section class="sec"><div class="entre" style="align-items:center"><h2>Cuentas y depósitos</h2><button class="b" data-a="saldoplat" data-id="">Añadir</button></div><p class="mut peq">Dinero sin invertir en Trade Republic, MyInvestor u otra plataforma, dé intereses o no.</p>${avisaDoble(c, l)}${c.saldos.length + l.length ? `<div class="lis">${c.saldos.map((x) => { const r = rinde(x.id); let s = 0; const g = L.flujoSaldo(inv, VT, x.id).map((z) => s = L.r2(s + z.x)).slice(-20); return `<button class="li bol" data-a="${S.ed ? "quitasaldo" : "saldoplat"}" data-id="${E(x.id)}"><span><b>${E(x.nom)}</b><small>${r ? `${tTae(r.tae)}<br>unos ${ec(r.anual / 12)} al mes` : "Tócala para poner su TAE"}</small></span>${g.length > 1 ? spark(g, "var(--s1)") : "<span></span>"}<span class="num"><b>${ec(x.valor)}</b><br>${S.ed ? QUITA : x.int ? pil(x.int, `${x.int > 0 ? "+" : ""}${ec(x.int)}`) : pil(0, "0,00 €")}</span></button>`; }).join("")}${l.map(fi).join("")}</div>` : ""}</section>`;
// La misma cuenta apuntada de las dos formas contaría dos veces
function avisaDoble(c, l) {
  const d = c.saldos.filter((x) => l.some((p) => p.valor > 0.004 && (L.idSaldo(p.donde || "") === x.id || L.clave(p.nom).includes(L.clave(x.nom))))); return d.length ? `<p class="peq"><b>${E(d.map((x) => x.nom).join(" y "))}</b> ${d.length > 1 ? "salen" : "sale"} dos veces. Si es el mismo dinero, quita una con «Editar»: ahora se está sumando doble.</p>` : "";
}
function hojaSaldo(id) {
  form = null; const c = cart(), s = c.saldos.find((x) => x.id === id), l = [...new Set([...plats(), ...L.PLATS.map((x) => x[0])])].filter((n) => !c.saldos.some((x) => x.id === L.idSaldo(n))), h = id ? VT.filter((m) => m.aju && m.inv === id && m.imp) : [];
  abre(`<form id="fsp" data-id="${E(id)}" autocomplete="off" novalidate>${cabD(s ? E(s.nom) : "Cuenta o depósito", "Guardar")}<div class="cu"><div class="gru">${s ? "" : fr("Plataforma", `<select id="sp-p">${l.map((n) => `<option>${E(n)}</option>`).join("")}</select>`)}${fr("Saldo de hoy", `<input id="sp-s" inputmode="decimal" value="${s ? cm(s.valor, 2) : ""}" placeholder="0,00 €">`)}</div>
  ${s ? `<p class="et">¿De qué es la diferencia?</p><div class="seg"><label><input type="radio" name="sp-d" value="int" checked>Intereses</label><label><input type="radio" name="sp-d" value="">Dinero mío</label></div><p class="nota mut peq" style="margin-top:0">Los intereses cuentan como ganancia. Elige «Dinero mío» si metiste o sacaste dinero que la app no ha visto.</p>` : `<p class="nota mut peq" style="margin-top:0">No cuenta como gasto ni sale de tu cuenta del banco.</p>`}
  ${camposTae(id)}${notaTae(s && rinde(id), "Apuntar esos intereses")}
  ${h.length ? `<p class="et">Lo que has corregido</p><div class="gru">${h.slice(0, 40).map((m) => `<div class="li"><span>${m.int ? "Intereses" : "Dinero mío"}<small>${dia(m.fc)} ${m.fc.slice(0, 4)}</small></span><span class="num">${ec(-m.imp)} <button type="button" class="b t" data-a="quitaaju" data-id="${E(m.id)}">Quitar</button></span></div>`).join("")}</div>` : ""}
  ${s ? `<button type="button" class="b r" data-a="quitasaldo" data-id="${E(id)}">Quitar de Inversiones</button><p class="nota mut peq">Sus transferencias con el banco dejarán de contar como inversión, pero no pasan a ser gastos.</p>` : ""}</div></form>`);
}
function guardaSaldo(f) {
  const id = f.dataset.id || L.idSaldo($("sp-p").value), t = $("sp-s"), n = L.numero(t.value); if (!(n >= 0)) return invalida(t, "Escribe solo la cantidad, por ejemplo 1250,40");
  const ta = leeTae(id); if (ta === false) return; const d = L.r2(n - (cart().sal[id] || 0)), int = f.dataset.id && f.querySelector("[name=sp-d]:checked")?.value ? 1 : null, h = hoy(); cierra(); if (Math.abs(d) < 0.005) return ta ? guarda([ta], "Guardado") : toast("El saldo ya era ese");
  guarda([...(ta ? [ta] : []), {d: "m-" + h.slice(0, 7), p: {movs: {["a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)]: {o: "m", f: null, fc: h, imp: -d, com: int ? "Intereses" : "Saldo", cat: "Inversión", inv: id, org: "previa", pago: "tarjeta", est: 0, aju: 1, int}}}}], int ? `Intereses apuntados: ${ec(d)}` : "Saldo guardado");
}
function verProd(id) {
  form = null; const p = inv[id] && L.producto(inv[id], id, VT, hoy()); if (!p) return; const u = p.modo === "uds", g = (b, t, c) => `<div><b class="num ${c || ""}">${b}</b><span class="mut peq">${t}</span></div>`;
  const h = p.ap.map((m) => ({f: m.fc, m})).concat(u ? [] : Object.entries(p.val || {}).filter(([, v]) => v != null).map(([f, v]) => ({f, v: v.v ?? v}))).sort((a, b) => b.f.localeCompare(a.f));
  abre(`<form id="fv" data-id="${E(id)}" autocomplete="off">${cabD(E(p.nom), "", "Cerrar")}<div class="cu"><div style="text-align:center"><p class="mut peq">${E([p.tipo, p.tick, p.donde].filter(Boolean).join(" · "))}</p>${u ? `<p class="gm num" style="margin-top:6px">${fp(p.precio)}</p><p class="mut peq">${TIP[p.tipo]?.[2] || "Precio"}, ${p.uf ? hace(p.uf) : "sin fecha"}</p>` : `<p class="gm num" style="margin-top:6px">${ec(p.valor)}</p><p class="mut peq">${p.uf ? `valor ${hace(p.uf)}` : "sin valor actualizado"}</p>`}</div>
  <section class="sec"><div class="st" style="grid-template-columns:repeat(${u ? 3 : 2},minmax(0,1fr))">${u ? g(fnu(p.uds, p.uds >= 1 ? 4 : 8), (TIP[p.tipo] || TIP.Acciones)[1]) + g(p.medio == null ? "–" : p.medio < 1 ? fp(p.medio) : ec(p.medio), "precio medio") + g(fp(p.precio), "precio actual") : ""}${g(ec(p.coste), "has puesto")}${u ? g(ec(p.valor), "vale") : ""}${g(`${p.lat > 0 ? "+" : ""}${ec(p.lat)}`, p.pct == null ? "ganancia" : pc(p.pct), p.lat < 0 ? "mal" : "bien")}</div>${p.real ? `<p class="mut peq">Con lo vendido ${p.real > 0 ? "ganaste" : "perdiste"} ${ec(Math.abs(p.real))}.</p>` : ""}${p.sin ? `<p class="mal peq">Hay ${ec(p.sin)} sin número de ${(TIP[p.tipo] || TIP.Acciones)[1]}. Edita esa compra para ponerlo.</p>` : ""}</section>
  <div class="fila"><button type="button" class="b p" style="flex:1" data-a="nuevo" data-id="inv" data-n="${E(id)}">${u ? "Comprar" : "Aportar"}</button><button type="button" class="b" style="flex:1" data-a="nuevo" data-id="inv" data-n="${E(id)}" data-b="1">${u ? "Vender" : "Retirar"}</button></div>
  <div class="gru">${fr(u ? "Precio nuevo" : "Vale ahora", `<input id="v-v" name="v" inputmode="decimal" placeholder="${u ? cm(p.precio) : cm(p.valor, 2)}">`)}${fr("Fecha", `<input type="date" name="f" id="v-f" value="${hoy()}" max="${hoy()}">`)}<button class="b t an">Guardar ${u ? "precio" : "valor"}</button></div>${u ? "" : notaTae(rinde(id), "Poner ese valor")}
  <p class="et">Movimientos</p><div class="gru">${h.map(({f, m, v}) => m ? `<button type="button" class="li" data-a="editar" data-id="${E(m.id)}"><span>${m.imp < 0 ? (u ? "Compra" : "Aportación") : u ? "Venta" : "Retirada"}<small class="num">${dia(f)} ${f.slice(0, 4)}${m.uds ? ` · ${fnu(m.uds, m.uds >= 1 ? 4 : 8)} a ${fp(m.pu)}` : ""}${m.org === "previa" ? " · ya la tenías" : m.org === "plat" ? " · con saldo" : ""}</small></span><span class="num">${ec(Math.abs(m.imp))}</span></button>` : `<div class="li"><span>Valor actualizado<small class="num">${dia(f)} ${f.slice(0, 4)} · ${ec(v)}</small></span><button type="button" class="b t" data-a="quitaval" data-id="${E(id)}" data-n="${E(f)}">Quitar</button></div>`).join("") || `<p class="mut" style="padding:14px 0">Todavía nada.</p>`}</div><div class="fila"><button type="button" class="b" style="flex:1" data-a="editaprod" data-id="${E(id)}">Editar datos</button><button type="button" class="b r" style="flex:1" data-a="quitaprod" data-id="${E(id)}">Quitar</button></div></div></form>`);
}
function formProd(id) {
  form = null; const p = inv[id];
  abre(`<form id="fp" data-id="${E(id)}" autocomplete="off">${cabD("Editar inversión", "Guardar")}<div class="cu"><div class="gru">${fr("Nombre", `<input id="p-n" name="nom" required maxlength="60" value="${E(p.nom)}">`)}${fr("Dónde", `<input id="p-d" name="donde" list="pls" maxlength="40" value="${E(p.donde)}">`)}</div>${p.modo === "uds" ? `<label class="campo"><span class="mut peq" style="padding:0 6px;font-weight:400">${TIP[p.tipo]?.[3] || "Código"}</span><input id="p-t" name="tick" value="${E(p.tick)}" placeholder="Opcional" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>` : camposTae(id)}<datalist id="pls">${plats().map((x) => `<option value="${E(x)}">`).join("")}</datalist><p class="et">Tipo</p><div class="chips">${TIPOS.filter((t) => !!TIP[t] === (p.modo === "uds")).map((t) => `<label><input type="radio" name="tipo" value="${E(t)}" ${p.tipo === t ? "checked" : ""}>${E(t)}</label>`).join("")}</div></div></form>`);
}
const invalida = (i, t) => { i.setCustomValidity(t); i.reportValidity(); i.addEventListener("input", () => i.setCustomValidity(""), {once: true}); };
function guardaProd(e) {
  const f = e.target, fd = new FormData(f), id = f.dataset.id;
  if (f.id === "fv") { const i = $("v-v"), v = L.numero(i.value), f0 = fd.get("f") || hoy(), u = inv[id].modo === "uds"; if (!(v >= 0) || (u && !v)) return invalida(i, u ? "Escribe el precio, por ejemplo 54,20" : "Escribe cuánto vale, por ejemplo 1250,30"); guarda([ip(id, u ? {pre: {[f0]: v}} : {val: {[f0]: {v: L.r2(v), n: L.producto(inv[id], id, VT, f0).delDia}}})], u ? "Precio guardado" : "Valor guardado"); return verProd(id); }
  if (f.id === "fpr") { const ps = []; for (const i of f.querySelectorAll("input[data-p]")) { if (!i.value.trim()) continue; const v = L.numero(i.value); if (!(v > 0)) return invalida(i, "Escribe el precio en euros"); ps.push(ip(i.dataset.p, {pre: {[i.dataset.f || hoy()]: v}})); } cierra(); return ps.length ? guarda(ps, `${ps.length} ${ps.length === 1 ? "precio guardado" : "precios guardados"}`) : 0; }
  const nom = String(fd.get("nom")).trim(), ta = leeTae(id); if (ta === false) return; cierra(); guarda([...(ta ? [ta] : []), ip(id, {nom, tipo: fd.get("tipo") || inv[id].tipo, donde: String(fd.get("donde") || "").trim() || null, ...(fd.has("tick") ? {tick: String(fd.get("tick")).trim().slice(0, 40) || null, ...(String(fd.get("tick")).trim() !== (inv[id].tick || "") || (fd.get("tipo") || inv[id].tipo) !== inv[id].tipo ? {mer: null, td: null} : {})} : {})})], "Guardado");
}
// ---------- precios: Twelve Data recibe solo el nombre o código de cada inversión, nunca cantidades ----------
// El plan gratuito cubre las bolsas de Estados Unidos y las criptomonedas. El precio en dólares se pasa a euros con el cambio del momento
const BOLSAS = new Set(["XNGS", "XNAS", "XNMS", "XNCM", "XNYS", "ARCX", "XASE", "BATS"]), EUROPA = ["XMAD", "XETR", "XAMS", "XPAR", "XMIL"];
const CRIPTO = {bitcoin: "BTC", ethereum: "ETH", ether: "ETH", solana: "SOL", cardano: "ADA", ripple: "XRP", dogecoin: "DOGE", litecoin: "LTC", polkadot: "DOT", chainlink: "LINK"};
const GENERO = {"Acciones": ["Common Stock", "Depositary Receipt", "American Depositary Receipt", "Preferred Stock", "REIT"], "ETF": ["ETF"], "Fondo": ["Mutual Fund"]};
let pide = 0, cods = 0, preciando = false;
async function td(ruta, q, conClave = true) {
  const u = new URL("https://api.twelvedata.com/" + ruta), k = conClave && marca("td"), c = new AbortController(), t = setTimeout(() => c.abort(), 15000); for (const x in q) u.searchParams.set(x, q[x]);
  let r, j; try { r = await fetch(u, {headers: k ? {Authorization: "apikey " + k} : {}, signal: c.signal, credentials: "omit", referrerPolicy: "no-referrer"}); j = await r.json(); } catch { throw {t: "red"}; } finally { clearTimeout(t); }
  if (j?.status === "error" || !r.ok) { const n = +(j?.code || r.status); throw {t: n === 401 ? "clave" : n === 429 ? "limite" : n >= 500 ? "red" : "fuera"}; }
  return j;
}
const MAL = {red: "No hay conexión con el servicio de precios. Prueba otra vez en un rato.", clave: "El servicio no acepta tu clave. Revísala en Ajustes.", limite: "Has llegado al límite gratuito de consultas. Espera un minuto y prueba otra vez.", fuera: "Su bolsa no entra en el servicio gratuito. Escribe el precio."};
const cubierto = (x) => x.access?.plan === "Basic" && BOLSAS.has(x.mic_code);
async function busca(q, tipo) { const l = (await td("symbol_search", {symbol: q, outputsize: 120, show_plan: "true"}, false)).data || [], g = GENERO[tipo]; return g ? l.filter((x) => g.includes(x.instrument_type)) : l; }
// Con qué símbolo se pregunta por una inversión. Se guarda para no buscarlo cada vez; {no: 1} = no está en el servicio gratuito
async function simbolo(p) {
  if (p.td?.s || p.td?.no) return p.td; const c = String(p.tick || "").trim().toUpperCase();
  if (p.tipo === "Cripto") { const s = /^[A-Z0-9]{2,10}$/.test(c) ? c : CRIPTO[L.clave(p.nom)]; return s && s !== "EUR" ? {s: s + "/EUR"} : {no: 1}; }
  if (!GENERO[p.tipo] || !c) return {no: 1};
  const x = (await busca(c, p.tipo)).find((y) => cubierto(y) && (L.isin(c) || y.symbol.toUpperCase() === c)); return x ? {s: x.symbol, m: x.mic_code} : {no: 1};
}
// Devuelve {eur, f, nom, td}. cambios guarda el cambio de cada divisa mientras dura la consulta
async function cotiza(p, cambios) {
  const s = await simbolo(p); if (s.no) throw {t: "fuera", td: s}; const q = await td("quote", s.m ? {symbol: s.s, mic_code: s.m} : {symbol: s.s}), v = +q.close, d = q.currency || "EUR"; if (!(v > 0)) throw {t: "fuera"};
  let eur = v; if (d !== "EUR") { if (!cambios[d]) { const c = +(await td("exchange_rate", {symbol: "EUR/" + d})).rate; if (!(c > 0)) throw {t: "red"}; cambios[d] = c; } eur = v / cambios[d]; }
  return {eur: +eur.toFixed(eur < 1 ? 8 : 4), f: L.fecha(String(q.datetime || "").slice(0, 10)) || hoy(), nom: q.name || p.nom, td: s, nota: d === "EUR" ? "" : `${v.toLocaleString("es-ES", {maximumFractionDigits: 2})} ${d}`};
}
const conUds = () => cart().l.filter((p) => p.modo === "uds" && p.uds > 0), raroP = (v, p) => p.precio && Math.abs(v / p.precio - 1) > 0.25;
const tPrecios = () => { const n = +marca("precios"); if (!n) return "Aún no se han consultado."; const d = new Date(n), h = d.toLocaleTimeString("es-ES", {hour: "2-digit", minute: "2-digit"}), f = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; return `Consultados ${f === hoy() ? "hoy" : `el ${dia(f)}`} a las ${h}.`; };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Al abrir la app, si hace más de tres horas de la última vez. Un salto de más del 25 % no se guarda solo: lo confirmas tú
async function autoPrecios(ya) {
  if (preciando || demo || !listo || !marca("td") || document.hidden || navigator.onLine === false || (!ya && Date.now() - (+marca("precios") || 0) < 108e5)) return; const l = conUds().filter((p) => !p.td?.no); if (!l.length) return;
  preciando = true; const cambios = {}, ps = []; let gasto = 0, mal = "";
  for (const p of l) try { if (gasto > 5) { await espera(61000); gasto = 0; } gasto += 2; const x = await cotiza(p, cambios), z = {}; if (JSON.stringify(x.td) !== JSON.stringify(p.td)) z.td = x.td; if (!raroP(x.eur, p)) z.pre = {[hoy()]: x.eur}; if (Object.keys(z).length) ps.push(ip(p.id, z)); }
  catch (e) { if (e?.t === "fuera") { if (e.td) ps.push(ip(p.id, {td: e.td})); } else { mal = e?.t || "red"; break; } }
  preciando = false; if (!mal) marca("precios", Date.now()); marca("preciomal", mal || null); if (demo) return; if (ps.length) aplica(ps, true); else pintar(true);
}
// Hoja para ver y corregir los precios a mano
async function precios() {
  const l = conUds(), n = ++pide, k = !!marca("td"); form = null;
  abre(`<form id="fpr" autocomplete="off">${cabD("Precios de hoy", "Guardar")}<div class="cu"><p class="mut" id="pr-e" role="status">${k ? "Consultando precios…" : "Escribe los precios y pulsa Guardar. Con una clave gratuita, en Ajustes, muchos se actualizan solos."}</p><div class="gru">${l.map((p, i) => `<div style="padding:10px 0" class="pre"><label for="px-${i}"><b>${E(p.nom)}</b><br><span class="mut peq num">${fp(p.precio)} ${p.uf ? hace(p.uf) : ""}</span></label><input id="px-${i}" data-p="${E(p.id)}" inputmode="decimal" placeholder="${cm(p.precio)}"><p class="peq mut" id="pn-${i}" style="grid-column:1/-1"></p></div>`).join("")}</div><p class="mut peq">En euros por unidad. Los que dejes vacíos no cambian.</p></div></form>`);
  if (!k) return; const cambios = {}; let ok = 0, gasto = 0, mal = "";
  for (let i = 0; i < l.length; i++) {
    const p = l[i], pon = (t, m) => { const e = $("pn-" + i); if (e) { e.textContent = t; e.classList.toggle("mal", !!m); } };
    if (mal) { pon(""); continue; } if (gasto > 5) { $("pr-e").textContent = "El servicio gratuito va por tandas. Sigo en un minuto…"; await espera(61000); gasto = 0; } if (n !== pide || !$("fpr")) return; gasto += 2;
    try { const x = await cotiza(p, cambios); if (n !== pide || !$("fpr")) return; ok++; const j = $("px-" + i), raro = raroP(x.eur, p); if (!j.value && !raro) { j.value = cm(x.eur, x.eur < 1 ? 6 : 4); j.dataset.f = hoy(); }
      pon(`${raro ? `Encontrado ${fp(x.eur)}, pero cambia mucho: escríbelo solo si es correcto. ` : ""}${p.precio ? pc((x.eur / p.precio - 1) * 100) + " · " : ""}${x.nom.slice(0, 50)}${x.nota ? " · " + x.nota : ""} · ${dia(x.f)}`, raro);
    } catch (e) { if (n !== pide || !$("fpr")) return; if (e?.t === "fuera") pon(p.tick || p.tipo === "Cripto" ? MAL.fuera : "Añade su código en Editar datos o escribe el precio."); else mal = e?.t || "red"; }
  }
  if ($("pr-e")) $("pr-e").textContent = mal ? MAL[mal] : ok ? "Revísalos y pulsa Guardar." : "Escribe los precios y pulsa Guardar."; if (ok && !mal) marca("precios", Date.now());
}

// Busca el código por el nombre, para no tener que copiarlo
function avisoCod(t, tipo) { const v = L.isin(t); return v ? `<span class="bien">ISIN correcto.</span>` : v === false ? `<span class="mal">Ese ISIN no es válido. Revisa si falta o sobra algún carácter.</span>` : !String(t || "").trim() ? "Con este código la app sabe qué precio buscar." : ["Fondo", "ETF"].includes(tipo) ? "Mejor pon el ISIN: identifica el producto exacto." : ""; }
const verCand = (f) => !f.cand ? "" : typeof f.cand === "string" ? `<p class="mut" role="status" style="padding:0 6px">${E(f.cand)}</p>` : `<div class="gru">${f.cand.map((x, i) => `<button type="button" class="cand" data-a="usacod" data-n="${i}" ${i ? 'style="border-top:1px solid var(--line)"' : ""}><span><b>${E(x.nom)}</b><small>${E([x.tick, x.mer].filter(Boolean).join(" · "))}</small></span><span class="peq mut">${x.td ? "precio solo" : "a mano"}</span></button>`).join("")}</div>`;
async function buscaCod() {
  const f = form, cr = f.np_tipo === "Cripto", q = (f.np_nom || "").trim() || (f.np_tick || "").trim(), n = ++cods, ESP = "Buscando…", pon = (c) => { if (n !== cods || form !== f) return; f.cand = c; const e = $("cr"), b = $("bc"); if (e) e.innerHTML = verCand(f); if (b) b.disabled = c === ESP; };
  if (!q) return invalida($("a-nom"), "Escribe el nombre, por ejemplo Apple"); pon(ESP);
  try {
    if (cr) { const s = CRIPTO[L.clave(q)] || q.toUpperCase().replace(/[^A-Z0-9]/g, ""), l = (await busca(s + "/EUR")).filter((x) => x.symbol === s + "/EUR"); return pon(l.length ? [{nom: String(l[0].instrument_name || s).replace(/ Euro$/, ""), tick: s, mer: "en euros", td: {s: s + "/EUR"}}] : "No la he encontrado. Prueba con su símbolo, por ejemplo BTC."); }
    const cod = L.isin((f.np_tick || "").trim()) ? f.np_tick.trim() : q, v = new Set(), l = (await busca(cod, f.np_tipo)).filter((x) => cubierto(x) || EUROPA.includes(x.mic_code)).sort((a, b) => (cubierto(b) - cubierto(a)) || EUROPA.indexOf(a.mic_code) - EUROPA.indexOf(b.mic_code)).filter((x) => { const k = x.symbol + x.exchange; return v.has(k) ? false : v.add(k); }).slice(0, 6);
    pon(l.length ? l.map((x) => ({nom: String(x.instrument_name).slice(0, 60), tick: String(x.symbol).slice(0, 20), mer: String(x.exchange || "").slice(0, 40), td: cubierto(x) ? {s: x.symbol, m: x.mic_code} : null})) : "No lo he encontrado. Prueba con el nombre completo o pega el código.");
  } catch (e) { pon(MAL[e?.t] || MAL.red); }
}
async function usaCod(i) {
  const f = form, x = f?.cand?.[i], n = ++cods; if (!x) return; f.np_nom = x.nom; if (!L.isin(f.np_tick)) f.np_tick = x.tick; f.np_mer = [L.isin(f.np_tick) ? x.tick : "", x.mer].filter(Boolean).join(", "); f.np_td = x.td || {no: 1}; f.np_eur = null; f.cand = `Elegido: ${x.nom}.${x.td ? "" : " Su precio se pone a mano."}`; pintaForm();
  if (!x.td || !marca("td")) return; try { const c = await cotiza({nom: x.nom, tipo: f.np_tipo, td: x.td}, {}); if (form !== f || n !== cods) return; f.np_eur = c.eur; f.cand = `Elegido: ${x.nom}, a ${fp(c.eur)} hoy.`; const e = $("cr"); if (e) e.innerHTML = verCand(f); } catch {}
}

// ---------- apuntar y editar ----------
let form = null; const dl = $("dl"), dlc = $("dlc");
const freq = () => { const n = {}; V.slice(0, 400).forEach((m) => m.imp < 0 && (n[m.cat] = (n[m.cat] || 0) + (m.o === "m" ? 3 : 1))); return L.ordenCats({c: aj.cats?.c}, "g", L.GASTO).filter((c) => c !== "Efectivo sin detallar").sort((a, b) => (n[b] || 0) - (n[a] || 0)); };
const prods = () => Object.entries(inv).filter(([, p]) => p && !p.del);
const plats = () => [...new Set([...prods().map(([, p]) => p.donde).filter(Boolean), "Trade Republic", "MyInvestor", "Revolut", "BBVA", "DEGIRO", "Binance"])];
function abreForm(f) { form = f; pintaForm(); if (!dl.open) dl.showModal(); dl.scrollTop = 0; if (!f.id && !f.imp && f.tipo !== "inv") setTimeout(() => $("a-imp")?.focus(), 60); }
const nuevo = (x) => abreForm({tipo: "gasto", imp: "", cat: "", com: "", pago: "cuenta", per: 1, fc: "", nota: "", todas: false, inv: "", ret: "", uds: "", pu: "", cms: "", org: "", cu: buenaCu(marca("cu")), sale: buenaCu(marca("cu")), np_nom: "", np_tipo: "Acciones", np_tick: "", np_mer: "", np_eur: null, np_td: null, cand: null, donde: "", donde2: "", ult: [], ...x});
const nuevaInv = (id, ret) => nuevo({tipo: "inv", cat: "Inversión", inv: id || (prods().length ? "" : "nuevo"), ret: ret ? "1" : ""});
// El Bizum ya va en su categoría; lo demás sale de la cuenta. Lo que se apuntó en su día con tarjeta o en efectivo se queda como estaba
const pagoDe = (f, cat) => ["tarjeta", "efectivo"].includes(f.pago) ? f.pago : ["Bizum enviado", "Cobros por Bizum"].includes(cat) ? "bizum" : "cuenta";
function editar(id) { const m = porId.get(id); if (!m) return; if (esTras(m) && trayecto(m)) return hojaTras({id}); const iv = m.cat === "Inversión"; nuevo({id, tipo: iv ? "inv" : m.imp < 0 ? "gasto" : "cobro", inv: iv ? L.destino(m) || "" : "", ret: m.imp > 0 ? "1" : "", uds: cm(m.uds), pu: m.uds ? cm(m.pu ?? Math.abs(m.imp) / m.uds, 6) : "", cms: cm(m.cms), org: m.org || "", cu: buenaCu(m.cu), sale: m.pl || buenaCu(m.cu), ult: m.uds ? ["uds", "imp"] : ["imp"], imp: cm(Math.abs(m.imp), 2), cat: m.cat, com: m.com || "", pago: m.pago || "tarjeta", per: m.per || 1, punt: !!m.pt, fc: m.fc, fijaF: true, nota: m.nota || "", todosDe: m.o === "b" && !L.esBizum(m)}); }
const deInv = (f) => f.inv === "nuevo" ? {nom: f.np_nom.trim(), tipo: f.np_tipo, tick: f.np_tick.trim() || null, donde: (f.donde === "otra" ? f.donde2 : f.donde).trim() || null, modo: TIP[f.np_tipo] ? "uds" : "val", ...(f.np_mer ? {mer: f.np_mer} : {}), ...(f.np_td ? {td: f.np_td} : {}), ...(f.np_eur ? {pre: {[hoy()]: f.np_eur}} : {})} : inv[f.inv] || null;
// Con dos de los tres datos (total, cuántas y precio) sale el tercero. La comisión va aparte del precio
function terna(f) {
  const n = (k) => { const v = L.numero(f[k]); return v > 0 ? v : null; }, c = (n("cms") || 0) * (f.ret ? -1 : 1), t = n("imp"), u = n("uds"), p = n("pu"), fal = ["imp", "uds", "pu"].filter((k) => !f.ult.includes(k)); if (f.ult.length < 2) return;
  const k = fal[0], v = k === "imp" ? u && p && u * p + c : k === "uds" ? t && p && (t - c) / p : t && u && (t - c) / u; f[k] = v > 0 ? cm(v, k === "imp" ? 2 : k === "uds" ? 8 : 6) : ""; const i = $("a-" + k); if (i && i !== document.activeElement) i.value = f[k];
}
const cuenta = (f, P) => { const u = L.numero(f.uds), p = L.numero(f.pu), t = L.numero(f.imp); return u > 0 && p > 0 && t > 0 ? `${nU(u, P?.tipo)} a ${fp(p)}` : ""; };
const im0 = (f) => f.tipo === "cobro" || (f.tipo === "inv" && f.ret);
function pintaForm() {
  const f = form, m = f.id && porId.get(f.id), banco = m?.o === "b", g = f.tipo === "gasto", iv = f.tipo === "inv", ps = prods(), P = iv ? deInv(f) : null, ud = P?.modo === "uds", y = dl.scrollTop;
  const rad = (n, l, v) => l.map(([x, t]) => `<label><input type="radio" name="${n}" value="${E(x)}" ${String(v) === String(x) ? "checked" : ""}>${E(t)}</label>`).join("");
  const cs = catsDe(g ? "g" : "i"), vis = f.todas || !g ? [...cs, ...L.NEUTRO.filter((c) => f.id || (g && c !== "Inversión"))] : cs.slice(0, 8); if (f.cat && !vis.includes(f.cat)) vis.push(f.cat);
  const imp = L.numero(f.imp), marca = m && (aj.fijos || {})[L.clave(m.com)], coms = [...new Set(V.filter((x) => x.com && x.imp < 0).slice(0, 300).map((x) => x.com))].slice(0, 60);
  const titulo = iv ? (f.ret ? (ud || !P ? "Venta" : "Retirada") : ud || !P ? "Compra" : "Aportación") : g ? "Gasto" : "Cobro";
  const cabeza = banco ? `<div style="text-align:center"><p class="gm num">${ec(Math.abs(m.imp))}</p><p class="mut peq" style="margin-top:6px">${E(m.c)}<br>Lo cobró el banco el ${dia(m.f)}${cuentas().length > 1 ? ` en ${E(nomCu(L.cuentaDe(m)))}` : ""}${m.unidos.length ? `. Te costó <b>${ec(-m.neto)}</b> tras los Bizums` : ""}</p></div>` : iv && (ud || !P) ? "" : `<input id="a-imp" name="imp" inputmode="decimal" placeholder="0,00 €" aria-label="Importe en euros" value="${E(f.imp)}">`;
  const fechas = `<div class="gru">${fr(iv ? "Fecha" : "Fecha de compra", `<input type="date" id="a-fc" name="fc" value="${f.fc || hoy()}" max="${iv ? hoy() : L.masDias(hoy(), 366)}">`)}${fr("Nota", `<input id="a-nota" name="nota" value="${E(f.nota)}" maxlength="120" placeholder="Opcional">`)}</div>`;
  const dt = P && (TIP[P.tipo] || TIP.Acciones), det = m && L.plataforma(`${m.c || ""} ${m.com || ""}`), sals = banco ? [...new Set([det, ...ps.map(([, p]) => p.donde)].filter(Boolean))].map((n) => [L.idSaldo(n), `Saldo en ${n}`]) : [], pd = P?.donde;
  // De qué cuenta sale un gasto o a cuál entra un cobro. Lo del banco ya se sabe
  const ps0 = [PR, ...["Trade Republic", "MyInvestor"].map(L.idSaldo)], sitio = banco || iv ? "" : `<p class="et">${g ? "¿De dónde sale?" : "¿A dónde entra?"}</p><div class="chips">${rad("sale", [...new Set([...cuentas().map(([i]) => i), ...misCtas(), ...(esCta(f.sale) ? [f.sale] : [])])].sort((a, b) => ((x) => x < 0 ? 9 : x)(ps0.indexOf(a)) - ((x) => x < 0 ? 9 : x)(ps0.indexOf(b))).map((i) => [i, nomSitio(i)]), f.sale)}</div>`;
  const cuerpo = iv ? `${banco ? "" : `<div class="seg">${rad("ret", [["", P && !ud ? "Aportar" : "Comprar"], ["1", P && !ud ? "Retirar" : "Vender"]], f.ret)}</div>`}${cabeza}
    <p class="et">${f.ret ? "¿Qué vendes?" : "¿Qué compras?"}</p><div class="chips">${rad("inv", [...ps.map(([i, p]) => [i, p.nom + (ps.some(([j, q]) => j !== i && q.nom === p.nom) && p.donde ? ` (${p.donde})` : "")]), ...sals, ...(f.ret ? [] : [["nuevo", "＋ Nueva"]])], f.inv)}</div>
    ${f.inv === "nuevo" ? `<div class="chips">${rad("np_tipo", TIPOS.filter((t) => t !== CTA || f.np_tipo === CTA).map((t) => [t, t]), f.np_tipo)}</div><p class="nota mut peq">¿Es una cuenta con intereses o un depósito? Cierra esto y añádelo en «Cuentas y depósitos».</p><div class="gru">${fr("Nombre", `<input id="a-nom" name="np_nom" maxlength="60" value="${E(f.np_nom)}" placeholder="${{Acciones: "Empresa", ETF: "Nombre del ETF", Fondo: "Nombre del fondo", Cripto: "Bitcoin"}[f.np_tipo] || "Nombre"}">`)}</div>${ud ? `${GENERO[f.np_tipo] || f.np_tipo === "Cripto" ? `<button type="button" class="b" data-a="buscacod" id="bc">${ic("lupa")}&nbsp;Buscar su código</button>` : ""}<div id="cr">${verCand(f)}</div><label class="campo"><span class="mut peq" style="padding:0 6px;font-weight:400">${dt[3]}</span><input id="a-tick" name="np_tick" value="${E(f.np_tick)}" placeholder="${{Fondo: "IE00B4L5Y983", ETF: "IE00B4L5Y983", Cripto: "BTC", "Plan de pensiones": "N5394"}[f.np_tipo] || "US0378331005"}" autocapitalize="characters" autocorrect="off" spellcheck="false" autocomplete="off"></label><p class="nota mut peq" id="tk-n">${avisoCod(f.np_tick, f.np_tipo)}</p>` : ""}<p class="et">¿Dónde?</p><div class="chips">${rad("donde", [...plats().map((x) => [x, x]), ["otra", "Otra…"]], f.donde)}</div>${f.donde === "otra" ? `<div class="gru">${fr("Plataforma", `<input id="a-d2" name="donde2" maxlength="40" value="${E(f.donde2)}">`)}</div>` : ""}` : ""}
    ${ud ? `<div class="gru">${banco ? "" : fr(f.ret ? "Total recibido" : "Total pagado", `<input id="a-imp" class="num" style="font-size:16px;height:auto;font-weight:400;letter-spacing:0;text-align:right" name="imp" inputmode="decimal" placeholder="200,00 €" value="${E(f.imp)}">`)}${fr(`Cuántas ${dt[1]}`, `<input id="a-uds" name="uds" inputmode="decimal" placeholder="4" value="${E(f.uds)}">`)}${fr(dt[2], `<input id="a-pu" name="pu" inputmode="decimal" placeholder="50,00 €" value="${E(f.pu)}">`)}${fr("Comisión", `<input id="a-cms" name="cms" inputmode="decimal" placeholder="0,00 €" value="${E(f.cms)}">`)}</div><p class="cta num" id="cta">${cuenta(f, P)}</p>${f.ult.length < 2 ? `<p class="mut peq" style="padding:0 4px">Rellena dos y sale el tercero. Por ejemplo, 200 € y 4 acciones son 50 € cada una.</p>` : ""}` : ""}
    ${P && !banco ? `<p class="et">${f.ret ? "¿A dónde va el dinero?" : "¿De dónde sale el dinero?"}</p><div class="chips">${rad("org", f.ret ? [["", "A mi cuenta del banco"], ["plat", pd ? `Se queda en ${pd}` : "Se queda en la plataforma"]] : [["", "De mi cuenta del banco"], ["plat", pd ? `De la cuenta de ${pd}` : "De la cuenta de la plataforma"], ["previa", "Ya la tenía"]], f.org)}</div>` : ""}${P || banco ? fechas : ""}${f.id ? `<button type="button" class="b" data-a="noinv">No es una inversión</button>` : ""}`
  : `${cabeza}<div class="ete"><p class="et">Categoría</p><button type="button" class="b t" data-a="${CE ? "catfin" : "cated"}">${CE ? "Listo" : "Editar"}</button></div>${CE ? edCats(g ? "g" : "i") : `<div class="chips">${vis.map((c) => `<label data-lp="${E(c)}"><input type="radio" name="cat" value="${E(c)}" ${f.cat === c ? "checked" : ""}>${E(nombreCat(c))}</label>`).join("")}${g && !f.todas ? `<button type="button" data-a="todascat">Más…</button>` : `<button type="button" data-a="catmas" data-id="${g ? "g" : "i"}">＋ Nueva</button>`}</div>`}${sitio}<div class="gru">${fr(g ? "Dónde" : "De quién", `<input id="a-com" name="com" list="coms" value="${E(f.com)}" placeholder="${g ? "Bar, tienda, plan" : "Nombre"}" maxlength="60">`)}</div><datalist id="coms">${coms.map((c) => `<option value="${E(c)}">`).join("")}</datalist>
  ${g && f.per > 1 ? `<div class="entre" style="align-items:center"><span class="mut">Apuntaste que erais ${E(f.per)}.</span><button type="button" class="b t" data-a="entero">Quitarlo</button></div>` : ""}${fechas}
  ${banco && !m.tp && !L.esBizum(m) && /(^| )(transferencias?|transf|traspasos?)( |$)/.test(L.clave(m.c)) ? `<button type="button" class="b" data-a="estras" data-id="${E(m.id)}">Es entre mis cuentas</button>` : ""}
  ${m && g ? `<div class="gru">${fr("¿Se repite?", `<select name="rep" id="a-rep"><option value="">Que lo detecte la app</option>${[1, 2, 3, 6, 12].map((p) => `<option value="${p}" ${marca?.per === p ? "selected" : ""}>Sí, ${CADA[p]}</option>`).join("")}<option value="no" ${marca?.no ? "selected" : ""}>No es un pago fijo</option></select>`)}</div>` : ""}
  ${m && g ? `<div class="gru"><label class="fr ck"><span>Gasto puntual<br><span class="mut peq">No cuenta para tu media</span></span><input type="checkbox" name="punt" id="a-punt" ${f.punt ? "checked" : ""}></label></div>` : ""}
  ${m?.unidos.length ? `<p class="et">Bizums unidos</p><div class="gru">${m.unidos.map((i) => porId.get(i)).map((b) => `<div class="li"><span>${E(b.com)}<small>${dia(b.fc)} · ${ec(b.imp)}</small></span><button type="button" class="b t" data-a="separar" data-id="${E(b.id)}">Separar</button></div>`).join("")}</div>` : ""}
  ${m && !g ? (m.un ? `<div class="entre" style="align-items:center"><span>Unido a <b>${E([...new Set(m.uns.map((i) => porId.get(i)?.com))].join(" y "))}</b></span><button type="button" class="b" data-a="separar" data-id="${E(m.id)}">Separar</button></div>` : `<button type="button" class="b" data-a="elegir" data-id="${E(m.id)}">Unir a un gasto</button>`) : ""}`;
  const lcu = !banco && iv && P && cuentas().length > 1 ? `<p class="et">${im0(f) ? "¿En qué cuenta?" : "¿De qué cuenta?"}</p><div class="chips">${rad("cu", cuentas().map(([i, c]) => [i, c.nom]), f.cu)}</div>` : "";
  dlc.innerHTML = `<form id="fo" autocomplete="off" novalidate>${cabD(titulo, "Guardar")}<div class="cu">${cuerpo}${lcu}
  ${f.todosDe ? `<div class="gru"><label class="fr ck"><span>${iv ? "Hacer siempre lo mismo con estos cargos" : "Usar siempre esta categoría y este nombre en este comercio"}</span><input type="checkbox" name="todosde" id="a-todos" ${iv || otraRegla(m, m.cat, m.inv) || /revolut|paypal|bizum/i.test(m.com || "") ? "" : "checked"}></label></div>` : ""}
  ${m?.ap ? `<div class="entre" style="align-items:center"><span class="mut">Unido a un apunte tuyo.</span><button type="button" class="b t" data-a="desapunte" data-id="${E(m.id)}">No es el mismo</button></div>` : ""}${f.id ? `<button type="button" class="b r" data-a="quitar">Quitar</button>` : ""}</div></form>`;
  dl.scrollTop = y;
}
const reenfoca = (n, v) => [...dl.querySelectorAll(`[name="${n}"]`)].find((x) => x.type !== "radio" || x.value === v)?.focus({preventScroll: true});
dl.addEventListener("input", (e) => {
  const t = e.target; if (!form || !t.name) return;
  if (t.name === "fc") { form.fc = t.value; form.fijaF = true; } else if (t.name === "punt") form.punt = t.checked; else if (t.type !== "checkbox") form[t.name] = t.value;
  if (t.name === "np_tick") { form.np_mer = ""; form.np_eur = form.np_td = null; $("tk-n").innerHTML = avisoCod(t.value, form.np_tipo); }
  if (t.name === "np_tipo") { form.np_mer = ""; form.np_eur = form.np_td = null; form.cand = null; }
  if (form.tipo === "inv") {
    if (["imp", "uds", "pu", "cms"].includes(t.name)) { const m = form.id && porId.get(form.id); if (t.name !== "cms") { form.ult = [t.name, ...form.ult.filter((x) => x !== t.name)].slice(0, 2); if (m?.o === "b") form.ult = [t.name, "imp"]; } terna(form); if ($("cta")) $("cta").textContent = cuenta(form, deInv(form)); }
    if (["ret", "inv", "np_tipo", "donde"].includes(t.name)) { if (t.name === "ret" && form.inv === "nuevo") form.inv = ""; if (t.name === "ret" && form.org === "previa") form.org = ""; pintaForm(); reenfoca(t.name, t.value); }
    return;
  }
  if (t.name === "com" && !form.cat) { const m = V.find((x) => x.com === t.value && x.imp < 0), c = m?.cat || L.catDe(L.porRegla(t.value), aj.cats?.c); if (L.esCatGasto(c)) { form.cat = c; const r = [...dl.querySelectorAll("[name=cat]")].find((x) => x.value === c); if (r) r.checked = true; else { pintaForm(); const i = $("a-com"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } }
  if (t.name === "cat" && t.value === "Inversión") { form.tipo = "inv"; const d = L.destino(porId.get(form.id) || {}); form.inv = d || (prods().length === 1 ? prods()[0][0] : ""); form.ret = (porId.get(form.id)?.imp || 0) > 0 ? "1" : ""; form.ult = ["imp"]; return pintaForm(); }

});
// Al pegar un código se queda solo con el ISIN, aunque se haya copiado con texto alrededor
dl.addEventListener("paste", (e) => { const i = e.target; if (!i.matches?.("[name=np_tick],[name=tick]")) return; const t = e.clipboardData?.getData("text"); if (!t) return; e.preventDefault(); i.value = L.codigo(t); i.dispatchEvent(new Event("input", {bubbles: true})); });
dl.addEventListener("submit", (e) => {
  e.preventDefault(); if (CE?.act) return $("ce-n") ? catOk() : null; if (["fp", "fv", "fpr"].includes(e.target.id)) return guardaProd(e); if (e.target.id !== "fo") return;
  const f = form, m = f.id && porId.get(f.id), banco = m?.o === "b", fd = new FormData(e.target), iv = f.tipo === "inv", ps = []; let P = null, pid = null, uds = null, pu = null, cms = null, org = null;
  if (iv) {
    pid = f.inv; const sal = pid?.startsWith("s-"); if (!pid) return toast(f.ret ? "Elige qué vendes" : "Elige qué compras"); P = deInv(f); if (!P && !sal) return toast("Elige qué compras");
    if (pid === "nuevo") { if (!P.nom) return invalida($("a-nom"), "Ponle un nombre"); if (f.donde === "otra" && !P.donde) return invalida($("a-d2"), "Escribe la plataforma"); }
    if (P?.modo === "uds") { uds = L.numero(f.uds); if (!(uds > 0)) return invalida($("a-uds"), `Escribe cuántas ${(TIP[P.tipo] || TIP.Acciones)[1]}`); }
  }
  let im = banco ? Math.abs(m.imp) : Math.abs(L.numero(f.imp)); if (!isFinite(im) || !im) return invalida($("a-imp"), iv && uds ? "Escribe el total o el precio" : "Escribe un importe, por ejemplo 12,50");
  if (uds) { cms = L.numero(f.cms) > 0 ? L.r2(L.numero(f.cms)) : null; pu = L.numero(f.pu); if (!(pu > 0)) pu = (im - (cms || 0) * (f.ret ? -1 : 1)) / uds; if (!(pu > 0)) return invalida($("a-cms"), "La comisión es mayor que el total"); pu = +pu.toFixed(6);
    if (f.ret && pid !== "nuevo") { const hay = L.producto(inv[pid], pid, VT.filter((x) => x.id !== f.id), hoy()).uds; if (uds > hay + 1e-8) return invalida($("a-uds"), `Solo tienes ${fnu(hay)}`); } }
  im = L.r2(im) * (banco ? Math.sign(m.imp) : f.tipo === "gasto" || (iv && !f.ret) ? -1 : 1);
  if (iv) { if (pid === "nuevo") { pid = "i" + Date.now().toString(36); ps.push(ip(pid, P)); } if (f.plan?.startsWith("n-") && !pid.startsWith("s-") && aj.rep?.[f.plan]) ps.push({d: "ajustes", p: {rep: {[f.plan]: null, ...(aj.rep[pid] ? {} : {[pid]: {imp: aj.rep[f.plan].imp}})}}}); f.cat = "Inversión"; f.com = P?.nom || (pid.startsWith("s-") ? m?.com || "Transferencia" : "Inversión"); f.per = 1; org = banco ? null : f.org || null; }
  const x = {inv: pid, uds, pu, cms, org}, fc = f.fijaF && f.fc ? f.fc : hoy(), cat = f.cat || (im < 0 ? "Otros" : "Cobros por Bizum"), com = f.com.trim() || nombreCat(cat), per = im < 0 && +f.per > 1 ? +f.per : null, nota = f.nota.trim() || null, ab = ec(Math.abs(im));
  if (!banco && !iv) { x.pl = esCta(f.sale) ? f.sale : null; if (!x.pl) f.cu = f.sale; }
  if (x.pl && im < 0) { const hay = Math.max(0, L.r2(L.cartera(inv, VT.filter((y) => y.id !== f.id), hoy()).sal[x.pl] || 0)); if (-im > hay + 0.005) return invalida($("a-imp"), `En ${nomCta(x.pl)} constan ${ec(hay)}. Si tienes más, pon antes su saldo en Inversiones`); }
  if (!banco && iv && m?.pl) x.pl = null;
  if (!banco && !x.pl && cuentas().length > 1) { x.cu = f.cu; marca("cu", f.cu); }
  if (!m) {
    const id = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), mo = {o: "m", f: null, fc, imp: im, com, cat, pago: pagoDe(f, cat), per, nota, est: 0, t: Date.now(), ...x}, b = org ? null : buscaCargo({...mo, id});
    if (b) { mo.abs = b.id; ps.push(parche(b.id, {del: null, fc, est: 0, cat, com: f.com.trim() || b.com, per, nota, ap: id, duda: null, inv: pid, uds, pu, cms})); }
    ps.push({d: "m-" + fc.slice(0, 7), p: {movs: {[id]: mo}}}); if (!iv && ["resumen", "movimientos"].includes(S.v)) S.k = fc.slice(0, 7); cierra(); guarda(ps, b ? `Apuntado y unido al cargo del banco: ${ab}` : iv ? `${f.ret ? "Venta" : "Compra"} apuntada: ${ab}` : `Apuntado: ${ab} en ${com}`); if (iv && !f.plan && S.v !== "inversiones") location.hash = "inversiones"; return;
  }
  const p = {cat, com, per, nota, fc, duda: null, ...x}; if (!iv && im < 0 && f.punt !== !!m.pt) p.punt = f.punt ? 1 : 0; if (iv && m.un) p.un = null; if (fc !== m.fc) p.est = 0; if (m.o === "m") Object.assign(p, {imp: im, pago: pagoDe(f, cat)}); if (cat !== "Cobros por Bizum" && m.un && m.imp > 0 && !L.esIng(cat)) p.un = null; const bc = m.o === "m" && !m.ap && !org && Math.abs(L.dn(fc) - L.dn(m.fc)) + Math.abs(im - m.imp) + (m.pl && !x.pl ? 1 : 0) > 0 ? buscaCargo({...m, ...p, abs: null, unidos: null}) : null; if (bc) { p.abs = bc.id; ps.push(parche(bc.id, {del: null, fc, est: 0, cat, com, per, nota, ap: m.id, duda: null, ...x})); } // al corregir la fecha o el importe puede aparecer su cargo
  ps.push(parche(m.id, p), ...(iv && banco && pid.startsWith("s-") ? pagadas([{...m, inv: pid}]) : [])); let n = 0;
  if (fd.get("todosde") && (cat !== m.cat || com !== m.com || pid !== (m.inv || null) || otraRegla(m, cat, pid))) { const k = L.claveCom(m.c); ps.push({d: "ajustes", p: {reglas: {[k]: {cat, com, inv: pid}}}}); for (const y of todos) if (y.id !== m.id && y.o === "b" && !y.del && !y.ap && !L.esBizum(y) && L.claveCom(y.c) === k && Math.sign(y.imp) === Math.sign(m.imp)) { ps.push(parche(y.id, {cat, com, duda: null, inv: pid})); n++; } }
  const rep = fd.get("rep"); if (rep != null) { const k = L.clave(com), a = (aj.fijos || {})[k], v = rep === "no" ? {no: 1, per: null} : rep ? {per: +rep, no: null} : null; if (v || a) ps.push({d: "ajustes", p: {fijos: {[k]: v}}}); }
  cierra(); guarda(ps, n ? `Guardado, y cambiados ${n} más de ${com}` : bc ? "Guardado y unido a su cargo del banco" : "Guardado");
});
// Si el cargo del banco ya está subido cuando apuntas a mano, se unen al momento
function buscaCargo(m) { if (m.pago === "efectivo" || m.pl) return null; const c = todos.filter((b) => b.o === "b" && !b.ap && Math.abs(b.imp - m.imp) < 0.005).map((b) => ({...b})); const p = L.casar(c, [{...m}]); return p[0]?.[1] || null; }
function cierra() { if (dl.open) dl.close(); }
dl.addEventListener("submit", (e) => { const f = e.target; if (f.id === "fcu") guardaCuenta(f); if (f.id === "fsp") guardaSaldo(f); if (f.id === "ffi") guardaFijo(f); if (f.id === "frp") guardaRep(f); if (f.id === "ftr") guardaTras(f); if (f.id === "fob") guardaObj(f); if (f.id === "foa") guardaObjAp(f); if (f.id === "fco") copiaClave(); if (f.id === "fcr") abreCopia(); });
dl.addEventListener("close", () => { if (dl.open) return; /* el aviso llega tarde: ya se ha abierto otra hoja */ cifrada = null; form = CE = OR = null; imp = null; pide++; dlc.innerHTML = ""; if (!tE.hidden) ponToast(); else if (tE.parentNode !== document.body) document.body.append(tE); });
dl.addEventListener("click", (e) => { if (e.target === dl) cierra(); });
// Unir un Bizum a cualquier gasto: los que más encajan y, debajo, todos los del mes que se elija
let EL = null; const unibles = () => V.filter((m) => m.imp < 0 && L.esGasto(m) && -m.neto > 0.01);
const filaEl = (m, an) => `<button class="li" data-a="unir" data-id="${E(m.id)}" data-b="${E(EL.id)}"><span><b>${E(m.com)}</b><small>${dia(m.fc)}${an ? ` ${m.fc.slice(0, 4)}` : ""} · ${E(nombreCat(m.cat))}</small></span><span class="num">${ec(-m.neto)}</span></button>`;
function listaEl() {
  const q = L.clave(EL.q), l = unibles().filter((m) => (!EL.k || m.k === EL.k) && (!q || L.clave(`${m.com} ${m.c || ""} ${nombreCat(m.cat)} ${m.nota || ""} ${ec(-m.imp)} ${-m.imp}`).includes(q)));
  return `<div class="gru">${l.slice(0, EL.n).map((m) => filaEl(m, !EL.k)).join("") || `<p class="mut" style="padding:14px 0">${q ? "Ningún gasto coincide" : "No hay gastos"} ${EL.k ? `en ${mesL(EL.k)} de ${EL.k.slice(0, 4)}` : ""}.</p>`}</div>${l.length > EL.n ? `<button type="button" class="b" data-a="elmas">Ver más (${l.length - EL.n})</button>` : ""}`;
}
function elegir(id) {
  const bs = ids(id).map((i) => porId.get(i)).filter(Boolean), b = bs[0]; if (!b) return; const ks = [...new Set([b.fc.slice(0, 7), ...unibles().map((m) => m.k)])].sort().reverse(), c = L.candidatos(V, {...b, nb: null}).slice(0, 4).map((x) => x.m); form = null; EL = {id, k: b.fc.slice(0, 7), q: "", n: 60};
  abre(`<div>${cabD("Elegir gasto")}<div class="cu"><p class="mut" style="text-align:center">¿De qué gasto son los ${ec(bs.reduce((a, x) => a + x.imp, 0))} de ${bs.length > 1 ? `${bs.length} Bizums` : `${E(b.com)}, ${dia(b.fc)}`}?</p>${c.length ? `<p class="et">Los que más encajan</p><div class="gru">${c.map((m) => filaEl(m)).join("")}</div>` : ""}
  <p class="et">Buscar otro</p><div class="gru">${fr("Mes", `<select id="el-k">${ks.map((k) => `<option value="${E(k)}" ${k === EL.k ? "selected" : ""}>${Mes(k)}</option>`).join("")}<option value="">Todos los meses</option></select>`)}</div><div class="busca">${ic("lupa")}<input type="search" id="el-q" placeholder="Nombre, categoría o importe" aria-label="Buscar gasto"></div><div id="el-l" style="display:grid;gap:12px">${listaEl()}</div></div></div>`);
}
dl.addEventListener("input", (e) => { if (!EL || !["el-k", "el-q"].includes(e.target.id)) return; EL[e.target.id === "el-k" ? "k" : "q"] = e.target.value; EL.n = 60; $("el-l").innerHTML = listaEl(); });
// Transporte y la categoría «Gasolina» creada a mano son la misma: todo queda en Gasolina. Se hace una sola vez
function juntaGasolina() {
  const cs = aj.cats?.c || {}, l = Object.keys(cs).filter((c) => c.startsWith("cg-") && cs[c] && !cs[c].del && /^gasolin|^gasoil|^combustible/.test(L.clave(cs[c].nom))); if (demo || aj.cats?.gas || !l.length) return;
  const T = "Transporte", pr = aj.pres || {}, tope = L.r2([T, ...l].reduce((a, c) => a + (pr[c] || 0), 0)), g = aj.cats.g || [], i = g.findIndex((c) => c === T || l.includes(c)), or = g.filter((c) => c !== T && !l.includes(c)); if (i >= 0) or.splice(g.slice(0, i).filter((c) => c !== T && !l.includes(c)).length, 0, T);
  guarda([{d: "ajustes", p: {cats: {gas: 1, ...(i >= 0 ? {g: or} : {}), c: {[T]: {nom: null, del: null, a: null}, ...Object.fromEntries(l.map((c) => [c, {del: 1, a: T}]))}}, ...(tope ? {pres: {[T]: tope, ...Object.fromEntries(l.filter((c) => pr[c]).map((c) => [c, null]))}} : {})}}], "Transporte y Gasolina ya son una sola: Gasolina");
}
// ---------- categorías: mantener pulsada una para ordenar, renombrar, eliminar o crear ----------
const otraRegla = (m, cat, inv) => { const r = m?.c && (aj.reglas || {})[L.claveCom(m.c)]; return !!r && (L.catDe(r.cat, aj.cats?.c) !== cat || (r.inv || null) !== (inv || null)); };
let CE = null; // {sel: la que se pulsó, act: {k: "nom" | "nueva" | "quita", id, t}}
const nMov = (c) => VT.filter((m) => m.cat === c).length;
const pintaCE = () => form ? pintaForm() : pintaCats();
function entraEd(id) { CE = {sel: id || "", act: null}; pintaCE(); }
function pintaCats() {
  const y = dl.open ? dl.scrollTop : 0; abre(`<form id="fcat" autocomplete="off" novalidate>${cabD("Categorías", "", "Listo")}<div class="cu"><p class="et">Gastos</p>${edCats("g")}<p class="et">Cobros</p>${edCats("i")}</div></form>`); dl.scrollTop = y;
}
function edCats(t) {
  const a = CE.act?.t === t ? CE.act : null, l = catsDe(t), n = a?.k === "quita" ? nMov(a.id) : 0;
  return `<div class="chips ed" data-t="${t}">${l.map((c) => `<span class="ec ${CE.sel === c ? "yo" : ""}" data-id="${E(c)}">${L.CLAVES.includes(c) ? "" : `<button type="button" class="qc" data-a="catq" data-id="${E(c)}" aria-label="Eliminar ${E(nombreCat(c))}"></button>`}<button type="button" class="nc" data-a="catn" data-id="${E(c)}" aria-describedby="ce-${t}">${E(nombreCat(c))}</button></span>`).join("")}<button type="button" class="mc" data-a="catm">＋ Nueva</button></div>
  ${a && a.k !== "quita" ? `<div class="gru">${fr(a.k === "nom" ? "Nombre" : "Nueva categoría", `<input id="ce-n" maxlength="28" enterkeyhint="done" value="${a.k === "nom" ? E(nombreCat(a.id)) : ""}" placeholder="${t === "g" ? "Moto, regalos, mascota" : "Alquiler, regalos"}">`)}</div><div class="fila"><button type="button" class="b p" data-a="catok">${a.k === "nom" ? "Guardar nombre" : "Añadir"}</button><button type="button" class="b" data-a="catno">Cancelar</button></div>`
  : a ? `<div class="sec"><p><b>${E(nombreCat(a.id))}</b> tiene ${n} ${n === 1 ? "movimiento" : "movimientos"}. ¿A qué categoría ${n === 1 ? "lo paso" : "los paso"}?</p><select id="ce-a" aria-label="Nueva categoría para sus movimientos">${l.filter((c) => c !== a.id).map((c) => `<option value="${E(c)}" ${c === (t === "g" ? "Otros" : "Otros ingresos") ? "selected" : ""}>${E(nombreCat(c))}</option>`).join("")}</select><div class="fila"><button type="button" class="b r" data-a="catsi">Eliminar</button><button type="button" class="b" data-a="catno">Cancelar</button></div></div>`
  : `<p class="nota mut peq" id="ce-${t}">${t === "g" ? "Arrastra para ordenar y toca un nombre para cambiarlo. Las que no tienen − las usa la app y no se pueden eliminar." : "Las que vienen de serie no se pueden eliminar."}</p>`}`;
}
function catAct(k, id, t) { CE.act = {k, id, t}; pintaCE(); const i = $("ce-n") || $("ce-a"); i?.focus({preventScroll: true}); if (k === "nom") i?.select(); i?.closest(".gru,.sec")?.scrollIntoView({block: "center"}); }
function catQuita(id, t) { if (nMov(id)) return catAct("quita", id, t); catBorra(id, t === "g" ? "Otros" : "Otros ingresos"); }
function catBorra(id, a) {
  const n = nombreCat(id); if (S.cat === id) S.cat = ""; if (S.hc === id) S.hc = ""; if (form?.cat === id) form.cat = ""; CE.act = null; if (CE.sel === id) CE.sel = "";
  guarda([{d: "ajustes", p: {cats: {c: {[id]: {del: 1, a}}}, ...((aj.pres || {})[id] ? {pres: {[id]: null}} : {})}}], `Eliminada: ${n}`); pintaCE();
}
function catOk() {
  const i = $("ce-n"), {k, id, t} = CE.act, n = i.value.trim().replace(/\s+/g, " "), cs = aj.cats?.c || {}, igual = (c) => L.clave(nombreCat(c)) === L.clave(n); if (!L.clave(n)) return invalida(i, "Escribe un nombre");
  const otra = [...catsDe("g"), ...catsDe("i"), "Efectivo sin detallar", ...L.NEUTRO].find((c) => c !== id && igual(c)); if (otra) return invalida(i, "Ya tienes una categoría con ese nombre");
  CE.act = null;
  if (k === "nom") { if (n !== nombreCat(id)) guarda([{d: "ajustes", p: {cats: {c: {[id]: {nom: n === id ? null : n}}}}}], `Ahora se llama ${n}`); return pintaCE(); }
  const vieja = Object.keys(cs).find((c) => cs[c]?.del && L.esIng(c) === (t === "i") && igual(c)), nid = vieja || `c${t}-${Date.now().toString(36)}`; // si la habías eliminado, vuelve con sus movimientos
  CE.sel = nid; if (form) form.cat = nid; guarda([{d: "ajustes", p: {cats: {[t]: [nid, ...catsDe(t)], c: {[nid]: vieja ? {del: null, a: null} : {nom: n}}}}}], vieja ? `Recuperada: ${cs[vieja].nom || vieja}` : `Añadida: ${n}`); pintaCE();
}
const ordena = (cont) => { const t = cont.dataset.t, l = [...cont.querySelectorAll(".ec")].map((x) => x.dataset.id); if (l.join("|") !== catsDe(t).join("|")) guarda([{d: "ajustes", p: {cats: {[t]: l}}}]); };
// Pulsación larga y arrastre. Con el dedo se escuchan los eventos del propio elemento, que siguen llegando aunque la lista se vuelva a pintar
let lp = null, arr = null, callar = 0; const calma = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
function pulsa(t, x, y) {
  const el = t.closest?.("[data-lp],.ec"); if (!el) return false; const ed = el.matches(".ec");
  lp = {el, id: ed ? el.dataset.id : el.dataset.lp, x, y, ed, t: ed ? 0 : setTimeout(larga, 450)}; return true;
}
function larga() { const p = lp; if (!p || p.ed) return; clearTimeout(p.t); callar = Infinity; try { navigator.vibrate?.(12); } catch {} getSelection()?.removeAllRanges(); entraEd(p.id); lp = {...p, ed: true, el: [...dl.querySelectorAll(".ec")].find((x) => x.dataset.id === p.id) || null}; }
function mueve(x, y) {
  if (!lp) return; const d = Math.hypot(x - lp.x, y - lp.y);
  if (!lp.ed) { if (d > 10) { clearTimeout(lp.t); lp = null; } return; }
  if (!arr) { if (d < 6 || !lp.el?.isConnected) return; const r = lp.el.getBoundingClientRect(), den = lp.x > r.left && lp.x < r.right && lp.y > r.top && lp.y < r.bottom; arr = {el: lp.el, gx: den ? lp.x - r.left : r.width / 2, gy: den ? lp.y - r.top : r.height / 2, ult: null, no: 0}; lp.el.classList.add("va"); requestAnimationFrame(rueda); }
  arr.x = x; arr.y = y; coloca();
}
function coloca() {
  const {el} = arr, h = document.elementFromPoint(arr.x, arr.y)?.closest?.(".ec,.mc"), ok = h && h !== el && h.parentNode === el.parentNode;
  if (!ok) arr.ult = null; else if (h !== arr.ult && performance.now() > arr.no) {
    const l = [...el.parentNode.children].filter((z) => z !== el), a = l.map((z) => z.getBoundingClientRect()), todos2 = [...el.parentNode.children]; arr.ult = h; arr.no = performance.now() + 190;
    h.matches(".mc") || todos2.indexOf(h) < todos2.indexOf(el) ? h.before(el) : h.after(el);
    if (!calma()) l.forEach((z, i) => { const b = z.getBoundingClientRect(), dx = a[i].left - b.left, dy = a[i].top - b.top; if (dx || dy) z.animate([{transform: `translate(${dx}px,${dy}px)`}, {transform: "none"}], {duration: 180, easing: "ease-out"}); });
  }
  el.style.transform = "none"; const r = el.getBoundingClientRect(); el.style.transform = `translate(${arr.x - arr.gx - r.left}px,${arr.y - arr.gy - r.top}px) scale(1.08)`;
}
function rueda() { if (!arr) return; const b = dl.getBoundingClientRect(), y = dl.scrollTop; dl.scrollTop += arr.y < b.top + 80 ? -7 : arr.y > b.bottom - 50 ? 7 : 0; if (dl.scrollTop !== y) coloca(); requestAnimationFrame(rueda); }
function suelta() {
  clearTimeout(lp?.t); lp = null; if (callar === Infinity) callar = Date.now() + 350; if (!arr) return;
  const {el} = arr; arr = null; callar = Date.now() + 350; el.classList.remove("va"); el.style.transform = ""; ordena(el.parentNode); if (CE) pintaCE();
}
document.addEventListener("touchstart", (e) => {
  if (e.touches.length > 1) return suelta(); const t = e.target, c = e.touches[0]; if (!pulsa(t, c.clientX, c.clientY)) return;
  const mv = (z) => { if (lp?.ed && z.cancelable) z.preventDefault(); mueve(z.touches[0].clientX, z.touches[0].clientY); }, fin = () => { t.removeEventListener("touchmove", mv); t.removeEventListener("touchend", fin); t.removeEventListener("touchcancel", fin); suelta(); };
  t.addEventListener("touchmove", mv, {passive: false}); t.addEventListener("touchend", fin); t.addEventListener("touchcancel", fin);
}, {passive: true});
document.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0) pulsa(e.target, e.clientX, e.clientY); });
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && lp) mueve(e.clientX, e.clientY); });
["pointerup", "pointercancel"].forEach((n) => document.addEventListener(n, (e) => { if (e.pointerType === "mouse" && (lp || arr)) suelta(); }));
document.addEventListener("contextmenu", (e) => { const el = e.target.closest?.("[data-lp],.ec"); if (!el || e.target.matches("input")) return; e.preventDefault(); if (lp && !lp.ed) larga(); else if (!lp && el.dataset.lp) entraEd(el.dataset.lp); });
document.addEventListener("click", (e) => { if (Date.now() < callar) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("dragstart", (e) => { if (e.target.closest?.("[data-lp],.ec")) e.preventDefault(); });
dl.addEventListener("keydown", (e) => {
  if (e.target.id === "ce-n" && e.key === "Enter") { e.preventDefault(); return catOk(); } if (e.key === "Escape" && CE?.act) { e.preventDefault(); CE.act = null; return pintaCE(); }
  const b = e.target.closest?.(".nc"), x = b?.parentNode; if (!b) return; const id = b.dataset.id, s = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1}[e.key];
  if (s) { e.preventDefault(); const v = s < 0 ? x.previousElementSibling : x.nextElementSibling; if (!v?.matches(".ec")) return; s < 0 ? v.before(x) : v.after(x); ordena(x.parentNode); pintaCE(); [...dl.querySelectorAll(".nc")].find((z) => z.dataset.id === id)?.focus(); }
  else if (["Delete", "Backspace"].includes(e.key) && !L.CLAVES.includes(id)) { e.preventDefault(); catQuita(id, x.parentNode.dataset.t); }
});
// Menú del botón +
function menu(b) {
  const e = $("mas"); if (e.matches(":popover-open")) return e.hidePopover(); const o = (a, id, i, c, t, d) => `<button data-a="${a}" data-id="${E(id)}"><span class="ic" style="--t:var(--${c})">${ic(i)}</span><span>${t}<small>${d}</small></span></button>`;
  e.innerHTML = o("nuevo", "", "gasto", "rojob", "Gasto", "Lo que acabas de pagar") + o("nuevo", "inv", "inversiones", "verdeb", "Inversión", "Acciones, fondos, cripto o cuenta") + o("nuevo", "cobro", "cobro", "boton", "Cobro", "Dinero que te llega") + o("nuevo", "tras", "bizums", "naranja", "Transferencia", "Entre tus cuentas");
  const r = b.getBoundingClientRect(), abajo = r.top > innerHeight / 2; e.style.left = Math.max(12, Math.min(innerWidth - 282, r.left + r.width / 2 - 135)) + "px"; e.style.top = abajo ? "auto" : r.bottom + 8 + "px"; e.style.bottom = abajo ? innerHeight - r.top + 12 + "px" : "auto"; e.showPopover(); b.setAttribute("aria-expanded", "true"); e.querySelector("button").focus({preventScroll: true});
}
$("mas").addEventListener("toggle", (e) => { if (e.newState === "closed") document.querySelectorAll("[data-a=mas][aria-expanded]").forEach((b) => b.setAttribute("aria-expanded", "false")); });

// ---------- subir ficheros ----------
let imp = null;
const carga = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("No he podido abrir el lector de Excel. Cierra la app y ábrela otra vez.")); document.head.appendChild(s); });
// El Excel se lee en un proceso aparte (lector.js), que se cierra al terminar o si tarda demasiado
const leeExcel = (buf) => new Promise((ok, no) => {
  const w = new Worker("lector.js"), fin = (f, x) => { clearTimeout(t); w.terminate(); f(x); }, t = setTimeout(() => fin(no, new Error("Este Excel tarda demasiado en leerse. Puede estar dañado.")), 45000);
  w.onmessage = (e) => Array.isArray(e.data?.hojas) ? fin(ok, e.data.hojas) : fin(no, new Error("No he podido abrir este Excel. Puede estar dañado o tener contraseña.")); w.onerror = () => fin(no, new Error("No he podido abrir el lector de Excel. Cierra la app, vuelve a abrirla y prueba otra vez.")); w.postMessage(buf, [buf]);
});
async function lee(file) {
  if (file.size > 3e7) throw new Error("Pesa más de 30 MB: no parece un fichero de movimientos."); const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf), ini = String.fromCharCode(...u8.slice(0, 8));
  if (ini.startsWith("%PDF")) throw new Error("Es un PDF. Descarga los movimientos en Excel.");
  const excel = ini.startsWith("PK") || (u8[0] === 0xd0 && u8[1] === 0xcf) || /\.xlsx?$/i.test(file.name);
  if (excel) {
    const hj = await leeExcel(buf), h = L.leerHist(hj); if (h?.fallo) throw new Error(h.fallo); if (h) return [{...h, tipo: "Histórico de tu otra app"}];
    for (const {filas} of hj) { const r = L.leerFilas(filas); if (r) return [{...r, tipo: r.tp ? "Tarjeta prepago" : "Excel"}]; }
    throw new Error(`No encuentro las columnas de fecha, concepto e importe. Esto es lo que veo. ${L.titulos(hj)}`);
  }
  let t; try { t = new TextDecoder("utf-8", {fatal: true}).decode(u8); } catch { t = new TextDecoder("windows-1252").decode(u8); }
  if (L.esN43(t)) { const c = L.leerN43(t); if (c.some((x) => x.movs.length)) return c.map((x) => ({...x, tipo: "Cuaderno 43"})); throw new Error("El fichero está bien, pero no tiene movimientos."); }
  const fc = L.filasCSV(t), h = L.leerHist([{n: file.name, filas: fc}]); if (h?.fallo) throw new Error(h.fallo); if (h) return [{...h, tipo: "Histórico de tu otra app"}];
  const r = L.leerFilas(fc); if (r) return [{...r, tipo: r.tp ? "Tarjeta prepago" : "CSV"}];
  throw new Error("No reconozco el formato. Vale el Cuaderno 43, el Excel o un CSV.");
}
async function sube(files) {
  await abierta();
  if (demo) return toast("Sal primero de los datos inventados"); if (!listo) return toast("Espera un momento: aún estoy abriendo tus datos");
  toast("Leyendo…"); const antes = imp && dl.open ? imp : null, ok = [], mal = []; // con la hoja abierta, se suman a los que ya estaban
  for (const f of files) try { for (const x of await lee(f)) ok.push({...x, nombre: f.name}); } catch (e) { mal.push(`${f.name}: ${e.message}`); }
  quitaToast(); const l = antes ? [...antes.ok] : []; for (const x of ok) { eligeCuenta(x, l); l.push(x); } pintaImp({ok: l, mal: [...(antes?.mal || []), ...mal], tq: antes?.tq || {}});
}
const claveM = (m) => `${m.f}|${m.imp}|${L.clave(m.c)}`, nuevaId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Propone la cuenta de cada fichero. Dos ficheros de las mismas fechas sin nada en común no pueden ser de la misma cuenta
function eligeCuenta(x, l) {
  const cta = x.cta && cuentas().find(([, c]) => c.cta === x.cta)?.[0], s = new Set(x.movs.map(claveM)), fs = x.movs.map((m) => m.f).sort();
  if (x.hist) { x.cu = PR; return mapaHist(x); }
  const igual = l.find((y) => y.movs.some((m) => s.has(claveM(m))));
  const pon = (y) => { x.cu = y.cu; if (y.nueva != null) x.nueva = y.nueva; }, nueva = (n) => { x.cu = nuevaId(); x.nueva = n; };
  if (cta) return pon({cu: cta}); const c = cuentaPara(x); if (c.visto) return pon({cu: c.cu}); if (igual) return pon(igual);
  const choca = l.some((y) => y.cu === c.cu && !y.tp === !x.tp && y.movs.some((m) => m.f >= fs[0] && m.f <= fs.at(-1))); choca ? nueva("") : pon({cu: c.cu});
}
// Histórico de la otra app: a qué categoría va cada una de las suyas y qué se hace con cada cuenta. Lo elegido se recuerda
function mapaHist(x) {
  const g = aj.hist || {}, todas = [...catsDe("g"), ...catsDe("i"), ...L.NEUTRO]; x.mk = {}; x.mc = {};
  const plat = (n) => L.plataforma(n) || L.PLATS.find(([, k]) => k.replace(/ /g, "") === L.clave(n).replace(/ /g, ""))?.[0];
  const pon = (n) => { const a = L.clave(n) || "-", y = g.cta?.[a], p = plat(n); (x.mk[a] ||= {nom: n || "Sin cuenta", n: 0, v: y && y !== "no" ? y : p ? "p:" + p : y ? "nada" : /efectivo|cash|metalico|cartera|monedero/.test(a) ? "efe" : "cu"}).n++; return a; };
  for (const r of x.tras) { r.ks = pon(r.sal); r.ke = pon(r.ent); }
  for (const r of x.hist) {
    const a = r.ka = pon(r.cta), b = r.kc = `${r.sg}|${L.clave(r.cat) || "-"}`, vale = (c) => todas.includes(c) && (!r.sg || L.NEUTRO.includes(c) || L.esIng(c) === r.sg > 0);

    (x.mc[b] ||= {nom: r.cat || "Sin categoría", sg: r.sg, n: 0, v: [g.cat?.[b], todas.find((c) => L.clave(nombreCat(c)) === L.clave(r.cat) && vale(c)), L.catDe(L.catHist(r.cat, r.sg), aj.cats?.c)].find((c) => c && vale(c)) || (r.sg > 0 ? "Otros ingresos" : "Otros")}).n++;
  }
}
// Un traspaso con una plataforma mueve su saldo en Inversiones. Entre dos plataformas son dos apuntes que no pasan por el banco
const trasMapa = (x) => x.tras.flatMap((r) => {
  const s = x.mk[r.ks].v, e = x.mk[r.ke].v, ps = s.startsWith("p:") && s.slice(2), pe = e.startsWith("p:") && e.slice(2), hk = ["t", r.hora, r.ks, r.ke, r.imp, r.nota].join("|"), b = {f: r.f, pago: "tarjeta", nota: r.nota || null, notaB: r.nota || null, cu: x.cu === PR ? null : x.cu}, inv = (n, imp, o) => ({...b, imp, cat: "Inversión", inv: L.idSaldo(n), com: n, hk: hk + (o ? o : ""), ...(o ? {org: "previa"} : {})});
  if (ps && pe) return ps === pe ? [] : [inv(ps, r.imp, "|s"), inv(pe, -r.imp, "|e")];
  if (s === "cu" && pe) return [inv(pe, -r.imp)]; if (ps && e === "cu") return [inv(ps, r.imp)];
  return s === "cu" && e === "efe" ? [{...b, imp: -r.imp, cat: "Efectivo sin detallar", com: "Cajero", hk}] : [];
});
const deMapa = (x) => [...trasMapa(x), ...x.hist.filter((r) => ["cu", "efe"].includes(x.mk[r.ka].v)).map((r) => { const cat = x.mc[r.kc].v, n = r.nota; return {f: r.f, imp: r.sg ? r.imp : L.esIng(cat) ? Math.abs(r.imp) : -Math.abs(r.imp), cat, pago: x.mk[r.ka].v === "efe" ? "efectivo" : "tarjeta", com: (n || r.cat || nombreCat(cat)).slice(0, 60), nota: n.length > 60 ? n : null, notaB: n || null, cu: x.cu === PR ? null : x.cu, hk: [r.hora, r.ka, r.kc, r.imp, r.nota].join("|")}; })];
const secHist = (x) => { const i = imp.ok.indexOf(x), ks = Object.entries(x.mk), cs = Object.entries(x.mc).sort((a, b) => b[1].n - a[1].n), op = (sg) => [...(sg > 0 ? [] : catsDe("g")), ...(sg < 0 ? [] : catsDe("i")), ...L.NEUTRO], ab = (k) => imp.tq["ab" + k] ? "open" : "";
  return `<details class="gru" style="padding:0" data-ab="k" ${ab("k")}><summary style="padding:12px 0;cursor:pointer">Sus cuentas (${ks.length})</summary>${ks.map(([k, v]) => fr(`${E(v.nom)} <span class="mut peq">${v.n}</span>`, `<select data-hk="${i}" data-k="${E(k)}">${[["cu", "Mi cuenta"], ["efe", "Efectivo"], ["nada", "No traer"], ...L.PLATS.map(([p]) => ["p:" + p, `Inversiones: ${p}`])].map(([a, t]) => `<option value="${a}" ${a === v.v ? "selected" : ""}>${t}</option>`).join("")}</select>`)).join("")}</details>${ks.some(([, v]) => v.v.startsWith("p:")) ? `<p class="mut peq">De las que van a Inversiones solo se traen los traspasos, no sus gastos ni sus ingresos.</p>` : ""}
  <details class="gru" style="padding:0" data-ab="c" ${ab("c")}><summary style="padding:12px 0;cursor:pointer">Sus categorías (${cs.length})</summary>${cs.map(([k, v]) => fr(`${E(v.nom)} <span class="mut peq">${v.n}</span>`, `<select data-hc="${i}" data-k="${E(k)}">${op(v.sg).map((c) => `<option value="${E(c)}" ${c === v.v ? "selected" : ""}>${E(nombreCat(c))}</option>`).join("")}</select>`)).join("")}</details>${x.otras.length ? `<p class="mut peq">${x.otras.length === 1 ? "No he usado esta hoja" : "No he usado estas hojas"}: ${E(x.otras.join(", "))}.</p>` : ""}`; };
const traeH = (m) => imp.tq["h" + m.id] ?? !m.dud, dondeT = (m, nc) => m.tp ? "la tarjeta prepago" : nc(L.cuentaDe(m));
// De qué cuenta es un fichero: la que ya tiene más movimientos suyos. Si no hay ninguno, el Excel de BBVA va a la principal y lo demás, a la última usada
function cuentaPara(x) {
  const s = new Set(x.movs.map(claveM)), n = {}; for (const m of todos) if (m.o === "b" && s.has(claveM(m))) n[L.cuentaDe(m)] = (n[L.cuentaDe(m)] || 0) + 1;
  const g = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return {visto: !!g, cu: buenaCu(g ? g[0] : x.bbva ? PR : marca("cuf"))};
}
// Se vuelve a calcular al cambiar de cuenta: los repetidos y los traspasos dependen de ella
function pintaImp(base) {
  const {ok, mal, tq} = base, y = dl.open ? dl.scrollTop : 0; for (const x of ok) for (const m of x.movs) m.cu = x.cu === PR ? null : x.cu;
  const pr = L.preparar(ok.map((x) => x.movs), todos, {reglas: aj.reglas || {}, retraso: aj.retraso ?? 0, hist: ok.flatMap((x) => x.hist ? deMapa(x) : [])}); imp = {ok, mal, tq, ...pr}; const hd = pr.hn.filter((m) => m.dud), hs = pr.hn.length - hd.length, tot = pr.nuevos.length + pr.hn.filter(traeH).length, hay = pr.nuevos.length + pr.hn.length + pr.hp.length > 0; const nc = (id) => { const x = ok.find((y) => y.nueva != null && y.cu === id); return x ? x.nueva || "la cuenta nueva" : nomCu(id); };
  const fs = ok.flatMap((x) => (x.hist ? [...x.hist, ...x.tras] : x.movs).map((m) => m.f)).sort();
  abre(`<div>${cabD(ok.length ? "Antes de guardar" : "No se ha podido leer", "", hay ? "Cancelar" : "Cerrar")}<div class="cu">${mal.map((x) => `<p class="mal">${E(x)}</p>`).join("")}
  ${ok.length > 1 && (cuentas().length > 1 || ok.some((x) => x.nueva != null)) ? `<p class="mut peq" style="padding:0 6px">Comprueba que cada fichero va a su cuenta.</p>` : ""}${ok.map((x) => `<section class="sec"><div><h3 style="overflow-wrap:anywhere">${E(x.nombre)}</h3><p class="mut peq">${x.tipo}${x.cta ? ` · cuenta acabada en ${E(x.cta)}` : ""} · ${(x.hist || x.movs).length} movimientos${x.tras?.length ? ` y ${x.tras.length} ${x.tras.length === 1 ? "traspaso" : "traspasos"}` : ""}</p></div><p>${x.hist ? "Sirve para poner tus categorías a lo del banco y para traer lo que el banco no tenga." : x.tp ? "Se junta con tu cuenta." : x.cuadra === true ? `<b class="bien">Cuadra con el saldo del banco.</b>${x.fin != null ? ` Acaba en ${ec(x.fin)}.` : ""}` : x.cuadra === false ? `<b class="mal">No cuadra con el saldo del banco.</b>${x.fin != null && x.suma != null ? ` Debería acabar en ${ec(x.fin)} y sale ${ec(x.suma)}.` : ""} Puede faltar algún movimiento.` : "El fichero no trae saldos para comprobarlo."}${x.malas ? ` ${x.malas} ${x.malas === 1 ? "línea no se ha" : "líneas no se han"} podido leer.` : ""}</p><div class="gru" style="padding:0">${fr("Cuenta", `<select data-cimp="${ok.indexOf(x)}">${cuentas().map(([i, c]) => `<option value="${E(i)}" ${x.nueva == null && x.cu === i ? "selected" : ""}>${E(c.nom)}</option>`).join("")}<option value="nueva" ${x.nueva != null ? "selected" : ""}>＋ Cuenta nueva</option></select>`)}${x.nueva != null ? fr("Nombre", `<input data-cnom="${ok.indexOf(x)}" maxlength="40" value="${E(x.nueva)}" placeholder="Ahorro, conjunta…">`) : ""}</div>${x.hist ? secHist(x) : ""}${ok.length > 1 ? `<button class="b t r" style="justify-self:start" data-a="quitafich" data-n="${ok.indexOf(x)}">Quitar este fichero</button>` : ""}</section>`).join("")}
  ${ok.length ? `<button class="b" data-a="subir">Añadir otro fichero</button>` : ""}
  ${ok.length ? `<section class="sec"><div class="st"><div><b class="num">${pr.nuevos.length}</b><span class="mut peq">nuevos</span></div><div><b class="num">${pr.repes + pr.hrep}</b><span class="mut peq">repetidos, no se guardan</span></div><div><b class="num">${pr.casados.length}</b><span class="mut peq">unidos a apuntes tuyos</span></div></div><p class="mut peq">Del ${dia(fs[0])}${fs[0].slice(0, 4) !== fs.at(-1).slice(0, 4) ? ` de ${fs[0].slice(0, 4)}` : ""} al ${dia(fs.at(-1))} de ${fs.at(-1).slice(0, 4)}.</p></section>` : ""}
  ${pr.casados.length ? `<p class="et">Estos ya los habías apuntado</p><div class="gru">${pr.casados.slice(0, 30).map(([m, b]) => `<div class="li"><span>${E(m.com)}<small>lo apuntaste el ${dia(m.fc)}, el banco lo cobró el ${dia(b.f)}</small></span><span class="num">${ec(b.imp)}</span></div>`).join("")}</div>` : ""}
  ${pr.traspasos.length ? `<p class="et">Traspasos y recargas</p>${[[pr.traspasos.filter((t) => t.seguro), 1], [pr.traspasos.filter((t) => !t.seguro), 0]].filter(([l]) => l.length).map(([l, si]) => `<details class="gru" ${si && !tq.ver ? "" : "open"} ${si ? "data-ver" : ""}><summary style="padding:12px 0;cursor:pointer">${si ? `${l.length} ${l.length === 1 ? "traspaso o recarga" : "traspasos y recargas"}` : `${l.length} que no tengo ${l.length === 1 ? "claro" : "claros"}`}</summary>${l.map((t) => `<label class="fr ck"><span>${ec(t.e.imp)} de ${E(dondeT(t.s, nc))} a ${E(dondeT(t.e, nc))}<br><span class="mut peq">${dia(t.s.f)}${t.e.f !== t.s.f ? ` y ${dia(t.e.f)}` : ""}${t.seguro ? "" : " · no estoy seguro, compruébalo"}</span></span><input type="checkbox" data-tras="${t.s.id}|${t.e.id}" ${tq[`${t.s.id}|${t.e.id}`] ?? t.seguro ? "checked" : ""}></label>`).join("")}</details>`).join("")}<p class="nota mut peq">Los marcados no cuentan como gasto ni como ingreso, y no salen en la lista de Gastos.</p>` : ""}
  ${((l) => l.length ? `<p class="et">Compras que paga una transferencia</p><div class="gru">${l.map((r) => `<div class="li"><span>${E(yy(r.ms.map((m) => m.com)))}<small>${r.ms.length > 1 ? "Las apuntaste tú. No se cuentan" : "La apuntaste tú. No se cuenta"} otra vez</small></span><span class="num">${ec(r.b.imp)}</span></div>`).join("")}</div>` : "")(reuImp(imp))}
  ${pr.hp.length || pr.hn.length ? `<p class="et">Del histórico de tu otra app</p><section class="sec"><p>${[pr.hp.length ? `<b class="num">${pr.hp.length}</b> ${pr.hp.length === 1 ? "ya está" : "ya están"} en el banco: no se duplican y toman tu categoría y tu comentario.` : "", hs ? `<b class="num">${hs}</b> ${hs === 1 ? "no está" : "no están"} en el banco y se ${hs === 1 ? "añade" : "añaden"}.` : ""].filter(Boolean).join(" ")}</p></section>${hd.length ? `<details class="gru" data-ab="d" ${tq.abd ? "open" : ""}><summary style="padding:12px 0;cursor:pointer">${hd.length} sin pareja en el banco</summary><button type="button" class="b t" data-a="hdtodos">${hd.every(traeH) ? "Desmarcar todos" : "Marcar todos"}</button>${hd.map((m) => `<label class="fr ck"><span>${E(m.com)} · <span class="num">${ec(m.imp)}</span><br><span class="mut peq">${dia(m.f)} ${m.f.slice(0, 4)} · ${E(nombreCat(m.cat))}</span></span><input type="checkbox" data-hd="${E(m.id)}" ${traeH(m) ? "checked" : ""}></label>`).join("")}</details><p class="nota mut peq">Son de días que el banco ya cubre, así que pueden ser pagos repetidos con otro importe. Solo se guardan los que marques.</p>` : ""}` : ""}
  ${hay ? `<button class="b p" data-a="importar" id="b-imp">${tot ? `Guardar ${tot} movimientos` : "Guardar"}</button>` : ""}</div></div>`); dl.scrollTop = y;
}
dl.addEventListener("change", (e) => {
  const t = e.target, i = t.dataset.cimp; if (!imp) return;
  if (t.dataset.tras) imp.tq[t.dataset.tras] = t.checked;
  if (t.dataset.hd) { imp.tq["h" + t.dataset.hd] = t.checked; const n = imp.nuevos.length + imp.hn.filter(traeH).length; $("b-imp").textContent = n ? `Guardar ${n} movimientos` : "Guardar"; }
  if (t.dataset.hk) { imp.ok[t.dataset.hk].mk[t.dataset.k].v = t.value; pintaImp(imp); } if (t.dataset.hc) { imp.ok[t.dataset.hc].mc[t.dataset.k].v = t.value; pintaImp(imp); }
  if (i != null) { const x = imp.ok[i]; if (t.value === "nueva") { x.cu = nuevaId(); x.nueva = ""; } else { x.cu = t.value; delete x.nueva; } pintaImp(imp); if (x.nueva === "") dl.querySelector(`[data-cnom="${i}"]`)?.focus(); }
});
dl.addEventListener("toggle", (e) => { if (imp && e.target.isConnected && e.target.matches?.("[data-ver]")) imp.tq.ver = e.target.open; if (imp && e.target.isConnected && e.target.dataset?.ab) imp.tq["ab" + e.target.dataset.ab] = e.target.open; }, true);
dl.addEventListener("input", (e) => { const i = e.target.dataset?.cnom; if (imp && i != null) imp.ok.forEach((x, j) => { if (x.nueva != null && x.cu === imp.ok[i].cu) { x.nueva = e.target.value; const o = dl.querySelector(`[data-cnom="${j}"]`); if (o && o !== e.target) o.value = x.nueva; } }); });
// Si ya habías puesto a mano el saldo de una plataforma, los traspasos anteriores que se traen ahora estaban dentro de ese saldo: se descuentan de lo apuntado para que no cambie
function anclaSaldos(ps) {
  const a = {}, out = []; for (const m of VT) if (m.aju && (!a[m.inv] || m.fc >= a[m.inv].fc)) a[m.inv] = m; if (!Object.keys(a).length) return out;
  const d = {...D}, l = []; for (const x of ps) d[x.d] = fus(d[x.d] || {}, x.p); for (const k in d) if (k.startsWith("m-")) for (const [id, m] of Object.entries(d[k]?.movs || {})) if (m && m.fc) l.push({...m, id, cat: L.catDe(m.cat, aj.cats?.c)}); const v = L.vista(l);
  for (const id in a) { const m = a[id], s = (w) => L.cartera(inv, w, m.fc).sal[id] || 0, x = L.r2(s(v) - s(VT)); if (Math.abs(x) > 0.004) out.push(parche(m.id, {imp: L.r2(m.imp + x)})); }
  return out;
}
// Compras apuntadas a mano que paga alguna transferencia de estos ficheros
function reuImp(x) {
  const h = new Map(x.hp.map(([m, b]) => [b, m])), cas = new Set(x.casados.map(([m]) => m.id)), tr = new Set(x.traspasos.filter((t) => x.tq[`${t.s.id}|${t.e.id}`] ?? t.seguro).flatMap((t) => [t.s.id, t.e.id])), de = new Map();
  const bs = x.nuevos.filter((b) => !tr.has(b.id)).map((b) => { const c = h.has(b) ? {...b, ...L.deHist(h.get(b), b, true)} : b; de.set(c, b); return c; }); return L.reune(bs, todos.filter((m) => !cas.has(m.id)), inv).map((r) => ({...r, b: de.get(r.b)}));
}
function importar() {
  const x = imp; if (!x) return; const reu = reuImp(x); const g = {}, nv = new Set(x.nuevos), tp = [];
  for (const [i, c] of x.ok.entries()) if (c.nueva != null) { const t = L.clave(c.nueva); if (!t || cuentas().some(([, y]) => L.clave(y.nom) === t) || x.ok.some((y, j) => j < i && y.nueva != null && y.cu !== c.cu && L.clave(y.nueva) === t)) return invalida(dl.querySelector(`[data-cnom="${i}"]`), t ? "Ya hay una cuenta con ese nombre" : "Ponle un nombre a la cuenta"); }
  const nc = (id) => x.ok.find((c) => c.nueva != null && c.cu === id)?.nueva.trim() || nomCu(id);
  for (const [m, b] of x.hp) { const p = L.deHist(m, b, nv.has(b)); if (nv.has(b)) Object.assign(b, p); else tp.push(parche(b.id, p)); if (m.h) tp.push(parche(m.id, {abs: b.id})); }
  const rh = L.reglasHist(x.hp, aj.reglas); for (const b of x.nuevos) { const r = b.duda && rh[L.claveCom(b.c)]; if (r) Object.assign(b, {cat: r.cat, duda: null}); }
  const ht = (m) => x.tq["h" + m.id] ?? !m.dud, hn = x.hn.filter(ht);
  for (const {id, hk, notaB, dud, f, ...r} of hn) (g["m-" + f.slice(0, 7)] ||= {})[id] = {o: "m", h: 1, f: null, fc: f, est: 0, ...r};
  for (const r of reu) { Object.assign(r.b, {cat: "Inversión", inv: r.d}); delete r.b.duda; }
  for (const t of x.traspasos) if (x.tq[`${t.s.id}|${t.e.id}`] ?? t.seguro) for (const [m, o, com] of [[t.s, t.e, t.e.tp ? "Recarga de la tarjeta prepago" : t.s.tp ? "Devuelto de la tarjeta prepago" : `Traspaso a ${nc(L.cuentaDe(t.e))}`], [t.e, t.s, t.e.tp ? "Recarga de la tarjeta prepago" : t.s.tp ? "Devuelto de la tarjeta prepago" : `Traspaso desde ${nc(L.cuentaDe(t.s))}`]]) { const p = {cat: "Traspaso propio", com, tr: o.id, duda: null}; if (nv.has(m)) Object.assign(m, p); else tp.push(parche(m.id, p)); }
  for (const m of x.nuevos) { const {id, ...r} = m; (g["m-" + m.f.slice(0, 7)] ||= {})[id] = r; }
  const ps = Object.entries(g).map(([d, movs]) => ({d, p: {movs}})); for (const [m, b] of x.casados) ps.push(parche(m.id, {abs: b.id})); for (const m of x.tirar) ps.push(parche(m.id, {del: 1})); for (const r of reu) for (const m of r.ms) ps.push(parche(m.id, {org: "plat"}));
  ps.push(...tp); const us = {}; // el saldo de cada cuenta sale de su fichero más reciente
  for (const c of x.ok) { const y = cuentas().find(([i]) => i === c.cu)?.[1], p = us[c.cu] ||= {}; if (c.nueva != null) p.nom = c.nueva.trim(); if (c.cta && !y?.cta) p.cta = c.cta; if (c.fin != null && c.hasta && !(y?.saldo?.f > c.hasta) && !(p.saldo?.f > c.hasta)) p.saldo = {f: c.hasta, imp: c.fin, t: Date.now()}; }
  if (Object.keys(rh).length) ps.push({d: "ajustes", p: {reglas: rh}});
  for (const c of x.ok) if (c.hist) ps.push({d: "ajustes", p: {hist: {cta: Object.fromEntries(Object.entries(c.mk).map(([k, v]) => [k, v.v])), cat: Object.fromEntries(Object.entries(c.mc).map(([k, v]) => [k, v.v]))}}});
  for (const c in us) if (Object.keys(us[c]).length) ps.push(cuP(c, us[c])); marca("cuf", x.ok.at(-1).cu);
  ps.push(...anclaSaldos(ps)); cierra(); S.k = [...x.nuevos.map((m) => m.fc), ...hn.map((m) => m.f)].map((f) => f.slice(0, 7)).sort().at(-1) || S.k; if (S.v !== "resumen") location.hash = "resumen"; guarda(ps, x.nuevos.length + hn.length ? `Guardados ${x.nuevos.length + hn.length} movimientos` : "Guardado"); if (L.sinCategoria(V).length) setTimeout(() => { if (!dl.open) ordenar(); }, 900);
}
// Ficheros que llegan con el menú Compartir de Android: sw.js los deja en esta caja y aquí se leen y se borran
async function compartido() {
  if (!window.caches) return; const c = await caches.open("compartido-gastos"), fs = [];
  for (const k of await c.keys()) { const r = await c.match(k); fs.push(new File([await r.blob()], decodeURIComponent(r.headers.get("x-nombre") || "fichero"))); }
  await caches.delete("compartido-gastos"); if (location.hash === "#compartido") history.replaceState(null, "", "#resumen"); if (fs.length) await sube(fs);
}
$("fich").onchange = (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) sube(f); };
["dragover", "drop"].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); if (t === "drop" && e.dataTransfer?.files.length) sube([...e.dataTransfer.files]); }));

// ---------- comercios nuevos: dices qué son una vez y la app lo recuerda ----------
let OR = null;
function ordenar() { const l = L.sinCategoria(V); if (!l.length) return; OR = {l, i: 0, n: 0}; pintaOrden(); }
function pintaOrden() {
  const x = OR.l[OR.i]; if (!x) { const n = OR.n; cierra(); return n ? toast(`${n} ${n === 1 ? "comercio ordenado" : "comercios ordenados"}`) : 0; } form = null;
  abre(`<form id="for" autocomplete="off" novalidate>${cabD("Comercios nuevos", "", "Cerrar")}<div class="cu"><div class="tr2" aria-hidden="true"><i style="width:${(OR.i / OR.l.length) * 100}%"></i></div><div style="text-align:center"><p class="mut peq">${OR.i + 1} de ${OR.l.length}</p><p class="gm" style="font-size:34px;line-height:1.1;white-space:normal;overflow-wrap:anywhere;margin:6px 0">${E(x.com)}</p><p class="mut num">${x.n === 1 ? "Una compra" : `${x.n} compras`} de ${ec(x.tot)}${x.n > 1 ? " en total" : ""} · ${x.n > 1 ? "la última, " : ""}${dia(x.uf)}</p>${L.clave(x.c) !== L.clave(x.com) ? `<p class="mut peq" style="overflow-wrap:anywhere">En el banco sale como ${E(x.c)}</p>` : ""}</div>
  <p class="et">¿Qué es?</p><div class="chips">${catsDe("g").filter((c) => c !== "Bizum enviado").map((c) => `<button type="button" data-a="orpon" data-id="${E(c)}">${E(nombreCat(c))}</button>`).join("")}</div><div class="gru">${fr("Nombre", `<input id="or-n" maxlength="40" value="${E(x.com)}" enterkeyhint="done">`)}</div>
  <div class="fila">${OR.i ? `<button type="button" class="b" data-a="oratras">Anterior</button>` : ""}<button type="button" class="b" data-a="orsalta">No lo sé</button></div></div></form>`);
}
function orPon(cat) {
  const x = OR.l[OR.i], com = $("or-n").value.trim() || x.com; if (!x.cat) OR.n++; x.cat = cat; x.com = com; OR.i++;
  guarda([{d: "ajustes", p: {reglas: {[x.k]: {cat, com}}}}, ...x.ids.map((i) => parche(i, {cat, com, duda: null}))]); pintaOrden();
}

// ---------- aviso con deshacer ----------
let tT, tF; const tE = $("toast");
function toast(t, f) { clearTimeout(tT); tF = f; tE.innerHTML = `<span>${E(t)}</span>${f ? '<button type="button" data-a="deshacer">Deshacer</button>' : '<span style="width:8px"></span>'}`; tE.hidden = false; ponToast(); tT = setTimeout(quitaToast, f ? 7000 : 3500); }
// Con una hoja abierta el aviso va dentro de ella: fuera se vería, pero no se podría pulsar
function ponToast() { const c = dl.open ? dl : document.body; try { tE.hidePopover(); } catch {} if (tE.parentNode !== c) c.append(tE); try { tE.showPopover(); } catch {} }
function quitaToast() { try { tE.hidePopover(); } catch {} tE.hidden = true; }

// ---------- copia, datos inventados y borrado ----------
// En el móvil se abre el menú de compartir, con «Guardar en Archivos». Devuelve si se ha guardado
async function baja(nombre, texto, tipo) {
  const f = new File([texto], nombre, {type: tipo});
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({files: [f]})) try { await navigator.share({files: [f]}); return true; } catch (e) { if (e?.name === "AbortError") return false; }
  const a = document.createElement("a"), u = URL.createObjectURL(f); a.href = u; a.download = nombre; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}
// Excel con gráficos y con fechas, euros y sumas de verdad, para poder seguir calculando en él. Las tablas salen de L.hojas y el archivo lo escribe excel.js
const trae = () => Promise.all([window.XLSX || carga("xlsx.js"), window.Excel || carga("excel.js")]);
function libro(a) { const h = a ? L.historico(V, a, "") : null; return window.Excel.hacer(L.hojas(V, VT, inv, a, hoy(), nombreCat, h && h.meses.length ? avisoH(h) : ""), a ? `Gastos ${a}` : "Gastos", window.XLSX.CFB); }
async function excel(b) {
  if (demo) return toast("Sal primero de los datos inventados"); const a = b.dataset.id; let d;
  try { if (!window.XLSX || !window.Excel) await trae(); d = libro(a); } catch { return toast("No he podido crear el Excel. Cierra la app y prueba otra vez"); }
  if (await baja(a ? `Gastos ${a}.xlsx` : "Gastos todos los años.xlsx", d, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")) toast("Excel listo");
}
// La contraseña no se guarda en ningún sitio: de ella sale la clave (PBKDF2) que cifra la copia (AES-GCM)
let cifrada = null; const ITER = 600000;
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, de64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function claveDe(p, sal, it, uso) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(p.normalize("NFC")), "PBKDF2", false, ["deriveKey"]); return crypto.subtle.deriveKey({name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: it}, k, {name: "AES-GCM", length: 256}, false, [uso]); }
async function cifra(t, p) { const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), d = await crypto.subtle.encrypt({name: "AES-GCM", iv}, await claveDe(p, sal, ITER, "encrypt"), new TextEncoder().encode(t)); return JSON.stringify({app: "gastos", v: 2, cif: {alg: "PBKDF2-SHA256/AES-256-GCM", it: ITER, sal: b64(sal), iv: b64(iv), d: b64(new Uint8Array(d))}}); }
async function descifra({it, sal, iv, d}, p) { if (!(it > 0 && it <= 5e6)) throw new Error("copia"); return new TextDecoder().decode(await crypto.subtle.decrypt({name: "AES-GCM", iv: de64(iv)}, await claveDe(p, de64(sal), it, "decrypt"), de64(d))); }
const campoC = (id, t, ac) => fr(t, `<input type="password" id="${id}" autocomplete="${ac}" maxlength="200">`);
function hojaCopia() {
  if (demo) return toast("Sal primero de los datos inventados"); form = null;
  abre(`<form id="fco" novalidate>${cabD("Copia de seguridad", "")}<div class="cu"><p>Con contraseña, nadie podrá leer la copia aunque encuentre el archivo.</p><div class="gru">${campoC("co-1", "Contraseña", "new-password")}${campoC("co-2", "Repítela", "new-password")}</div><p class="nota mut peq">Guárdala bien: si la olvidas, esa copia no se puede recuperar.</p><button class="b p">Guardar con contraseña</button><button type="button" class="b t" data-a="copiasin">Guardar sin contraseña</button></div></form>`);
}
function copiaClave() { const a = $("co-1"), b = $("co-2"); if (a.value.length < 8) return invalida(a, "Usa al menos 8 caracteres"); if (a.value !== b.value) return invalida(b, "No coinciden"); copia(a.value); }
async function abreCopia() {
  const i = $("cr-1"), c = cifrada; if (!c) return; if (!i.value) return invalida(i, "Escribe la contraseña de la copia"); let t;
  try { t = await descifra(c, i.value); } catch { return $("cr-1") && invalida($("cr-1"), "No se puede abrir: la contraseña no es esa o el archivo está dañado"); }
  if (cifrada !== c) return; cierra(); let j; try { j = JSON.parse(t); } catch {} ponCopia(j);
}
async function copia(clave) { const h = hoy(); let t = JSON.stringify({app: "gastos", v: 1, fecha: h, docs: docs()}); if (demo) return toast("Sal primero de los datos inventados"); cierra(); if (clave) try { t = await cifra(t, clave); } catch { return toast("No he podido poner la contraseña. No se ha guardado ninguna copia"); } if (await baja(`Dinerico copia ${h}.json`, t, "application/json")) { marca("copia", h); marca("tocado", null); marca("copialuego", null); toast("Copia hecha"); pintar(); } }
function csv() { const q = (s) => `"${String(s ?? "").replace(/"/g, '""').replace(/^[=+@-]/, "'$&")}"`, n = (x) => String(x).replace(".", ","); return "\ufeff" + ["Fecha de compra;Fecha de cargo;Dónde;Categoría;Importe;Coste real;Nota;Concepto del banco", ...V.map((m) => [m.fc, m.f || "", q(m.com), q(nombreCat(m.cat)), n(m.imp), n(m.neto), q(m.nota), q(m.c)].join(";"))].join("\r\n"); }
$("copia").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch {}
  if (j?.app !== "gastos" || !esObj(j.cif)) return ponCopia(j);
  form = null; abre(`<form id="fcr" novalidate>${cabD("Abrir la copia", "")}<div class="cu"><p>Esta copia tiene contraseña.</p><div class="gru">${campoC("cr-1", "Contraseña", "current-password")}</div><button class="b p">Abrir</button></div></form>`); cifrada = j.cif;
};
// Una copia puede haberla tocado cualquiera: fuera las claves raras y los datos internos (fechas, números, identificadores) que no tengan su forma. Los textos tuyos se quedan como están
const MALA = /[<>"'`&]|^(__proto__|constructor|prototype)$/, NUM = ["imp", "uds", "pu", "cms", "tae", "nomina", "meta", "invertir", "obj", "cada", "retraso", "per", "saldo"], INTERNO = ["id", "f", "fc", "fv", "k", "un", "tr", "inv", "cu", "pl", "org", "hx", "nb", "abs", "ap", "src", "pago", "desde", "px", "uf", "modo"];
function limpia(x, en) {
  if (Array.isArray(x)) return x.map((y) => limpia(y, en)); if (!esObj(x)) return x; const o = {};
  for (const k of Object.keys(x)) {
    const v = x[k]; if (MALA.test(k)) continue;
    if (v != null && !esObj(v) && !Array.isArray(v)) { if (NUM.includes(k) && typeof v !== "boolean" && !Number.isFinite(+v)) continue; if ((INTERNO.includes(k) || ["pres", "pre", "val"].includes(en)) && MALA.test(String(v))) continue; if (en === "pres" && !Number.isFinite(+v)) continue; }
    o[k] = limpia(v, k);
  }
  if (en === "movs") for (const k in o) { const m = o[k], f = m && (m.fc ?? m.f); if (esObj(m) && !m.del && (!/^\d{4}-\d\d-\d\d$/.test(String(f)) || !Number.isFinite(m.imp))) delete o[k]; }
  return o;
}
function ponCopia(j) {
  if (!["gastos", "calderilla"].includes(j?.app) || !esObj(j.docs)) return toast("Ese archivo no es una copia de la app"); j = {app: j.app, docs: limpia(j.docs)};
  const ps = Object.entries(j.docs).filter(([d, p]) => /^(ajustes|inversiones|m-\d{4}-\d\d)$/.test(d) && esObj(p)).map(([d, p]) => ({d, p})), n = ps.reduce((a, x) => a + (x.d.startsWith("m-") ? Object.values(x.p.movs || {}).filter((m) => m && !m.del).length : 0), 0); if (!ps.length) return toast("La copia está vacía");
  if (!j.docs.ajustes?.desde && !aj.desde) ps.push({d: "ajustes", p: {desde: j.app === "calderilla" ? "2027-01" : hoy().slice(0, 7)}});
  const rn = L.reglasDe(ps.filter((x) => x.d.startsWith("m-")).flatMap((x) => Object.entries(x.p.movs || {}).filter(([, m]) => m && m.fc && m.c).map(([id, m]) => ({...m, id}))), j.docs.ajustes?.reglas); if (Object.keys(rn).length) ps.push({d: "ajustes", p: {reglas: rn}}); // lo que ya tenías ordenado se queda aprendido
  demo = null; guarda(ps, `Copia traída: ${n} movimientos`); S.k = hoy().slice(0, 7); location.hash = "resumen"; autoPrecios(); // la primera versión contaba desde enero de 2027
};
function inventa() {
  const h = hoy(), l = [], a = (k, d, i, c, cod) => { const f = `${k}-${String(Math.min(d, L.diasMes(k))).padStart(2, "0")}`; if (f <= h) l.push({f, fv: cod === "12" ? L.masDias(f, -2) : f, imp: i, c, cod, src: "n43", cta: "0000"}); };
  [-3, -2, -1, 0].map((n) => L.mesMas(h, n)).forEach((k, i) => {
    a(k, 1, 1620, "NOMINA EMPRESA INVENTADA", "15"); a(k, 5, -100, "TRANSFERENCIA MYINVESTOR", "04"); a(k, 2, -520, "RECIBO ALQUILER HABITACION", "03"); a(k, 4, -[31, 31, 31, 34][i], "RECIBO DIGI SPAIN", "03"); a(k, 6, -(i > 1 ? 15.99 : 13.99), "COMPRA TARJETA · NETFLIX.COM", "12"); a(k, 8, -11.99, "COMPRA TARJETA · SPOTIFY", "12"); a(k, 10, -34.9, "RECIBO GIMNASIO BARRIO", "03"); if (i % 2) a(k, 12, -[0, 46, 0, 58][i], "RECIBO IBERDROLA CLIENTES", "03"); if (i === 1) a(k, 15, -49.9, "COMPRA TARJETA · AMAZON PRIME", "12");
    [[3, 42.3], [9, 38.1], [16, 51.7], [23, 36.4], [29, 44]].forEach(([d, v]) => a(k, d, -(v + i * 2), "COMPRA TARJETA · MERCADONA", "12")); [4, 7, 11, 14, 18, 21, 25].forEach((d) => a(k, d, -(3.2 + (d % 3) * 0.6), "COMPRA TARJETA · CAFETERIA LA ESQUINA", "12")); [[10, 18.5], [24, 22.9]].forEach(([d, v]) => a(k, d, -v, "COMPRA TARJETA · GLOVO", "12"));
    a(k, 14, -[96, 124, 88, 120][i], "COMPRA TARJETA · RESTAURANTE LA TERRAZA", "12"); const p = [96, 124, 88, 120][i] / 4; ["PERSONA UNO CENA", "PERSONA DOS", "PERSONA TRES"].forEach((n, j) => a(k, 13 + j, p, "BIZUM RECIBIDO · " + n, "04")); a(k, 20, 25, "BIZUM RECIBIDO · PERSONA CUATRO", "04"); a(k, 13, -(24 + i * 7), "COMPRA TARJETA · REPSOL", "12"); a(k, 27, -[24, 61, 33, 45][i], "COMPRA TARJETA · DECATHLON", "12"); a(k, 19, -40, "REINTEGRO CAJERO", "11"); a(k, 22, -(9.5 + i * 4), "COMPRA TARJETA · KIOSKO NOVEDADES", "12");
  });
  const r = L.preparar([l], [], {reglas: {}, retraso: 2}), o = {ajustes: {cuentas: {[PR]: {nom: "BBVA", saldo: {f: h, imp: 1840.5}}, cdemo: {nom: "Ahorro", saldo: {f: h, imp: 3200}}}, tema: aj.tema || null, objs: {o1: {nom: "Viaje inventado", obj: 1200, cada: 100, ap: {a: {f: L.masDias(h, -40), imp: 400}}}}, invertir: 300, rep: {"s-trade-republic": {imp: 200}, d2: {imp: 100}}, meta: 150, pres: {"Supermercado": 200, "Restaurantes": 90, "Compras": 60, "Transporte": 40, "Suscripciones": 30}}};
  const d = (n) => L.masDias(h, -n); // inversiones inventadas: productos y precios que no existen
  o.inversiones = {p: {d1: {nom: "Empresa Ejemplo", tipo: "Acciones", donde: "Plataforma A", modo: "uds", pre: {[d(120)]: 51.3, [d(90)]: 48.9, [d(60)]: 52.4, [d(30)]: 53.1, [d(8)]: 54.2}}, d2: {nom: "Fondo mundial inventado", tipo: "Fondo", donde: "Plataforma B", modo: "uds", pre: {[d(200)]: 101.2, [d(140)]: 104.8, [d(80)]: 103.1, [d(35)]: 108.6, [d(8)]: 110.35}}, d3: {nom: "Moneda inventada", tipo: "Cripto", donde: "Plataforma A", modo: "uds", pre: {[d(100)]: 61200, [d(60)]: 57400, [d(25)]: 55900, [d(8)]: 54100}}, d4: {nom: "Cuenta remunerada", tipo: "Cuenta remunerada o depósito", donde: "Plataforma A", modo: "val", val: {[d(100)]: {v: 1006, n: 0}, [d(8)]: {v: 1013.4, n: 0}}}}, t: {"s-trade-republic": {tae: 2, f: d(20)}}};
  const op = (id, f, imp, inv, x) => { (o["m-" + f.slice(0, 7)] ||= {movs: {}}).movs[id] = {o: "m", f: null, fc: f, imp, inv, cat: "Inversión", com: o.inversiones.p[inv].nom, pago: "tarjeta", org: "previa", ...x}; };
  op("q1", d(150), -200, "d1", {uds: 4, pu: 50}); op("q2", d(70), -105, "d1", {uds: 2, pu: 52, cms: 1}); op("q3", d(220), -1000, "d2", {uds: 10, pu: 100}); op("q4", d(110), -244, "d3", {uds: 0.004, pu: 61000}); op("q5", d(200), -1000, "d4", {}); for (const [i, n, x] of [["q6", 120, 1200], ["q7", 60, 300], ["q8", 20, 2.3]]) (o["m-" + d(n).slice(0, 7)] ||= {movs: {}}).movs[i] = {o: "m", f: null, fc: d(n), imp: -x, com: "Trade Republic", cat: "Inversión", inv: "s-trade-republic", org: "previa", pago: "tarjeta", ...(i === "q8" ? {aju: 1, int: 1} : {})};
  r.nuevos.forEach((m) => { if (m.cat === "Inversión") { const pu = 104; Object.assign(m, {inv: "d2", com: "Fondo mundial inventado", uds: L.r8(100 / pu), pu}); } });
  for (const {id, ...m} of r.nuevos) ((o["m-" + m.f.slice(0, 7)] ||= {movs: {}}).movs)[id] = m; return o;
}
async function borra() {
  if (demo) return toast("Sal primero de los datos inventados"); if (Date.now() - armado > 5000) { armado = Date.now(); pintar(); setTimeout(() => S.v === "ajustes" && pintar(true), 5100); return; }
  armado = 0; cola = []; persiste(); try { if (col) await col.vacia(); remoto = {}; for (const k of ["copia", "copialuego", "tocado", "precios", "preciomal", "td", "cu", "cuf"]) marca(k, null); toast("Todo borrado"); } catch { toast("No se ha podido borrar todo. Cierra la app y prueba otra vez"); } calcula(); location.hash = "resumen"; pintar();
}

// ---------- botones ----------
const ids = (s) => s.split(",").filter(Boolean);
const noEs = (i, ms) => parche(i, {nb: [...new Set([...ids(porId.get(i)?.nb || ""), ...ids(ms)])].join(",")}); // ese Bizum no es de esos gastos
const HAZ = {
  mas: menu, nuevo: (b) => { const t = b?.dataset.id; if ($("mas").matches(":popover-open")) $("mas").hidePopover(); if (t === "inv") nuevaInv(b.dataset.n, b.dataset.b); else if (t === "tras") hojaTras({}); else if (t === "cobro") nuevo({tipo: "cobro", cat: "Cobros por Bizum"}); else nuevo(); },
  estras: (b) => hojaTras({id: b.dataset.id}), quitatras: (b) => { const l = piezas(porId.get(b.dataset.id)); cierra(); guarda(l.map((i) => parche(i, {del: 1})), "Transferencia quitada"); },
  notras: (b) => { const m = porId.get(b.dataset.id); cierra(); guarda([parche(m.id, {cat: m.imp < 0 ? "Otros" : "Otros ingresos", inv: null, tr: null, com: L.comercio(m.c), ap: null}), ...(m.ap && casa[m.ap] ? [parche(m.ap, {del: 1})] : [])], m.imp < 0 ? "Ahora cuenta como gasto" : "Ahora cuenta como cobro"); editar(m.id); },
  obj: (b) => hojaObj(b.dataset.id), objap: (b) => hojaObjAp(b.dataset.id), quitaobj: (b) => { const n = aj.objs[b.dataset.id].nom; cierra(); guarda([{d: "ajustes", p: {objs: {[b.dataset.id]: null}}}], `Quitado: ${n}`); }, quitaap: (b) => { const id = b.dataset.id; guarda([{d: "ajustes", p: {objs: {[id]: {ap: {[b.dataset.n]: null}}}}}], "Quitado"); hojaObj(id); }, objmeta: (b) => { const p = L.plan(V, hoy().slice(0, 7), aj, hoy(), inv); guarda([{d: "ajustes", p: {meta: L.r2(+b.dataset.n + (L.repartoInv(aj, inv).hay ? 0 : p.invertir))}}], "Guardado"); }, entero: () => { form.per = 1; pintaForm(); }, precios, rango: (b) => { S.r = b.dataset.id; pintar(); }, todascats: () => { S.tc = !S.tc; pintar(); }, tema: (b) => { ponModo(b.dataset.id); guarda([{d: "ajustes", p: {tema: b.dataset.id || null}}]); }, buscacod: () => buscaCod(), usacod: (b) => usaCod(+b.dataset.n), editaprod: (b) => formProd(b.dataset.id), prod: (b) => verProd(b.dataset.id),
  ponhuella: () => ponHuella(), quitahuella: () => quitaHuella(), abrecj: () => abreCerrojo(), cjsalida: () => { quitar = 0; pintaCerrojo("salida"); }, cjvuelve: () => pintaCerrojo(), cjborra: () => borraCerrojo(),
  invplan: (b) => invPlan(b.dataset.id), repmas: () => repForm(),
  elmas: () => { EL.n += 100; $("el-l").innerHTML = listaEl(); },
  rangoe: (b) => { S.re = b.dataset.id; pintar(); },
  edinv: () => { S.ed = !S.ed; pintar(); }, poneint: (b) => { const i = $("sp-s") || $("v-v"); if (!i) return; i.value = b.dataset.n; const r = dl.querySelector('[name=sp-d][value="int"]'); if (r) r.checked = true; i.focus(); toast("Comprueba la cifra y guarda"); },
  quitasaldo: (b) => { const id = b.dataset.id, n = cart().saldos.find((x) => x.id === id)?.nom || "", ps = VT.filter((m) => m.cat === "Inversión" && L.destino(m) === id).map((m) => parche(m.id, m.o === "b" ? {cat: "Traspaso propio", inv: null} : {del: 1})); cierra(); guarda([...ps, ...(taes[id] ? [{d: "inversiones", p: {t: {[id]: null}}}] : []), ...(aj.rep?.[id] ? [{d: "ajustes", p: {rep: {[id]: null}}}] : [])], `Quitada: cuenta de ${n}`); },
  quitaprod: (b) => { const n = inv[b.dataset.id].nom; cierra(); guarda([ip(b.dataset.id, {del: 1}), ...VT.filter((m) => m.inv === b.dataset.id && (m.org || (m.o === "m" && !m.h))).map((m) => parche(m.id, {del: 1}))], `Quitada: ${n}`); }, quitaval: (b) => { guarda([ip(b.dataset.id, {val: {[b.dataset.n]: null}})], "Valor quitado"); verProd(b.dataset.id); }, noinv: () => { const m = porId.get(form.id); form.tipo = m.imp < 0 ? "gasto" : "cobro"; form.cat = ""; form.inv = ""; form.uds = form.pu = form.cms = form.org = ""; form.com = m.c ? L.comercio(m.c) : ""; pintaForm(); },
  anio: (b) => { S.a = String(+S.a + +b.dataset.n); pintar(); }, hcat: (b) => { S.hc = b.dataset.id; pintar(); }, hdes: (b) => { S.d = b.dataset.id; pintar(); }, irres: (b) => { Object.assign(S, {k: b.dataset.n, cat: "", tipo: "gastos", q: "", cu: "", todo: false, n: 80}); location.hash = "movimientos"; }, irmes: (b) => { Object.assign(S, {k: b.dataset.n, cat: S.hc, tipo: "gastos", q: "", cu: "", todo: false, n: 80}); location.hash = "movimientos"; },
  tcat: (b) => { const id = b.dataset.id; S.cat = S.cat === id ? "" : id; S.n = 80; pintar(); }, tarta: (b) => { S.todo = !!b.dataset.id; S.n = 80; pintar(); },
  subir: () => $("fich").click(), cerrar: cierra, editar: (b) => editar(b.dataset.id), elegir: (b) => elegir(b.dataset.id), importar, deshacer: () => { const f = tF; quitaToast(); f?.(); }, todascat: () => { form.todas = true; pintaForm(); },
  cats: () => entraEd(), cated: () => entraEd(form.cat), catfin: () => { CE = null; form.todas = true; pintaForm(); }, catmas: (b) => { entraEd(form.cat); catAct("nueva", "", b.dataset.id); }, catn: (b) => catAct("nom", b.dataset.id, b.closest(".ed").dataset.t), catm: (b) => catAct("nueva", "", b.closest(".ed").dataset.t), catq: (b) => catQuita(b.dataset.id, b.closest(".ed").dataset.t), catno: () => { CE.act = null; pintaCE(); }, catok: () => catOk(), catsi: () => catBorra(CE.act.id, $("ce-a").value),
  mes: (b) => { S.k = L.mesMas(S.k, +b.dataset.n); S.n = 80; S.todo = false; pintar(); }, ir: (b) => { S.k = b.dataset.n; pintar(); }, mas80: () => { S.n += 200; pintar(); }, tipo: (b) => { if (S.tipo !== b.dataset.id) S.cat = ""; S.tipo = b.dataset.id; pintar(); },
  hdtodos: () => { if (!imp) return; const l = imp.hn.filter((m) => m.dud), v = !l.every(traeH); for (const m of l) imp.tq["h" + m.id] = v; pintaImp(imp); },
  vertras: () => { S.tras = !S.tras; $("lista").innerHTML = lista(); }, quitafich: (b) => { if (!imp) return; imp.ok.splice(+b.dataset.n, 1); pintaImp(imp); },
  saldoplat: (b) => hojaSaldo(b.dataset.id), quitaaju: (b) => { cierra(); guarda([parche(b.dataset.id, {del: 1})], "Corrección quitada"); },
  fijo: (b) => hojaFijo(b.dataset.id), fijosi: (b) => guarda([{d: "ajustes", p: {fijos: {[b.dataset.id]: {per: +b.dataset.n, no: null}}}}], "Añadido a tus pagos fijos"),
  fijono: (b) => { const k = b.dataset.id; cierra(); guarda([{d: "ajustes", p: {fijos: {[k]: pagosDe(k).length ? {no: 1, per: null, man: null} : null}}}], "Quitado de pagos fijos"); },
  cuenta: (b) => hojaCuenta(b.dataset.id), quitacuenta: (b) => quitaCuenta(b.dataset.id), vercuenta: (b) => { cierra(); S.cu = b.dataset.id; S.cat = ""; S.tipo = "todos"; S.q = ""; S.v === "movimientos" ? pintar() : location.hash = "movimientos"; },
  copiasin: () => copia(),
  vercat: (b) => { S.cat = b.dataset.id; S.tipo = "todos"; S.q = ""; S.v === "movimientos" ? pintar() : location.hash = "movimientos"; }, buscar: (b) => { S.q = b.dataset.id; S.cat = ""; S.tipo = "todos"; location.hash = "movimientos"; },
  unirtodo: () => { const g = bzPropuestas().grupos, n = g.reduce((a, x) => a + bzSel(x).length, 0), ps = g.flatMap((x) => x.bs.map((b) => noBz.has(b.id) ? noEs(b.id, bzIds(x.ms)) : parche(b.id, {un: bzIds(x.ms), ok: null}))); noBz.clear(); if (!n) return toast("No hay ninguno marcado"); guarda(ps, `${n} ${n === 1 ? "Bizum unido" : "Bizums unidos"}`); },
  bznada: (b) => { for (const i of ids(b.dataset.b)) noBz.delete(i); guarda(ids(b.dataset.b).map((i) => noEs(i, b.dataset.id)), "No se volverán a proponer para ese gasto"); },
  unir: (b) => { const m = porId.get(ids(b.dataset.id)[0]), bs = ids(b.dataset.b); cierra(); for (const i of [...bs, ...ids(b.dataset.n || "")]) { noBz.delete(i); siBz.delete(i); } guarda([...bs.map((i) => parche(i, {un: b.dataset.id, ok: null, cat: "Cobros por Bizum"})), ...ids(b.dataset.n || "").map((i) => noEs(i, b.dataset.id))], `${bs.length === 1 ? "Unido" : bs.length + " Bizums unidos"} a ${m.com}`); },
  separar: (b) => { cierra(); guarda([parche(b.dataset.id, {un: null, ok: 1})], "Separado: vuelve a contar como cobro"); }, cobro: (b) => guarda(ids(b.dataset.b).map((i) => parche(i, {ok: 1})), "Se queda como cobro"),
  quitar: () => { const m = porId.get(form.id), ps = [parche(m.id, {del: 1}), ...m.unidos.map((i) => parche(i, {un: null}))]; if (m.ap && casa[m.ap]) ps.push(parche(m.ap, {del: 1})); cierra(); guarda(ps, `Quitado: ${m.com}`); },
  desapunte: (b) => { const m = porId.get(b.dataset.id); cierra(); guarda([parche(m.ap, {abs: null}), parche(m.id, {ap: null, fc: m.f, com: L.comercio(m.c), per: null, nota: null})], "Separados: ahora son dos gastos"); },
  rec: (b) => guarda([{d: "ajustes", p: {rec: {[b.dataset.id]: (aj.rec || {})[b.dataset.id] ? null : 1}}}]), ordenar, orpon: (b) => orPon(b.dataset.id), orsalta: () => { OR.i++; pintaOrden(); }, oratras: () => { OR.i--; pintaOrden(); }, copialuego: () => { marca("copialuego", L.masDias(hoy(), 2)); pintar(); }, aqui: () => { marca("aqui", 1); puertaPuesta = false; pintar(); },
  proponer: () => { const ks = mesesPrev(); guarda([{d: "ajustes", p: {pres: L.proponer(V, ks)}}], "Presupuestos rellenados"); },
  excel, copia: hojaCopia, csv: () => baja(`Gastos ${hoy()}.csv`, csv(), "text/csv"), restaurar: () => $("copia").click(), borrar: borra,
  demo: () => { demo = inventa(); S.k = hoy().slice(0, 7); calcula(); location.hash = "resumen"; S.v = "resumen"; pintar(); scrollTo(0, 0); }, salirdemo: () => { demo = null; calcula(); pintar(); },
  instalar: async () => { const a = avisoInst; avisoInst = null; await a?.prompt(); pintar(); }, actualiza: () => { quiereSW = true; $("nueva").hidden = true; espSW?.postMessage("ya"); }
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && HAZ[b.dataset.a]) HAZ[b.dataset.a](b); });
$("main").addEventListener("toggle", (e) => { if (e.target.isConnected && e.target.matches?.("[data-resto]")) S.resto = e.target.open; }, true); // «El resto» sigue abierto al volver a pintar
$("main").addEventListener("input", (e) => { if (e.target.id === "q") { S.q = e.target.value; S.n = 80; $("lista").innerHTML = lista(); if ($("tarta")) $("tarta").hidden = !!S.q.trim(); else if (!S.q) { pintar(); $("q").focus(); } } });
$("main").addEventListener("change", (e) => {
  const t = e.target, c = t.dataset.c; if (!c) return;
  if (c === "bz" || c === "bs") { const s = c === "bz" ? noBz : siBz; (c === "bz" ? !t.checked : t.checked) ? s.add(t.dataset.id) : s.delete(t.dataset.id); pintar(); return $("main").querySelector(`[data-c=${c}][data-id="${t.dataset.id}"]`)?.focus({preventScroll: true}); }
  if (c === "td") { const k = t.value.trim(); marca("td", k || null); marca("precios", null); marca("preciomal", null); if (!k) return pintar(); $("td-e").textContent = "Comprobando la clave…"; return td("exchange_rate", {symbol: "EUR/USD"}).then(() => { toast("Clave correcta"); if ($("td-e")) $("td-e").textContent = "Clave correcta. Los precios se actualizarán solos."; autoPrecios(true); }, (x) => { if ($("td-e")) $("td-e").innerHTML = `<span class="mal">${E(x?.t === "clave" ? "El servicio no acepta esa clave. Cópiala entera, sin espacios." : MAL[x?.t] || MAL.red)}</span>`; }); }
  if (c === "desde") return /^\d{4}-\d\d$/.test(t.value) && guarda([{d: "ajustes", p: {desde: t.value}}], "Guardado"); if (c === "retraso") return guarda([{d: "ajustes", p: {retraso: +t.value}}], "Guardado"); if (c === "per") return t.value && guarda([{d: "ajustes", p: {fijos: {[t.dataset.id]: t.value === "no" ? {no: 1, per: null} : {per: +t.value, no: null}}}}], "Guardado");
  if (c === "inv") { const m = porId.get(t.dataset.id), x = t.value; if (!x) return; const p = x === "no" ? {cat: "Otros", inv: null} : {inv: x, ...(inv[x] ? {com: inv[x].nom} : {})}, k = m.c && L.claveCom(m.c), ps = [parche(m.id, p), ...(x.startsWith("s-") ? pagadas([{...m, inv: x}]) : [])]; if (k && !L.esBizum(m)) { ps.push({d: "ajustes", p: {reglas: {[k]: x === "no" ? {cat: "Otros", inv: null} : {cat: "Inversión", com: inv[x]?.nom || m.com, inv: x}}}}); for (const y of todos) if (y.id !== m.id && y.o === "b" && y.cat === "Inversión" && !y.inv && L.claveCom(y.c) === k) ps.push(parche(y.id, p)); } return guarda(ps, x === "no" ? "Vuelve a contar como gasto" : inv[x] ? `Asignado a ${inv[x].nom}` : "Asignado al saldo"); }
  const n = t.value.trim() ? L.numero(t.value) : null; if (n !== null && (!isFinite(n) || n < 0)) { toast("Escribe solo la cantidad, por ejemplo 250"); return; }
  if (c === "invertir" || c === "rep") {
    const rp = L.repartoInv(aj, inv), x = n ? L.r2(n) : null, id = t.dataset.id, o = rp.l.find((y) => y.id === id); let p, tx = "";
    if (c === "invertir") { if (x && x < rp.suma) { toast(`Ya has repartido ${ec(rp.suma)}. Baja antes alguna inversión.`); return pintar(); } p = x ? ponInv(x) : {invertir: null, rep: Object.fromEntries(rp.l.map((y) => [y.id, null]))}; tx = x ? msgInv(p) : "Sin inversión en el plan"; }
    else { const s = L.r2(rp.suma - (o?.imp || 0) + (x || 0)); p = {rep: {[id]: x ? {imp: x} : null}, invertir: x && rp.pide === rp.suma ? s : Math.max(rp.pide, s)}; tx = x ? "Guardado" : `Quitada del plan: ${o?.nom || ""}`; } // si todo estaba repartido, el total acompaña al reparto
    return setTimeout(() => { const sig = document.activeElement?.id; guarda([{d: "ajustes", p}], tx); if (sig) $(sig)?.focus(); }, 0);
  }
  const v = n === null ? null : L.r2(n), id = t.dataset.id; setTimeout(() => { const sig = document.activeElement?.id; guarda([{d: "ajustes", p: c === "pres" ? {pres: {[id]: v}} : {[c]: v}}], "Guardado"); if (sig) $(sig)?.focus(); }, 0); // después del cambio de foco, para no perder el campo siguiente
});
document.addEventListener("keydown", (e) => { if (e.key === "n" && !cerrado && !e.metaKey && !e.ctrlKey && !dl.open && !e.target.closest?.("input,select,textarea")) { e.preventDefault(); nuevo(); } });
function ruta() { const h = location.hash.slice(1); if (h === "apuntar") { abierta().then(() => { if (!dl.open) nuevo(); }); return; } const v = SEC.some(([x]) => x === h) || h === "mas" ? h : "resumen"; if (v !== S.v) { S.v = v; S.ed = false; if (v !== "movimientos") { S.cat = S.cu = ""; S.tras = S.todo = S.resto = false; S.q = ""; S.tipo = "todos"; } scrollTo(0, 0); } pintar(); }
addEventListener("hashchange", ruta);

// ---------- bloqueo con huella ----------
// La comprueba el propio móvil (WebAuthn): la app solo recibe un sí o un no. Es un cierre de la pantalla, no cifra los datos guardados
const cj = $("cerrojo"); let cerrado = false, oculta = 0, pidiendo = false, esperan = [], quitar = 0;
const alea = (n) => crypto.getRandomValues(new Uint8Array(n)), abierta = () => cerrado ? new Promise((ok) => esperan.push(ok)) : Promise.resolve();
const tapa = (x) => document.documentElement.classList.toggle("tapada", x);
async function hayHuella() { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } }
// true si el móvil confirma que eres tú (huella, cara o el PIN del móvil)
let pet = null; // petición en marcha: una nueva cancela la anterior, por si se quedó colgada
async function pideHuella() {
  pet?.abort(); const yo = pet = new AbortController(); pidiendo = true; try {
    const c = await navigator.credentials.get({signal: yo.signal, publicKey: {challenge: alea(32), allowCredentials: [{type: "public-key", id: de64(marca("huella")), transports: ["internal"]}], userVerification: "required", timeout: 60000}});
    return !!c && !!(new Uint8Array(c.response.authenticatorData)[32] & 4);
  } catch { return false; } finally { if (pet === yo) { pet = null; pidiendo = false; } }
}
function pintaCerrojo(x) {
  cj.innerHTML = x === "salida" ? `<h2>Quitar el bloqueo</h2><p class="mut">Si el móvil ya no te reconoce, la única salida es borrar los datos de la app en este móvil. Después puedes traer tu copia de seguridad.</p><button class="b r" data-a="cjborra">${quitar ? "Pulsa otra vez: se borra todo" : "Borrar los datos y quitar el bloqueo"}</button><button class="b t" data-a="cjvuelve">Volver</button>` : `<span class="cjm">Dinerico</span><p class="mut" role="status">${x === "mal" ? "No se ha podido comprobar. Prueba otra vez." : "Está bloqueada"}</p><button class="b p" data-a="abrecj">Desbloquear</button><button class="b t" data-a="cjsalida">No puedo desbloquear</button>`;
}
function bloquea() { cerrado = true; quitar = 0; tapa(true); pintaCerrojo(); if (cj.open) cj.close(); cj.showModal(); }
function desbloquea() { cerrado = false; oculta = 0; cj.close(); tapa(false); const l = esperan; esperan = []; for (const f of l) f(); }
async function abreCerrojo(solo) { if (!cerrado || (solo && pidiendo)) return; const si = await pideHuella(); if (!cerrado) return; if (si) desbloquea(); else if (!solo && !pidiendo) pintaCerrojo("mal"); }
cj.addEventListener("cancel", (e) => e.preventDefault()); new MutationObserver(() => { if (cerrado && !cj.open) cj.showModal(); }).observe(cj, {attributes: true, attributeFilter: ["open"]});
document.addEventListener("visibilitychange", () => {
  if (!marca("huella") || pidiendo) return; if (document.hidden) { if (!cerrado) { oculta = Date.now(); tapa(true); } return; }
  if (cerrado) return abreCerrojo(true); if (!oculta || Date.now() - oculta > 60000 || Date.now() < oculta) { bloquea(); abreCerrojo(true); } else tapa(false);
});
async function ponHuella() {
  if (demo) return toast("Sal primero de los datos inventados"); if (!await hayHuella()) return toast("Este móvil no tiene la huella ni un bloqueo de pantalla activados"); pidiendo = true;
  try { const c = await navigator.credentials.create({publicKey: {rp: {name: "Dinerico"}, user: {id: alea(16), name: "Dinerico", displayName: "Dinerico"}, challenge: alea(32), pubKeyCredParams: [{type: "public-key", alg: -7}, {type: "public-key", alg: -257}], authenticatorSelection: {authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged"}, attestation: "none", timeout: 60000}}); marca("huella", b64(new Uint8Array(c.rawId))); if (!marca("huella")) throw 0; toast("Bloqueo activado"); }
  catch { toast("No se ha activado"); } finally { pidiendo = false; } pintar();
}
async function quitaHuella() { if (!await pideHuella()) return toast("No se ha podido comprobar que eres tú"); marca("huella", null); toast("Bloqueo quitado"); pintar(); }
async function borraCerrojo() {
  if (!quitar || Date.now() - quitar > 5000) { quitar = Date.now(); return pintaCerrojo("salida"); } armado = Date.now(); demo = null; await borra(); if (todos.length) return pintaCerrojo("salida"); marca("huella", null); location.replace("./"); location.reload();
}

// ---------- arranque ----------
if (marca("huella")) { bloquea(); if (!document.hidden) abreCerrojo(true); } else tapa(false);
let quiereSW = false, espSW = null; // versión nueva ya descargada, esperando a que la aceptes
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); avisoInst = e; if (puertaPuesta) pintar(); });
addEventListener("appinstalled", () => { avisoInst = null; if (puertaPuesta) pintar(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { pintar(true); autoPrecios(); regSW?.update().catch(() => {}); } });
let regSW = null;
if ("serviceWorker" in navigator) {
  const habia = !!navigator.serviceWorker.controller, avisaSW = (w) => { espSW = w; $("nueva").hidden = false; };
  navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then((r) => { regSW = r; if (r.waiting && habia) avisaSW(r.waiting); r.addEventListener("updatefound", () => { const w = r.installing; w?.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) avisaSW(w); }); }); }).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (quiereSW) { quiereSW = false; location.reload(); } });
}
(async () => {
  if (!HTMLElement.prototype.showPopover || !CSS.supports("selector(:has(a))")) { $("main").innerHTML = `<h1>Dinerico</h1><p>Esta app necesita iOS 17 o posterior, o un Chrome reciente. Actualiza el móvil y vuelve a abrirla.</p>`; return; }
  calcula(); const h = location.hash.slice(1);
  try { await Almacen.abre(); remoto = await Almacen.todo(); col = Almacen; if (!puertaPuesta) navigator.storage?.persist?.().catch(() => {}); } catch { fallo = "sin"; }
  listo = true; calcula(); juntaGasolina(); if (h && !puertaPuesta) ruta(); else pintar(); vacia(); autoPrecios(); if (!puertaPuesta) compartido().catch(() => toast("No he podido abrir el fichero compartido. Usa «Subir fichero»"));
})();
}
