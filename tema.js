// Modo claro u oscuro. Se aplica antes de pintar
(() => {
  const h = document.documentElement, q = matchMedia("(prefers-color-scheme:dark)"); let t = ""; try { t = localStorage.getItem("gastos-tema") || ""; } catch {}
  window.ponModo = (x) => {
    if (x !== undefined) t = x || ""; const o = t ? t === "oscuro" : q.matches; h.dataset.modo = o ? "oscuro" : "claro"; h.style.colorScheme = o ? "dark" : "light";
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", o ? "#000000" : "#f2f2f7");
  };
  ponModo(); q.addEventListener("change", () => ponModo());
})();
