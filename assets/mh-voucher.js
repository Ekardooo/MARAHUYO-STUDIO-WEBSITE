/**
 * <mh-voucher data-discount-base="/discount/" data-redirect="/collections/all">
 * Takes the code printed on a MARAHUYO99 hang tag and applies it to the shopper's cart
 * through the store's shareable discount link, then continues to the shop.
 */
class MhVoucher extends HTMLElement {
  connectedCallback() {
    const form = this.querySelector('form');
    const input = this.querySelector('input[name="code"]');
    const error = this.querySelector('[data-voucher-error]');
    if (!form || !input) return;
    const fromUrl = new URLSearchParams(window.location.search).get('code');
    if (fromUrl) input.value = fromUrl.toUpperCase();
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const code = input.value.trim().toUpperCase().replace(/\s+/g, '');
      if (!code) { if (error) error.hidden = false; input.focus(); return; }
      if (error) error.hidden = true;
      const base = this.dataset.discountBase || '/discount/';
      const redirect = this.dataset.redirect || '/';
      window.location.href = base + encodeURIComponent(code) + '?redirect=' + encodeURIComponent(redirect);
    });
  }
}
if (!customElements.get('mh-voucher')) customElements.define('mh-voucher', MhVoucher);
