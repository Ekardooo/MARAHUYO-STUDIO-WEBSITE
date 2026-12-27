# Marahuyo admin website

The studio's private site: orders, buyers' messages, order codes and gift cards, vouchers, reviews and Gunita pages.
It is one Cloudflare Worker with its own small database (D1). The shop itself keeps working without it.

This repository is public. Never put a secret, a password or a buyer's details in any file here.

## First setup

1. **Cloudflare**: Workers & Pages > Create > import this repository. Root directory `admin-site`, deploy command `npx wrangler deploy`, production branch `main`. The first deploy makes the database by itself and gives the address, `https://marahuyo.<account>.workers.dev`.
2. **Shopify Dev Dashboard**, in the same organization as the shop: make an app with
   - App URL: the address above. Not embedded in the Shopify admin.
   - Redirect URL: `<address>/auth/shopify/done`
   - Scopes: the list named `SCOPES` in `src/shopify.js`
   - App proxy: prefix `apps`, subpath `marahuyo`, URL `<address>/shop`

   Release that version and install the app in the shop.
3. **Cloudflare**, on the worker: Settings > Variables and secrets. Add as *secrets* the app's `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`.
4. Open the address and choose **Log in with Shopify**. The shop owner gets in at once and then makes a password with a 6-digit code, or a passkey. Other staff wait until the owner lets them in, in Settings.
5. **Shopify theme**: Theme settings > Studio site: the address. The shop then shows a small Log in link and sends messages, complaints and reviews here. Emptying the box turns all of that off again.

## Settings

| Name | Where | What it is |
| --- | --- | --- |
| `SHOP` | `wrangler.jsonc` | The shop's permanent name. Shopify signs logins with this one, so it never changes. |
| `SHOP_SITE` | `wrangler.jsonc` | The address buyers see. Change it when the shop gets its own domain. |
| `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` | Cloudflare secret | From the Shopify app. |
| `GUNITA_SECRET` | Cloudflare secret | A long random text, set before the first real Gunita page and never changed after. |
| `GUNITA_LINK` | `wrangler.jsonc` | The permanent address on printed Gunita QRs. Until it is set every Gunita QR says TEST. |
| `MEDIA` | `wrangler.jsonc` | Storage for Gunita photos and videos (R2). Remove the `//` once R2 is on. |

## Changing it

A change merged to `main` is deployed by Cloudflare. To go back: Cloudflare > the worker > Deployments > choose the earlier one > Rollback.

`npm test` runs the checks. They use a pretend shop, never the real one.
