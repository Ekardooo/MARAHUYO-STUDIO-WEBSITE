/**
 * Messages between buyers and the studio.
 * 1. form[data-mh-send="message|review"]: sends a copy to the studio site first, then sends the normal Shopify form too.
 *    So the studio still gets the email, and nothing is lost if the studio site can't be reached.
 * 2. <mh-talk>: the buyer's private conversation page (snippets/mh-page-talk.liquid).
 * The studio site is reached through Shopify at /apps/marahuyo, which signs every request (admin-site/src/inbox.js).
 */
(() => {
  const APP = '/apps/marahuyo';
  const KEPT = 'mh-talk-link';
  const TALK = '/collections/all?view=talk';
  const MAX_PHOTOS = 3;
  const store = {
    get() { try { return sessionStorage.getItem(KEPT) || ''; } catch { return ''; } },
    set(link) { try { sessionStorage.setItem(KEPT, link); } catch { /* the message is sent anyway */ } },
  };

  async function ask(path, body) {
    let response;
    try {
      response = await fetch(`${APP}/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
      });
    } catch { throw Object.assign(new Error('Please check your internet and try again.'), { status: 0 }); }
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Object.assign(new Error(data?.error || 'This didn’t work just now. Please try again in a minute.'), { status: response.status });
    return data;
  }

  /* ---------- Photos: made smaller on the phone, so they send fast ---------- */
  async function shrink(file) {
    const picture = await createImageBitmap(file);
    for (const [side, quality] of [[1400, 0.82], [1000, 0.7]]) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
      const pen = canvas.getContext('2d');
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length < 800000) return data;
    }
    throw new Error('too big');
  }

  const pickers = new WeakMap();
  function picker(box) {
    if (!box) return { photos: () => [], clear() {} };
    if (pickers.has(box)) return pickers.get(box);
    const input = box.querySelector('input');
    const list = box.querySelector('[data-thumbs]');
    const say = box.querySelector('[data-photo-msg]');
    let photos = [];
    const draw = () => {
      list.replaceChildren(...photos.map((data, i) => {
        const row = document.createElement('li');
        const img = Object.assign(new Image(), { src: data, alt: `Photo ${i + 1}` });
        const off = Object.assign(document.createElement('button'), { type: 'button', textContent: '×' });
        off.setAttribute('aria-label', `Take out photo ${i + 1}`);
        off.addEventListener('click', () => { photos.splice(i, 1); say.textContent = ''; draw(); });
        row.append(img, off);
        return row;
      }));
    };
    input.addEventListener('change', async () => {
      say.textContent = '';
      const files = [...input.files];
      input.value = '';
      const room = MAX_PHOTOS - photos.length;
      if (files.length > room) say.textContent = `You can add up to ${MAX_PHOTOS} photos.`;
      for (const file of files.slice(0, room)) {
        try { photos.push(await shrink(file)); } catch { say.textContent = `We could not open ${file.name}. Please choose a JPG or PNG photo.`; }
      }
      draw();
    });
    const api = { photos: () => photos, clear() { photos = []; draw(); } };
    pickers.set(box, api);
    return api;
  }

  /* ---------- Forms on the shop ---------- */
  const words = (form, key) => String(new FormData(form).get(`contact[${key}]`) || '').trim();
  const isProblem = (about) => about.startsWith('Something is wrong');

  function letter(form) {
    const common = { name: words(form, 'name'), email: words(form, 'email'), body: words(form, 'body') };
    if (form.dataset.mhSend === 'review') {
      return { ...common, rating: parseInt(words(form, 'Rating'), 10), keepsake: words(form, 'Keepsake'), occasion: words(form, 'Occasion') };
    }
    const about = words(form, 'About');
    const order = words(form, 'Order');
    const problem = isProblem(about);
    return {
      ...common,
      name: common.name || order, // the Track my order form asks only for the order
      phone: words(form, 'phone'),
      order: /\d/.test(order) ? order : '',
      kind: problem ? 'complaint' : 'message',
      topic: form.dataset.topic || about,
      photos: about && about !== 'A question' ? picker(form.querySelector('[data-mh-photos]')).photos() : [],
    };
  }

  // Runs before Shopify's own form check, which then sees the second, normal submit.
  document.addEventListener('submit', async (event) => {
    const form = event.target.closest?.('form[data-mh-send]');
    if (!form || form.dataset.sent) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (form.dataset.busy) return;
    form.dataset.busy = '1';
    const button = event.submitter || form.querySelector('[type="submit"]');
    button?.setAttribute('aria-busy', 'true');
    store.set('');
    try {
      const { link } = await ask(form.dataset.mhSend, letter(form));
      if (link) store.set(link);
    } catch { /* the normal form below still brings the message to the studio's email */ }
    form.dataset.sent = '1';
    delete form.dataset.busy;
    button?.removeAttribute('aria-busy');
    form.requestSubmit(button || undefined);
  }, true);

  function readyForms() {
    document.querySelectorAll('form[data-mh-send]').forEach((form) => {
      picker(form.querySelector('[data-mh-photos]'));
      const about = form.querySelector('[name="contact[About]"]');
      if (!about) return;
      const show = () => form.querySelectorAll('[data-mh-if="order"]').forEach((el) => { el.hidden = about.value === 'A question'; });
      about.addEventListener('change', show);
      if (new URLSearchParams(location.search).get('about') === 'problem') about.selectedIndex = 2;
      show();
    });
    const kept = document.querySelector('[data-mh-kept]');
    const link = store.get();
    if (!kept || !link) return;
    const url = `${location.origin}${TALK}#${link}`;
    kept.querySelector('[data-mh-kept-link]').href = url;
    kept.querySelector('[data-mh-kept-copy]').addEventListener('click', async ({ currentTarget }) => {
      try { await navigator.clipboard.writeText(url); currentTarget.textContent = 'Link copied'; } catch { location.href = url; }
    });
    kept.hidden = false;
  }
  // Coming back with the phone's back button: the form can be sent again.
  addEventListener('pageshow', () => document.querySelectorAll('form[data-mh-send]').forEach((form) => { delete form.dataset.sent; }));

  /* ---------- The conversation page ---------- */
  const STATUS = { new: 'We got your message', working: 'We are working on it', solved: 'Solved' };
  const when = (seconds) => new Date(seconds * 1000).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  class MhTalk extends HTMLElement {
    connectedCallback() {
      if (this.dataset.ready) return;
      this.dataset.ready = '1';
      this.form = this.querySelector('[data-form]');
      this.photos = picker(this.querySelector('[data-mh-photos]'));
      this.form.addEventListener('submit', (event) => { event.preventDefault(); this.#send(); });
      addEventListener('hashchange', () => this.#open());
      // A new answer shows by itself while the page is open.
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.count) this.#refresh(); });
      setInterval(() => { if (!document.hidden && this.count) this.#refresh(); }, 60000);
      this.#open();
    }

    #show(name) {
      this.querySelectorAll('[data-show]').forEach((el) => { el.hidden = el.dataset.show !== name; });
    }

    async #open() {
      this.link = location.hash.slice(1);
      this.count = 0;
      this.#show('wait');
      try {
        if (this.link) { this.#draw(await ask('thread', { link: this.link })); this.#show('talk'); return; }
        const threads = this.dataset.signedIn ? (await ask('mine', {})).threads : [];
        if (!threads.length) { this.#show('none'); return; }
        this.querySelector('[data-mine]').replaceChildren(...threads.map((t) => {
          const row = document.createElement('li');
          const a = Object.assign(document.createElement('a'), { href: `#${t.link}` });
          a.append(Object.assign(document.createElement('b'), { textContent: t.topic || (t.kind === 'complaint' ? 'Something is wrong' : 'Message') }),
            Object.assign(document.createElement('span'), { textContent: `${STATUS[t.status] || ''}, ${when(t.updated)}` }));
          row.append(a);
          return row;
        }));
        this.#show('mine');
      } catch (error) {
        const lost = error.status === 404 && this.link;
        this.querySelector('[data-none-title]').textContent = lost ? 'We could not find this conversation' : 'Your messages could not open';
        this.querySelector('[data-none-text]').textContent = lost ? 'Please check that you opened the whole link. You can also send us a new message.' : error.message;
        this.#show('none');
      }
    }

    #draw(talk) {
      this.querySelector('[data-title]').textContent = talk.topic || 'Your conversation';
      this.querySelector('[data-meta]').textContent = [talk.order && `Order ${talk.order}`, STATUS[talk.status]].filter(Boolean).join('. ');
      const before = this.count;
      this.querySelector('[data-list]').replaceChildren(...talk.posts.map((post, i) => {
        const row = document.createElement('li');
        row.className = `is-${post.side === 'studio' ? 'studio' : 'buyer'}${before && i >= before ? ' is-new' : ''}`;
        if (post.body) row.append(Object.assign(document.createElement('p'), { textContent: post.body }));
        if (post.photos.length) {
          const pics = Object.assign(document.createElement('div'), { className: 'mhs-pics' });
          pics.append(...post.photos.map((id, n) => {
            const src = `${APP}/photo?link=${encodeURIComponent(this.link)}&id=${encodeURIComponent(id)}`;
            const a = Object.assign(document.createElement('a'), { href: src, target: '_blank', rel: 'noopener' });
            a.append(Object.assign(new Image(), { src, alt: `Photo ${n + 1}`, loading: 'lazy' }));
            return a;
          }));
          row.append(pics);
        }
        row.append(Object.assign(document.createElement('small'), { textContent: `${post.side === 'studio' ? 'Marahuyo' : 'You'}, ${when(post.at)}` }));
        return row;
      }));
      this.count = talk.posts.length;
    }

    async #refresh() {
      const link = this.link;
      const talk = await ask('thread', { link }).catch(() => null);
      if (talk && link === this.link && talk.posts.length !== this.count) this.#draw(talk);
    }

    async #send() {
      const say = this.querySelector('[data-msg]');
      const button = this.querySelector('[data-send]');
      const body = this.form.elements.body.value.trim();
      const photos = this.photos.photos();
      say.textContent = '';
      if (!body && !photos.length) { say.textContent = 'Type your message first.'; this.form.elements.body.focus(); return; }
      button.disabled = true;
      button.textContent = 'Sending…';
      try {
        this.#draw(await ask('thread', { link: this.link, body, photos }));
        this.form.reset();
        this.photos.clear();
      } catch (error) { say.textContent = error.message; }
      button.disabled = false;
      button.textContent = 'Send';
    }
  }

  readyForms();
  if (!customElements.get('mh-talk')) customElements.define('mh-talk', MhTalk);
})();
