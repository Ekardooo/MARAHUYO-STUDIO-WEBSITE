# Gunita viewer and QR maker

One private page, one QR code and one set of scannable photos for each paid order.

| Folder | What it does |
| --- | --- |
| `src/` | The server part: records, private links, the six-number code, photo and video storage |
| `public/gunita/viewer.*`, `camera.js`, `stage.js` | What the customer sees: the code, the personal page, the album, the camera |
| `public/gunita/scanner.js`, `align.js` | Finds the printed photo and keeps the video fitted on it |
| `public/gunita/maker.*`, `card.js` | The Gunita tab of the admin website, the QR, the Susi card and the print sheet |
| `public/gunita/vendor/` | Outside code, packed by `npm run build:vendor` |

This folder is not part of the Shopify theme. Shopify ignores it.

## Change something

- **Words:** open `viewer.js` or `camera.js`, search for the sentence, edit it between its quotes.
- **Colors and sizes:** the top of `viewer.css` (the customer) and `maker.css` (the owner). Only `#C9963B`, `#2C1E16` and `#F5EFE6`.
- **Looks and album styles:** the lists at the top of `src/store.js`, their colors in `viewer.css`, their names in `maker.js`.
- **Susi card and QR tile:** `card.js`. Sizes are in millimetres.
- **Tries and pause:** `TRIES` and `PAUSES` at the top of `src/index.js`.
- Each order's own title, message, color, photos and videos are changed in the Gunita tab, without code. The printed QR stays the same.

## Plug into the admin website

```js
import { handleGunita } from '../../gunita-viewer/src/index.js';
const answer = await handleGunita(request, env, ctx, { admin: signedIn, staff: { id, name } });
if (answer) return answer; // null means: not a Gunita address
```

```js
import { mountMaker } from '/gunita/maker.js';
const tab = mountMaker(element, { api: '/api/admin/gunita', headers: { 'X-MH': '1' }, prefill });
tab.destroy(); // when the tab closes
```

- Copy `public/gunita/` into the website's static files so it is served at `/gunita/`. It holds nothing private and must open without signing in.
- The Worker must answer `/g/*`, `/media/*` and `/api/*` before the static files (`run_worker_first`).
- The admin page's Content-Security-Policy needs: `script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src blob:`.
- Tables start with `gunita_` and make themselves.

| Setting | Meaning |
| --- | --- |
| `DB` | D1 database, required |
| `MEDIA` | R2 bucket for photos and videos, private. Without it the pages can be written but not filled |
| `GUNITA_SECRET` | A long random secret. Set it once, before the first real order. Changing it later signs out every phone and hides the old codes |
| `GUNITA_LINK` | The permanent address, such as `https://gunita.example.ph/g/{token}`. Until it is set, every QR, card and sheet is marked TEST |
| `GUNITA_HELP_URL` | Where "Message Marahuyo" goes. Hidden for TikTok Shop and Shopee orders |

## Safety

- The link has 100 random bits. The page shows no name or photo before the right code.
- Five wrong codes pause it for 15 minutes, then 1, 6 and 24 hours. Phones already inside keep working.
- Photos and videos are served only to a phone that entered the code. A new secret number signs all phones out.
- The camera picture stays on the phone. Nothing from it is sent anywhere.
- No QR code can be made before the order is marked fully paid.

## Try it on a computer

```
npm install
npx wrangler dev --var ADMIN_KEY:any-words
npm test
```
