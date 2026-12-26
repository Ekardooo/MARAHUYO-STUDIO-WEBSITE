// The viewer without the admin website, for local testing. Admin calls need the ADMIN_KEY from .dev.vars.
import { handleGunita } from './index.js';

const same = async (a, b) => {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
};

export default {
  async fetch(request, env, ctx) {
    const key = request.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
    const admin = !!env.ADMIN_KEY && await same(key, env.ADMIN_KEY);
    return await handleGunita(request, env, ctx, { admin }) || env.ASSETS.fetch(request);
  },
};
