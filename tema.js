// Modo claro u oscuro. Se aplica antes de pintar
try { if (localStorage.getItem("gastos-huella")) document.documentElement.classList.add("tapada"); } catch {} // con bloqueo, no se pinta nada hasta comprobar la huella
(() => {
  const h = document.documentElement, q = matchMedia("(prefers-color-scheme:dark)"); let t = ""; try { t = localStorage.getItem("gastos-tema") || ""; } catch {}
  window.ponModo = (x) => {
    if (x !== undefined) t = x || ""; const o = t ? t === "oscuro" : q.matches; h.dataset.modo = o ? "oscuro" : "claro"; h.style.colorScheme = o ? "dark" : "light";
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", o ? "#000000" : "#f2f2f7");
  };
  ponModo(); q.addEventListener("change", () => ponModo());
})();
