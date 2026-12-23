// Marahuyo step guard: shared required-step checker for customization forms.
// Mark a form with data-mh-guard and each step with data-mh-step (its title with data-mh-step-head).
// A step is complete when every visible [required] or [data-mh-req] field inside it is filled:
// a radio group has a pick, a file input has a file, a text field is not empty and not one of the
// sample values in data-mh-sample ("a|b"). data-mh-skip-if="<selector>" skips a field while that
// selector matches inside the form (e.g. no photo needed for a text-only layout). Hidden fields are skipped.
// Complete steps get a green check. Add to cart / Checkout with a step unfinished is stopped: the page
// scrolls to the first unfinished step and every unfinished step shows a red alert until it is filled.
(() => {
  if (window.mhStepGuard) return;
  let S = {};
  try { S = JSON.parse(document.getElementById('mh-guard-strings')?.textContent || '{}'); } catch (_) {}

  const shown = (el) => !el.closest('[hidden]') && (el.offsetParent !== null || el.getClientRects().length > 0 || getComputedStyle(el).position === 'fixed');
  const esc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/"/g, '\\"'));
  const filled = (el, form) => {
    if (el.type === 'radio') return !!form.querySelector('input[type="radio"][name="' + esc(el.name) + '"]:checked');
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'file') return !!(el.files && el.files.length);
    const v = (el.value || '').trim();
    if (!v) return false;
    const samples = (el.dataset.mhSample || '').split('|').map((s) => s.trim()).filter(Boolean);
    return !samples.includes(v);
  };
  const skipped = (el, form) => {
    const s = el.dataset.mhSkipIf;
    try { return !!(s && form.querySelector(s)); } catch (_) { return false; }
  };
  const headOf = (step) => step.querySelector('[data-mh-step-head]') || step.querySelector('legend, h2, h3, .m3d-label, label, span');
  const nameOf = (step) => {
    const h = headOf(step);
    if (!h) return '';
    const c = h.cloneNode(true);
    c.querySelectorAll('.mh-guard-tick, .m3d-hint, [aria-hidden="true"]').forEach((x) => x.remove());
    return c.textContent.replace(/^\s*\d+\.\s*/, '').replace(/\s+/g, ' ').trim();
  };

  const evaluate = (form) => {
    const out = [];
    form.querySelectorAll('[data-mh-step]').forEach((step) => {
      const fields = [...step.querySelectorAll('[required], [data-mh-req]')];
      const gap = fields.find((el) => !el.disabled && !skipped(el, form) && shown(el.type === 'radio' || el.type === 'file' ? (el.closest('label') || el) : el) && !filled(el, form));
      const done = !gap;
      step.toggleAttribute('data-mh-done', done);
      const h = headOf(step);
      if (h && !h.querySelector('.mh-guard-tick')) {
        const t = document.createElement('span');
        t.className = 'mh-guard-tick';
        t.setAttribute('aria-hidden', 'true');
        h.appendChild(t);
      }
      if (done) clear(step);
      else out.push({ step, el: gap });
    });
    return out;
  };

  const clear = (step) => {
    step.removeAttribute('data-mh-missing');
    step.querySelector(':scope > .mh-guard-alert, :scope .mh-guard-alert')?.remove();
  };

  const alertFor = (step, first) => {
    step.setAttribute('data-mh-missing', '');
    let a = step.querySelector('.mh-guard-alert');
    if (!a) {
      a = document.createElement('p');
      a.className = 'mh-guard-alert';
      const h = headOf(step);
      if (h && h.parentElement === step) h.after(a); else step.prepend(a);
    }
    const n = nameOf(step);
    a.textContent = n && S.named ? S.named.replace('__G__', n) : (S.alert || 'Please complete this step first.');
    a.setAttribute('role', first ? 'alert' : 'status');
    step.classList.remove('mh-guard-shake');
    void step.offsetWidth;
    step.classList.add('mh-guard-shake');
  };

  const banner = (form, count) => {
    let b = form.querySelector('.mh-guard-banner');
    const btn = form.querySelector('[type="submit"]');
    if (!b) {
      b = document.createElement('p');
      b.className = 'mh-guard-banner';
      b.setAttribute('role', 'alert');
      if (btn && btn.parentElement && btn.parentElement !== form) btn.parentElement.after(b);
      else form.append(b);
    }
    b.hidden = !count;
    if (count) b.textContent = (count === 1 ? S.one : S.many || '').replace('__N__', count) || S.alert;
  };

  const refresh = (form) => {
    const m = evaluate(form);
    if (form.hasAttribute('data-mh-tried')) { m.forEach((x, i) => alertFor(x.step, i === 0)); banner(form, m.length); }
    return m;
  };

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-mh-guard]')) return;
    const m = evaluate(form);
    if (!m.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    form.setAttribute('data-mh-tried', '');
    m.forEach((x, i) => alertFor(x.step, i === 0));
    banner(form, m.length);
    const first = m[0];
    first.step.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    try { first.el.focus({ preventScroll: true }); } catch (_) {}
  }, true);

  const onEdit = (e) => {
    const form = e.target.closest && e.target.closest('form[data-mh-guard]');
    if (form) requestAnimationFrame(() => refresh(form));
  };
  document.addEventListener('change', onEdit, true);
  document.addEventListener('input', onEdit, true);
  document.addEventListener('click', (e) => {
    const form = e.target.closest && e.target.closest('form[data-mh-guard]');
    if (form && e.target.closest('button[type="button"]')) setTimeout(() => refresh(form), 60);
  }, true);

  const boot = () => document.querySelectorAll('form[data-mh-guard]').forEach((f) => { f.noValidate = true; evaluate(f); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', boot);
  window.mhStepGuard = { refresh, evaluate };
})();
