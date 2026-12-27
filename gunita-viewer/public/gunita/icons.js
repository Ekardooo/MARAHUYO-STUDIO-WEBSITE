// Line icons. Parts with a class move in the button animations (see fx in viewer.js and maker.js).
const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  back: I('<path d="M15 5l-7 7 7 7"/>'), next: I('<path d="M9 5l7 7-7 7"/>'), close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  sound: I('<path d="M4 9v6h4l5 4V5L8 9z"/><path class="w1" d="M16.5 9a4 4 0 010 6"/><path class="w2" d="M19 6.5a8 8 0 010 11"/>'), mute: I('<path d="M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5"/>'),
  mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>'), light: I('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'),
  camera: I('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle class="lens" cx="12" cy="13" r="3.6"/>'), full: I('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  play: I('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'), share: I('<path class="fly" d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>'),
  save: I('<path class="drop" d="M12 4v11M7.5 11l4.5 4.5L16.5 11"/><path d="M5 20h14"/>'), copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path class="sheet" d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>'),
  lock: I('<rect x="5" y="11" width="14" height="9" rx="2"/><path class="bow" d="M8 11V8a4 4 0 018 0v3"/>'), again: I('<path d="M20 12a8 8 0 11-2.5-5.8M20 4v4h-4"/>'),
  add: I('<path d="M12 5v14M5 12h14"/>'), bin: I('<path class="lid" d="M5 7h14M10 7V4h4v3"/><path d="M7 7l1 13h8l1-13"/>'), check: I('<path class="tick" d="M5 12.5l4.5 4.5L19 7.5"/>'),
  up: I('<path d="M6 14l6-6 6 6"/>'), down: I('<path d="M6 10l6 6 6-6"/>'), qr: I('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>'), print: I('<path d="M7 9V4h10v5M7 17H4V9h16v8h-3"/><path class="paper" d="M7 14h10v6H7z"/>'), film: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>'), photo: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.7"/><path d="M4 18l5.5-5 3.5 3 3-2.5 4.5 4"/>'),
};
// A small answer to every tap, fitting what the button does. Skipped when the phone asks for less motion.
const MOVES = {
  back: [['svg', [{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'none' }]]], next: [['svg', [{ transform: 'none' }, { transform: 'translateX(5px)' }, { transform: 'none' }]]],
  share: [['.fly', [{ transform: 'none' }, { transform: 'translate(5px,-5px)' }, { transform: 'none' }]]], save: [['.drop', [{ transform: 'translateY(-5px)', opacity: 0 }, { transform: 'translateY(1px)', opacity: 1 }, { transform: 'none' }]]],
  camera: [['.lens', [{ transform: 'scale(1)' }, { transform: 'scale(.2)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }]]], sound: [['.w1', [{ opacity: 0 }, { opacity: 1 }]], ['.w2', [{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }]]],
  copy: [['.sheet', [{ transform: 'none' }, { transform: 'translate(-3px,-3px)' }, { transform: 'none' }]]], lock: [['.bow', [{ transform: 'translateY(-3px)' }, { transform: 'translateY(1px)' }, { transform: 'none' }]]],
  spin: [['svg', [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }]]], bin: [['.lid', [{ transform: 'none' }, { transform: 'translateY(-3px) rotate(-10deg)' }, { transform: 'none' }]]], print: [['.paper', [{ transform: 'translateY(-4px)' }, { transform: 'translateY(2px)' }, { transform: 'none' }]]],
  add: [['svg', [{ transform: 'rotate(0)' }, { transform: 'rotate(90deg)' }]]], play: [['svg', [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }]]], up: [['svg', [{ transform: 'none' }, { transform: 'translateY(-5px)' }, { transform: 'none' }]]], down: [['svg', [{ transform: 'none' }, { transform: 'translateY(5px)' }, { transform: 'none' }]]],
};
export function fx(button) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !button.animate) return;
  button.animate([{ transform: 'scale(1)' }, { transform: 'scale(.94)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
  for (const [sel, frames] of MOVES[button.dataset.fx] || []) for (const n of button.querySelectorAll(sel)) { n.style.transformBox = 'fill-box'; n.style.transformOrigin = 'center'; n.animate(frames, { duration: 420, easing: 'cubic-bezier(.3,.8,.3,1)' }); }
}

export const img = name => new URL(`img/${name}.svg`, import.meta.url).href;
