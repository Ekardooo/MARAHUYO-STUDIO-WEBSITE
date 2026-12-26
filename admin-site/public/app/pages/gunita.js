/** Gunita QR: the photo and video pages for each batch of orders. The maker itself lives in ../../gunita-viewer/ and is loaded only here. */
import { h, put } from '../lib/ui.js';

export async function page(view, { params }) {
  const box = h('section#gunita');
  put(view, box);
  const { mountMaker } = await import('/gunita/maker.js');
  const maker = mountMaker(box, { api: '/api/admin/gunita', headers: { 'X-MH': '1' }, prefill: params.size ? Object.fromEntries(params) : undefined });
  return () => maker.destroy();
}
