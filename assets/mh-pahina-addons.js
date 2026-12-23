// One-tap Pahina slide add-ons in the cart drawer ([data-pahina-addon] checkboxes).
// Checking adds one slide, unchecking removes that slide's line. The cart refreshes in place
// through Standard Actions, which re-renders the drawer partials, so no page reload happens.
if (!window.__mhPahinaAddons) {
  window.__mhPahinaAddons = true;
  // Size & colour picker under a touch (Gift Bag): point its checkbox at the chosen variant; if the bag is
  // already in the cart, swap the line for the new size/colour.
  document.addEventListener('change', async (e) => {
    const pick = e.target.closest('[data-addon-variant]');
    if (!pick) return;
    const box = pick.previousElementSibling?.querySelector('[data-pahina-addon]');
    if (!box) return;
    const opt = pick.selectedOptions[0];
    const price = pick.previousElementSibling.querySelector('[data-addon-price]');
    if (price && opt?.dataset.price) price.textContent = opt.dataset.price;
    box.dataset.variantId = pick.value;
    if (!box.checked || !box.dataset.lineKey) return;
    const update = window.Shopify?.actions?.updateCart;
    if (!update) return;
    pick.disabled = true;
    try {
      await update({ lines: [{ id: box.dataset.lineKey, quantity: 0 }, { merchandiseId: pick.value, quantity: 1, attributes: [{ key: 'Added from', value: 'Cart drawer' }] }] }, { event: { context: 'dialog', detail: { source: 'pahina-addons' } } });
    } catch (_) {
      box.closest('[data-pahina-addons]')?.querySelector('[data-pahina-addon-error]')?.classList.remove('hidden');
    } finally {
      pick.disabled = false;
    }
  });
  document.addEventListener('change', async (e) => {
    const box = e.target.closest('[data-pahina-addon]');
    if (!box) return;
    const wrap = box.closest('[data-pahina-addons]');
    const err = wrap?.querySelector('[data-pahina-addon-error]');
    err?.classList.add('hidden');
    const update = window.Shopify?.actions?.updateCart;
    if (!update) { box.checked = !box.checked; err?.classList.remove('hidden'); return; }
    const adding = box.checked;
    const line = adding
      ? { merchandiseId: box.dataset.variantId, quantity: 1, attributes: [{ key: 'Added from', value: 'Cart drawer' }] }
      : box.dataset.lineKey ? { id: box.dataset.lineKey, quantity: 0 } : null;
    if (!line) return;
    wrap?.querySelectorAll('[data-pahina-addon]').forEach((b) => (b.disabled = true));
    try {
      const result = await update({ lines: [line] }, { event: { context: 'dialog', detail: { source: 'pahina-addons' } } });
      if (result?.userErrors?.length) throw new Error(result.userErrors[0].message);
    } catch (error) {
      box.checked = !adding;
      err?.classList.remove('hidden');
    } finally {
      document.querySelectorAll('[data-pahina-addon]').forEach((b) => (b.disabled = false));
    }
  });
}
