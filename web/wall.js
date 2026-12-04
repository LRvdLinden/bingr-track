"use strict";
/* Hero van de landingspagina: schuine wand van echte covers (TMDB) die eindeloos omhoog loopt, zoals op bingr.online.
   De covers staan als eigen bestanden in covers/ (CSP: img-src 'self'); er wordt niets bij een derde partij opgehaald. */
(function () {
  const hero = document.querySelector(".hero"), wall = hero && hero.querySelector(".wall");
  if (!wall) return;
  const N = 20, SPEED = 34, PACE = [1, 0.86, 0.95, 0.8, 1.06, 0.9, 0.98];
  const items = Array.from({length: N}, (_, i) => "covers/" + String(i + 1).padStart(2, "0") + ".webp");
  let built = 0, builtCols = 0;
  function build() {
    const probe = document.createElement("div"); probe.className = "col"; wall.appendChild(probe);
    const cs = getComputedStyle(probe), w = probe.getBoundingClientRect().width || 180, gap = parseFloat(cs.rowGap || cs.gap) || 18;
    wall.removeChild(probe);
    const step = w * 1.5 + gap, need = Math.max(8, Math.ceil((wall.offsetHeight + 200) / step) + 1), cols = Math.min(14, Math.ceil(wall.offsetWidth / (w + gap)) + 1);
    if (need <= built && cols <= builtCols && wall.hasChildNodes()) return;
    built = need; builtCols = cols; wall.textContent = "";
    for (let c = 0; c < cols; c++) {
      const col = document.createElement("div"); col.className = "col";
      col.style.setProperty("--t", Math.round(need * step / (SPEED * PACE[c % PACE.length])) + "s");
      const seq = []; for (let i = 0; i < need; i++) seq.push(items[(c * 7 + i * 3) % items.length]);
      seq.concat(seq).forEach((src, k) => {
        const im = document.createElement("img"); im.alt = ""; im.width = 300; im.height = 450; im.decoding = "async";
        if (k >= need || c < cols / 2 - 1.5 || c > cols / 2 + 1.5) im.loading = "lazy";
        im.src = src; col.appendChild(im);
      });
      wall.appendChild(col);
    }
  }
  build();
  let rt = 0; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 300); }, {passive: true});
  if ("IntersectionObserver" in window) new IntersectionObserver(es => hero.classList.toggle("off", !es[0].isIntersecting)).observe(hero);
})();
