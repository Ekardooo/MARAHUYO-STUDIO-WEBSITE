/**
 * MARAHUYO STUDIO: Pahina 3D-printed booklet stage (homepage hero slide 03). Zero dependencies.
 *  - Extend Slides ▶ steps closed → three slides out → fully extended → closed; Close folds it back.
 *  - Each step reveals the next photo with a left-to-right wipe, like the hinged slide frames sliding out.
 *  - When slide 03 becomes active it extends once by itself to show how Pahina opens; any tap stops that.
 *  - Mouse/trackpad: gentle 3D tilt toward the pointer. Touch scrolling is never blocked. Reduced motion respected.
 * Root: [data-mh-pahina-hero] (the slide). Stage: [data-pz]. Buttons: [data-pahina-action="extend" | "close"].
 */
(function () {
  "use strict";
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function init(root) {
    if (!root || root.dataset.mhPahinaReady === "true") return;
    const pz = root.querySelector("[data-pz]");
    if (!pz) return;
    root.dataset.mhPahinaReady = "true";
    const tilt = pz.querySelector("[data-pz-tilt]");
    const badge = pz.querySelector("[data-pz-badge]");
    const labels = (pz.dataset.labels || "").split("|");
    const layers = Array.from(pz.querySelectorAll("[data-pz-layer]"));
    const max = Math.max(0, layers.length - 1);
    const extendBtn = root.querySelector("[data-pahina-action='extend']");
    const closeBtn = root.querySelector("[data-pahina-action='close']");
    let state = 0;
    let demo = [];

    function set(next, user) {
      if (user) { demo.forEach(clearTimeout); demo = []; }
      const forward = next > state;
      state = Math.max(0, Math.min(max, next));
      pz.dataset.state = String(state);
      pz.dataset.dir = forward ? "out" : "in";
      layers.forEach(function (l) {
        const n = Number(l.dataset.pzLayer);
        l.classList.toggle("is-on", n <= state);
        l.classList.toggle("is-top", n === state);
        l.setAttribute("aria-hidden", String(n !== state));
      });
      if (badge && labels[state]) badge.textContent = labels[state];
      if (closeBtn) closeBtn.setAttribute("aria-pressed", String(state === 0));
      if (extendBtn) extendBtn.setAttribute("aria-pressed", String(state === max));
    }

    if (extendBtn) extendBtn.addEventListener("click", function () { set(state >= max ? 0 : state + 1, true); });
    if (closeBtn) closeBtn.addEventListener("click", function () { set(0, true); });
    pz.addEventListener("click", function () { set(state >= max ? 0 : state + 1, true); });

    // Show how it opens the first time the Pahina slide comes into view.
    let shown = false;
    const onActive = function () {
      if (shown || !root.hasAttribute("data-active")) return;
      shown = true;
      if (reduced) return;
      demo.push(setTimeout(function () { set(1); }, 900));
      demo.push(setTimeout(function () { set(2); }, 2300));
    };
    new MutationObserver(onActive).observe(root, { attributes: true, attributeFilter: ["data-active"] });
    onActive();

    if (!reduced && tilt && window.matchMedia("(pointer: fine)").matches) {
      pz.addEventListener("pointermove", function (e) {
        const r = pz.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        tilt.style.setProperty("--pz-ry", (nx * 7).toFixed(2) + "deg");
        tilt.style.setProperty("--pz-rx", (-ny * 5).toFixed(2) + "deg");
        tilt.style.setProperty("--pz-gx", (50 + nx * 60).toFixed(1) + "%");
      });
      pz.addEventListener("pointerleave", function () {
        tilt.style.setProperty("--pz-ry", "0deg");
        tilt.style.setProperty("--pz-rx", "0deg");
      });
    }
    set(0);
  }

  function initAll() { document.querySelectorAll("[data-mh-pahina-hero]").forEach(init); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAll); else initAll();
  document.addEventListener("shopify:section:load", initAll);
})();
