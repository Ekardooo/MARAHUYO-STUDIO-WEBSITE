// Quantity steppers for Pahina slide add-ons ([data-mh-qty]). Delegated once per page.
if (!window.__mhQty) {
  window.__mhQty = true;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mh-qty-step]');
    if (!btn) return;
    const input = btn.closest('[data-mh-qty]')?.querySelector('input[name="quantity"]');
    if (!input) return;
    const min = Number(input.min || 1);
    const max = Number(input.max || 99);
    const next = Math.min(max, Math.max(min, (Number(input.value) || min) + Number(btn.dataset.mhQtyStep)));
    input.value = String(next);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // Show the chosen file's name inside styled upload pills ([data-mh-file]).
  document.addEventListener('change', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
    const zone = input.closest('[data-mh-file]');
    const label = zone?.querySelector('[data-mh-file-name]');
    if (!label) return;
    const file = input.files?.[0];
    label.textContent = file ? file.name : label.dataset.empty || '';
    label.classList.toggle('text-on-surface', !!file);
    label.classList.toggle('font-medium', !!file);
  });
}
