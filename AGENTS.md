# Marahuyo Studio theme guide

How this theme is built and where to change things. Read **Find it fast** first, then the build rules below it. `DESIGN.md` holds the look. Where these files and the code disagree, the code is right.

## Find it fast

This is a Shopify Canvas (block-based) theme: Liquid templates made of blocks and snippets. There is no `sections/` folder and there are no JSON templates, so never look for a page there. If a file seems missing, list the file names first, then search inside the likely ones.

1. **Find the words.** Almost every sentence is in `locales/en.default.json`, a large file (about 140 KB). Don't read it whole: search it for the exact words on the page, note the key, then search `templates/`, `snippets/`, `blocks/` and `layout/` for that key to see where it shows. Words that aren't there are written in the page's own snippet or template (table below).
2. **Change the smallest thing.** One sentence is one locale value. Don't rewrite a page to change a line.
3. **Check it** on a phone width and on desktop, since most buyers are on phones.

### Where each page lives

| Page | Layout | Words |
|---|---|---|
| Home `/` | `templates/index.liquid`, then snippets `mh-home-occasions`, `mh-home-story`, `mh-addons-strip` | `home.khero`, `home.hero01b`, `home.cards01b` (top slider), `home.trust` (promise strip), `home.worlds`, `home.occ`, `home.story`, `mh.addstrip`, `mh.reviews` |
| Header, tabs, cart drawer, footer | `layout/theme.liquid`, `snippets/mobile-nav-drawer.liquid` (menu drawer), `snippets/mh-tab-peek.liquid`, `snippets/mh-collections-mega.liquid` | `header.*`, `cart.*`, `footer.*` |
| Silahis lamp page | `templates/product.silahis.liquid` + `snippets/mh-pdp-flow.liquid` | `mh.sil`, `mh.glow`, `mh.pdp` |
| Gunita page | `templates/product.gunita.liquid` + `snippets/mh-pdp-flow.liquid` | `mh.gshow`, `mh.gun`, `mh.pdp` |
| Pahina page `/pages/pahina-memory-booklet` | `templates/page.pahina.liquid` + `snippets/mh-pdp-6block.liquid` | `mh.pahina`, `mh.v5`, `mh.u6`, `mh.pdp` |
| Any other product | `templates/product.liquid` + `snippets/mh-pdp-flow.liquid` | `product.*`, `mh.pdp` |
| Shop and collections | `templates/collection.liquid` + `snippets/mh-catalog.liquid`, `mh-shop-heroes`, `mh-edition-tabs` | `mh.cat`, `mh.sc`, `collections.*` |
| Collections directory | `templates/list-collections.liquid` + `snippets/mh-edition-compare.liquid` | `collections.directory`, `collections.editions`, `mh.cmp` |
| Add-ons | `templates/collection.add-ons.liquid` + `snippets/mh-addons-picks.liquid` | `mh.reveal`, `mh.add`, `mh.v5` |
| Promos | `templates/collection.promos.liquid` + `snippets/mh-promo-panel.liquid` | `mh.promos` |
| Our Story & FAQ | `templates/page.story.liquid` | `page.story`, `mh.story` |
| Contact | `templates/page.contact.liquid` | `contact.*` |
| Cart page | `templates/cart.liquid`, `snippets/cart-line-item.liquid` | `cart.*`, `mh.box` |
| Help | `snippets/mh-page-help.liquid` | in the snippet itself |
| Gift sets, Valentine's, Track order | `snippets/mh-page-gift-sets.liquid`, `mh-page-valentines.liquid`, `mh-page-track-order.liquid` | in the snippet itself |
| Shipping, refund, terms | `templates/page.shipping-policy.liquid`, `page.refund-policy.liquid`, `page.terms.liquid` | in the template itself |
| Coming-soon products | `snippets/mh-soon-page.liquid` | `mh.soon` |
| Search, blog, 404, password | template of the same name | `search`, `blog`, `404`, `password` |

`templates/page.help.liquid`, `page.gift-sets`, `page.valentines`, `page.track-order` and their `collection.*` twins hold one `render` line. **The page is in the snippet, so edit the snippet.** Both addresses then change together. These pages have no selectable blocks: their words are plain HTML, edited in place. When the merchant wants one of their lines to be clickable in the editor, move that line into a `text` block in the template; don't convert the whole page for a small edit.

### Common asks

- **Change a word or sentence:** the locale value (step 1). Keep every `{{ ... }}` placeholder in it.
- **Swap a photo:** most brand photos are read by file name from Content > Files, as `images['marahuyo-….png']`. Uploading a new file with the same name in Files updates every place that uses it. To change one place only, set the picker on that `image` block, or point that one call at another file name. Two traps: some old file names are swapped for theme copies by `snippets/mh-final-pictures.liquid`, so remove a name from its list when a new photo with that name must show; and never invent a file name, use one that exists in Files.
- **Product name, price, compare-at price, stock, product photos, description:** store data, edited in Products, never in the theme. Pages read prices live. Don't type a price into the theme.
- **Gift set prices:** only at the top of `snippets/mh-page-gift-sets.liquid`, and only when the merchant gives the new number.
- **Colors, fonts, button and card corners:** Theme settings (Colors, Fonts, Marahuyo brand). Older bands also carry the same hex values in `assets/marahuyo-product-unified.css`, `mh-refresh.css`, `mh-pages.css`, `mh-tabs.css`, `mh-promos.css` and `marahuyo-hero-refinements.css`; when a brand color changes, update it there too.
- **Header tabs:** Content > Menus > Main menu. Collections, Shop and Promos are added by `layout/theme.liquid` when the menu lacks them.
- **Footer links and columns:** the footer block near the end of `layout/theme.liquid`. Phone, Messenger and address: Theme settings > Shop details.
- **Free shipping words:** the tick box "Free shipping on every order" in Theme settings > Shop details. While it is on, `snippets/mh-free-ship-words.liquid` swaps the usual shipping sentences for the "every order" ones when the page is shown, so what buyers read can differ from the locale file. Change those sentences in both places, or the swap stops matching.
- **What's inside each edition:** `mh.inc.*` in the locale file. It feeds every page.
- **Delivery and order-by dates:** holidays are listed once, in `snippets/mh-holidays.liquid`.
- **Logo:** `assets/mh-logo-dark.svg` and `mh-logo-light.svg`, through `snippets/mh-logo.liquid`.
- **Spacing or size of one part:** Tailwind classes on that part. Parts whose classes start with `mh-` are styled in the css files above or in `config/styles.css`.

### Leave these alone unless the merchant names them

Real orders and payments run through these. A design request is never a reason to edit them. If a request can't be done without them, say so and stop.

- **Personalization studios:** `blocks/marahuyo-silahis-customizer.liquid`, `templates/product.customize.liquid`, `product.customize-3d.liquid`, `product.gunita-studio.liquid`, `product.pahina.liquid`, `snippets/mh-studio-kit.liquid`, `mh-edit-line.liquid`, `mh-line-config.liquid`, `mh-silahis-3d.liquid`, `assets/mh-silahis-3d.js`, `mh-step-guard.js`. Their field names (`properties[...]`) are what the studio reads to make the order. Their words can be changed in the locale file (`mh.studio`, `mh.ck`, `mh.gstudio`, `mh.pstudio`).
- **Cart and checkout logic:** `assets/s-cart.js`, `s-product-form.js`, `quantity-rules.js`, `standard-actions-override.js`, `snippets/standard-actions-config.liquid`, `cart-discount-*.liquid`, and every `{% partial %}` name.
- **Order codes and messages:** snippets `mh-page-my-code`, `mh-page-code-card`, `mh-page-code-maker`, `mh-cart-paid`, `mh-page-talk`, `mh-is-owner`, `mh-owner-gate`, `mh-private-link`, `templates/search.paid-order.liquid`, `assets/mh-my-code.js`, `mh-code-card.js`, `mh-code-maker.js`, `mh-talk.js`, and Theme settings > Studio site.
- **Referral program:** off until the merchant opens it.
- **The end of `<main>` in `layout/theme.liquid`:** it captures the page and passes it through two snippets. Keep `{{ content_for_layout }}` on its own line there.
- `snippets/pagefly-main-js.liquid` belongs to an app.

### House rules

- Only state facts the merchant gave: no invented reviews, ratings, stock counts, timers, prices, sizes or lead times.
- Editions are Diwa, Tala and Hiraya, in that order. Keepsakes are Silahis (lamp), Gunita (photo magnets) and Pahina (booklet).
- The workshop address is never shown.
- Put no codes, passwords, customer details or private links in theme files.
- A product tagged `coming-soon`, and `silahis-bamboo-desk-edition`, shows the sign-up page with no price. The same check is in `templates/product.liquid`, `product.silahis.liquid`, `snippets/mh-catalog.liquid` and `mh-pdp-flow.liquid`; change all four together.
- Shoppers can read English, Tagalog and Taglish. Keep the language the line already uses.
- This code is also edited outside Shopify. Keep each change small, and don't rename, move or reformat files you aren't changing.

---

# Build rules

The rules of the Shopify base theme this shop was built on. They hold for anything new. Parts of this shop came later and work differently: some snippets hold plain HTML, some words sit outside the locale file, and hand-written `assets/*.css` files (`mh-*`, `marahuyo-*`) style the `mh-` classes. That is normal here. Edit those parts the way they are written, and don't rewrite them to match the rules unless asked.
## Non-negotiables

- **Code is the source of truth:** no `sections/` folder, no `{% section %}` tags, no JSON templates, no schema `presets`, no `{% javascript %}`, and no `{% stylesheet %}`. CSS that utilities cannot express belongs in the owning block's inline `{% style %}` tag under the styling rules below.
- **Block-first composition:** templates compose page content directly from blocks, snippets, inline markup, web components, and inline partial regions. Do not introduce single-use page sections.
- **Template-owned block composition:** block implementations are shared; their usages must be independently customizable. Templates own each page usage's child block calls, settings, and arguments; layouts own global shell usages. Executable `{% block %}` calls never live in `blocks/**/*.liquid` or `snippets/**/*.liquid`, where editing a child call would affect every use of that shared implementation. Compositional blocks render caller composition through `{{ content }}`; intentionally self-contained blocks have no body outlet and require empty caller bodies. Existing violations are migration debt, not precedent.
- **Container-owned layout:** every generic page region gets its own `container` block. A hero, a featured-products grid, and an about region are three sibling containers, never one container wrapping the page. Callers pass all layout classes: `{% block 'container', class: '...', tag: '...' %}...{% endblock %}`. The default tag is `<section>`. Exception: a bespoke region block composes directly at template top level when it owns its own `<section>` and exposes the container's merchant controls (background, padding) in its own schema — never double-wrap one in `container`.
- **Utility classes by default:** no BEM or component CSS files. Styling lives directly in markup through Tailwind utilities and theme tokens; CSS that utilities cannot express stays with its owning block in a `{% style %}` tag whose selectors are private to that file.
- **Single global CSS source:** author shared theme CSS in `config/styles.css`. Canvas/Sidekick compiles that source and persists generated `assets/styles.min.css` after theme changes; never edit the generated asset or add alternate CSS entrypoints. Block-owned CSS that cannot be expressed as utilities uses an inline `{% style %}` tag under the rules below, never a second CSS entrypoint. Classic Edit Code alone does not invoke the compiler.
- **Native browser behavior first:** prefer semantic HTML (`<details>`, `<dialog>`, popovers, forms) and CSS state (`group-open:`) before custom JavaScript.
- **Framework-free JavaScript:** one custom element per JS file, registered with `customElements.define()`. Use partial rendering for server-backed DOM updates.
- **Button actions use commands:** no `data-action`, no inline `onclick`; use `commandfor`/`command`. Non-button events use internal listeners.
- **No global DOM work in components:** scope DOM access and listener setup inside `connectedCallback()`. Preserve pre-existing audited layout bootstrap code, but do not create new module/document-scope exceptions.
- **`DOMContentLoaded` is bootstrap-only:** module scripts are deferred by default. Preserve pre-existing audited layout bootstrap listeners; custom elements and ordinary utilities never add them.
- **Translated UI only:** every user-facing string uses a literal `{{ 'key' | t }}` call.
- **Shopify routes for storefront URLs:** use Liquid `routes.*` for every storefront path, including AJAX API endpoints. JavaScript receives those paths from `data-*` attributes written by Liquid; never hardcode `/cart`, `/search`, `/collections`, or endpoint bases like `/cart/change.js` in JS. If a future need arises for globally reused route keys, add them through a minimal snippet rendered in layout heads. Append `.js`, `.json`, or query parameters to route values only where the API contract requires them.
- **Whitespace matters:** include whitespace between an HTML tag name and a following Liquid delimiter (`<li {% ... %}`, not `<li{% ... %}`).
- **Local reasoning:** keep structure, styling, and behavior close enough that opening one file explains the feature.

## Composition model

Think in this order:

```text
template → container block body → composed blocks/snippets/inline markup → optional partial regions → template-loaded JS
layout → shell block body → composed blocks/snippets/inline markup
block file → own markup/snippets + content when compositional (never another block)
```

- Templates are the page-composition root. Every block used to build a page is invoked from its template, including calls nested syntactically inside a container or other block's body. Layouts are the equivalent root for global shell content only.
- Block files never invoke other blocks. Keep child calls and their per-usage settings/arguments in the caller-owned body. Moving those calls into a snippet or replacing editable children with native markup does not provide independent customization and is not a valid migration.
- `content` is rendered in the caller's scope before the block implementation. Moving calls into a body does not expose the callee's settings, local assignments, or `block.id`. Resolve shared data in caller scope and explicitly design any picker/setting migration; never assume a parent block exports variables to its body.
- Prefer a flat hierarchy: `template > container > block`, with `container > block` repeated once per generic page region.
- Bespoke region blocks are the exception to container wrapping: a merchant-swappable resource region owns its own `<section>`, exposes equivalent background and padding controls, and composes directly at template top level (`template > bespoke-region`).
- Don't create a block file for something used in one template that holds nothing a merchant would edit. Write that markup directly in the template instead.
- Copy, media, and resource-backed content are things a merchant would edit, so they stay blocks even when they appear exactly once.
- Blocks are reusable visual primitives. They provide structural contracts: semantic wrappers, ARIA, behavior hooks, media/data rendering, or web-component shells.
- Snippets are internal utilities. Merchants should never need to interact with them.
- Partials are named inline regions that JavaScript can fetch and patch. They are not files.

## Blocks

### Required shape

- Every block has a `{% doc %}` header with typed params and a `{% schema %}` tag.
- A block renders no white space before or after its markup. A caller can put a block inside a sentence, and white space there shows as a space, such as a space before a comma. So end the doc with `{% enddoc -%}`, start the schema with `{%- schema %}` and end it with `{% endschema -%}`. Trim the outer side of each other Liquid tag at an edge of the markup too, such as an `if` around the whole markup or a comment before the schema.
- Block schemas do not use `presets`.
- Every block accepts:
  - `class` — Tailwind utilities for the top-level element.
  - `attributes` — raw attribute passthrough for uncommon/ad-hoc DOM attributes.
- Compositional blocks render caller-supplied body content with `{{ content }}` at the documented position. Their body and any child block calls are authored in the template or layout, never in the block implementation. Intentionally self-contained blocks (e.g. `variant-picker`, which generates option values) omit the outlet; their callers still use `{% block %}{% endblock %}` with an empty body. Bodyless blocks must not hide otherwise editable children. Snippets use `{{ content }}` only when the caller passes a named `content:` argument.
- Executable `{% block %}` tags are forbidden in `blocks/**/*.liquid` and `snippets/**/*.liquid`; LiquidDoc examples are documentation and do not execute.
- Don't give blocks content params such as `title`, `body`, `heading`, or `subheading`. Copy passed in as a param is baked into the call site, so the merchant cannot select or edit it in the theme editor. Put the copy in `text` blocks at the template call site instead. Exception: `richtext` exposes a schema-backed `text` setting because Shopify dynamic sources can only connect through settings.
- Params are for behavior, data, or structural contracts that are not schema settings: `dismissible`, `role`, `commandfor`, `price`, `loading`, etc.
- Define an explicit param only when the block needs to act on it. If the block merely forwards an attribute and it is not common across call sites, use `attributes` instead.

### Variants

Typography blocks use semantic sizes mapped to complete stock Tailwind utility strings inside the block:

- `heading`: `2xl`, `xl`, `lg`, `md`, `sm` (2XL, XL, L, M, S); default `lg`.
- `text`: `lg`, `md`, `sm` (L, M, S); default `md`. Card titles may keep semantic heading tags with body styling.
- `overline`: one fixed uppercase style, with no size selector.

Keep the size separate from the HTML tag. Heading variants use regular weight, `text-pretty`, and Tailwind's default line heights; use `lg` for ordinary page h1 titles. The homepage hero and typographic 404 retain their deliberate display treatments. Pass additional utilities through `class`, not a typography size value. Literal utility strings inside blocks are discovered by Tailwind; do not construct class names from fragments.

Button variants retain their existing `button-*` component classes. `price` and `main-menu` retain their Text style selectors using complete utility strings. Keep the main-menu default `text-sm` (14px). Prefer stock Tailwind utilities in markup; introduce custom CSS only when utilities cannot express the behavior.

### Buttons and links

A call to action is the `button` block: every link or button that looks like a button, with a fill or a border around its label. Never build one by hand as an `<a>` or `<button>` with its own background, border, or padding. A hand-built one ignores the merchant's button colors and Buttons radius, lacks the theme's focus ring, and cannot be selected in the theme editor.

Choose `variant` by how the button looks:

| Looks like | `variant` |
|------------|-----------|
| Filled with the interactive color | `button-primary` |
| A neutral fill with a hairline border | `button-secondary` |
| Filled with the surface color, such as a button on an image | `button-surface` |
| A border around the label, with no fill | `button-outline` |
| The label alone, with a fill on hover | `button-ghost` |
| A fill color the merchant picks | `custom` |

- A text link is not a call to action. A standalone underlined link is the `link` block, menu links belong to the menu blocks, and a whole-card link is the `card` block with `link_mode: 'card'`.
- An icon-only control is a `button` block too: its accessible name goes in `attributes`, its body is an `aria-hidden` icon, and its `class` owns its size and shape (normally `size-touch-target rounded`).
- A `class` you pass replaces the block's default `rounded-button`. Keep `rounded-button` in it for every boxed button, so the merchant's Buttons radius (sharp, rounded, or pill) applies. Never give a boxed button `rounded-[Npx]` or `rounded-full`.
- Every interactive element keeps a visible focus ring. The `button`, `link`, and `card` blocks carry the theme's ring, `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`. A control you build by hand adds the same classes, and a native control keeps the browser's ring: never remove an outline (`outline-none`) without one of them in its place. The ring needs 3:1 against what surrounds it (`DESIGN.md`), so where accent does not show, such as over an image, give the control a token ring color that does.

### Editable content

Merchants edit this theme through the theme editor, so content they may want to change has to be reachable there. Two mechanisms cover all of it: nested `text` blocks for copy, and block settings for media and resources.

Apply this test while composing a template: **would a merchant ever want to change these words, this image, or this product?** If yes, it is a block or a setting. If no — structural markup, decoration, layout scaffolding — write it directly in the template.

- Copy is `text` blocks. Every headline, paragraph, eyebrow, label, and caption a merchant might reword is its own `{% block 'text' %}`, invoked in the template and nested inside the container call that positions it. One `text` block per editable string, so each is separately selectable in the editor.
- Media and resources are settings. Images, videos, products, and collections a merchant might swap are `image_picker`, `video`, `product`, or `collection` settings on the block that renders them — never a hardcoded asset filename or resource handle.
- Links a merchant might repoint are a `"type": "url"` setting on the block that renders them.
- Brand colors go through the palette utilities: `bg-surface`, `text-on-surface`, `bg-surface-secondary`, `text-accent`, `bg-interactive`, and their variants. They compile to `var(--color-*)`, and `snippets/theme-styles.liquid` re-emits those properties from Theme Settings at runtime, so they follow the merchant's palette. Prefer the adaptive pair `bg-interactive text-interactive-text` over a hand-picked foreground: the bridge recomputes `--color-interactive-text` and the primary and outline button tokens from `interactive`, so they follow a dark redesign where a literal does not.
- Following the palette is not the same as passing contrast. The bridge chooses `--color-interactive-text` with `color_brightness` against 128, a light-or-dark heuristic rather than a WCAG ratio, and hover states darken `.button-primary` with `color-mix(...)` while `.button-outline` paints `--color-interactive` straight onto the surface. When a palette value changes, check every state it renders in with `color_contrast` against the thresholds in `DESIGN.md`, and tell the merchant when neither black nor white clears 4.5:1. Fix the chooser in `snippets/theme-styles.liquid`; a per-region override leaves every other primary button wrong, and `@theme` is inert for any token the bridge re-emits.
- The fixed UI colors — `--color-border`, `--color-on-surface-secondary`, and the status and overlay tokens — are for chrome, never for brand. Fixed means the bridge doesn't update them, not that they stay legible: `--color-on-surface-secondary` carries buyer-visible text (variant titles, cart metadata, vendor names, empty states), so re-check every fixed foreground when a palette change moves surface lightness, and adjust the ones that fail in `@theme`. A raw value (`bg-[#f5f0e8]`) or a stock Tailwind color (`bg-stone-100`) is worse than either: it pins the region for good.
- `container.background` and `text.color` are the merchant's per-region override, not your default. Both emit an inline `style` that beats the class, which is why `text.color` ships unset with a placeholder and the hero example below leaves it alone. Populate one only when the merchant asked that region to differ from the palette, or asked for its color to be theirs to change in the editor.
- Read a populated color setting before you touch it, because the value decides whether the region follows the palette. A literal (`'#112233'`) is frozen; a pointer at a theme setting (`settings.color_palette.surface`) resolves on every render and tracks the palette like the utility does. Never clear one on the assumption it is frozen — replacing a merchant's palette swatch with a utility looks identical on screen today and leaves their editor control empty.
- Never write merchant-facing copy as markup directly in the template, or as a block content param.

A hero region composed this way:

```liquid
{% block 'container', class: 'grid gap-6 py-24' %}
  {% block 'heading', tag: 'h1', variant: 'lg', class: 'max-w-2xl' %}
    {{ 'home.hero.heading' | t }}
  {% endblock %}

  {% block 'text', tag: 'p', variant: 'lg', class: 'max-w-prose' %}
    {{ 'home.hero.body' | t }}
  {% endblock %}
{% endblock %}
```

Two separately selectable typography blocks, not one markup region. The same hero with the heading and body written as `<h1>` and `<p>` in the template is not complete, even though it renders identically.

The heading leaves `color` unset because `<body>` already carries `text-on-surface`, so pointing that setting at `settings.color_palette.on_surface` would render the same pixels while filling an editor control the merchant never asked for. An accent heading the merchant hasn't asked about is `class: 'text-accent'`, which tracks the palette and needs no control at all. What decides it is the request, not the color — when the merchant asks for a region's color to be theirs to change, populate the setting and seed it with a pointer at the matching palette slot:

```liquid
{% block 'text', tag: 'h2', variant: 'type-heading-lg', color: settings.color_palette.accent %}
  {{ 'home.featured.heading' | t }}
{% endblock %}
```

`settings.color_palette.accent` is property access, which block tag arguments accept, and it resolves on every render, so the control opens on the merchant's accent and keeps following it until they pick something else. A hex there renders identically today and freezes the region at the current brand color.

### Merchant settings

Block schema settings are for merchant-editable controls that should be adjustable imperatively in the theme editor: variant selectors, color/background controls, product or collection pickers, etc.

- Aim for 3 or fewer styling settings per block schema by default. If a block wants more, split responsibilities, move broad controls to theme settings, or keep the value as a code-level kwarg. Exception: when the component UX requires more controls, include the focused set needed for that UX and add a short Liquid comment immediately before the schema documenting why.
- The cap does not apply to content settings. Every image, video, product, collection, and link the block renders gets its own picker, however many that is. A block a merchant cannot repoint at their own content is incomplete.
- Each schema setting has one API: bare `<id>`. Read it inside the block using the bare name and keep its ID out of `{% doc %}` params. A local variable may normalize the setting and its fallback:

```liquid
{%- liquid
  assign variant = variant | default: 'md'
-%}
```

The setting resolves its schema default before any block-specific fallback. Preserve explicit `false` when defaulting boolean settings with `allow_false: true`.

- Callers override a schema setting with bare kwargs: `variant: 'sm'`. The dotted `block.settings.*` form is no longer allowed.
- Resource-backed settings (product/collection pickers) take the **resource object**, not a handle. The override resolves through the block schema, so callers pass the drop directly: `product: product`, `collection: collection`. Read it straight from the bare setting name (e.g. `assign product_obj = product`) instead of re-resolving handles via `all_products[...]` / `collections[...]`; use `<id> | default: <fallback>` when the block can also render inside a matching resource loop.

### Theme settings

Theme-level settings are first-class for global brand controls. Use `config/settings_schema.json` when a merchant choice should affect the whole store; do not duplicate those choices as block settings.

- `config/settings_schema.json` uses flat top-level categories with `header` settings for sub-grouping. Do not use nested `{ name, settings }` groups or `preview` fields.
- All schema labels, names, info text, placeholders, and option labels use `t:` keys from `locales/en.default.schema.json`.
- Settings that drive CSS are the theme's public token API: their properties are re-declared at runtime by `snippets/theme-styles.liquid`, so the setting value always beats the CSS initial value. `DESIGN.md`'s Token API section lists them and carries the change rules, including how to promote a private token to a setting.
- Live values are in `config/settings_data.json` under `current`. Changing a schema `default` only shows up on a theme that has never set that value; to change what the merchant sees, change `current`.

## Snippets

Snippets are utilities, not visual merchant-editable components.

- Use snippets for reused internal concerns: icons, meta tags, polyfills, drawers, overflow helpers, layout scaffolding.
- If something is a visual storefront element a merchant may want to edit, make it a block instead.
- Create a snippet when the utility is reused in 2+ places, or when it lifts a self-contained region out of a layout (head machinery, drawers, global script tags) so the layout reads as a skeleton. Otherwise inline it.
- Every snippet has a `{% doc %}` header with typed params and an `@example`.
- Pass body content with `{% capture %}` and a named `content:` param. Inside the snippet, render `{{ content }}`.

```liquid
{% capture drawer_content %}
  ...
{% endcapture %}

{% assign drawer_title = 'cart.title' | t %}
{% render 'drawer', id: 'cart-drawer', title: drawer_title, content: drawer_content %}
```

## Liquid parsing rules

- `{% block %}` and `{% render %}` tag arguments accept variables, literals, and property access, not filter chains. Assign a filtered value immediately before the call instead of writing `label: 'key' | t` or `url: route | append: '.js'`.
- A filter after a `t:` named argument receives the translated output, not that argument. Pre-format interpolated values before calling `t`, then pass the result as the named argument.
- Inside `{% liquid %}`, comments use bare `#` lines. Nested `{% comment %}` tags are parse errors.
- Liquid parses `{% ... %}` inside `<script>` elements and JavaScript comments. Rephrase comments containing Liquid syntax, or wrap literal examples in `{% raw %}`.

## Styling and tokens

### Utility-only styling

- Use stock Tailwind utilities directly in Liquid markup wherever possible. Avoid custom classes, utilities, or tokens when Tailwind already provides the treatment.
- Do not create custom component class names to recover component boundaries.
- Do not add component CSS files.
- Keep shared authored CSS centralized in `config/styles.css`; do not create alternate CSS entrypoints.
- Block-owned inline CSS: when a block needs CSS that utilities cannot express (layered gradients, SVG artwork selectors, pointer-driven custom properties), put it in that block's single `{% style %}` tag, placed before the block markup so it is parsed first. The tag renders where the block renders, so pages that never render the block never download that CSS and the global bundle stays limited to shared styling. Because the tag is emitted per instance, this is only for blocks that render at most once per page. Selectors are consumed only by that file, values come from global theme tokens, the tag contains no Liquid, and the PR documents the measured global-bundle savings. Shared utilities, variants, tokens, and cross-file selectors remain in `config/styles.css`. `{% stylesheet %}` is never used — it is a separate Shopify-managed CSS pipeline with its own concatenation, no Liquid, and no lint coverage — and the theme CSS linter fails on it.
- `@utility` is for generic primitives only. A custom utility must be a single-concern, component-agnostic primitive that Tailwind lacks (a browser reset like `number-reset`, a pseudo-element hook like `scrollbar-none`, a containment hint like `contain-paint`) that any block could reuse unchanged. Never package one component's visual treatment as a utility: a name that embeds a component (`hero-*`, `gift-card-*`), a body that reads like a component stylesheet (multi-layer gradients, artwork selectors, hover choreography), or a single consumer are each disqualifying. Express component styling with Tailwind utilities in markup; where that is impossible, use the owning block's `{% style %}` tag under the rules above instead of a new `@utility`. Review enforces this (`reviewing-theme-css`); there is no deterministic check.
- Do not use inline styles when a utility or token can express the value.
- `config/styles.css` uses `source(none)`, so Tailwind scans only its explicit `@source` paths. Keep class names complete and statically visible in scanned files, or safelist a finite set with `@source inline("...")`; never assemble utility names dynamically.
- Custom elements are inline by default. Add layout-participating custom-element tags to the `display: block` rule in `@layer base`; a block that owns a `{% style %}` tag may instead declare its element display there. Missing either treatment can collapse measurements such as `ResizeObserver` results to zero.
- Put element defaults in `@layer base`, never in unlayered CSS. Unlayered author rules outrank every layered Tailwind rule and can make utilities unable to override a default.

### Theme tokens

Most design tokens live in `config/styles.css` under Tailwind v4 `@theme`, which auto-generates utility classes; the settings-backed ones are re-emitted at `:root` by `snippets/theme-styles.liquid` and belong to the merchant (see `DESIGN.md` → Token API):

- `--color-*` → `bg-*`, `text-*`, `border-*`
- `--radius-*` → `rounded-*`
- `--spacing-*` → `p-*`, `px-*`, `gap-*`, `max-w-*`

Prefer token-derived utilities over arbitrary values:

| Do | Don't |
|----|-------|
| `border-border` | `border-[rgba(0,0,0,0.1)]` |
| `rounded-button` | `rounded-[14px]` |
| `hover:bg-surface-secondary` | `hover:bg-[rgba(0,0,0,0.03)]` |
| `p-input-y` | `p-[0.8rem]` |

Use Tailwind defaults for typography, spacing, weight, and line height. Add a theme token only for a shared brand value or merchant setting that stock utilities cannot express; repetition alone does not require a token. Canvas/Sidekick recompiles the generated utilities after the source changes.

### Color pairs

Each text token is chosen to read on one fill. Keep the two together, so the pair stays legible on any palette the merchant picks:

| Fill | Text on it |
|------|------------|
| `bg-surface`, `bg-surface-secondary` | `text-on-surface`, `text-on-surface-secondary`, `text-accent` |
| `bg-interactive` | `text-interactive-text` |
| `bg-warning` | `text-warning-text` |

- A text token is never the fill under copy. `bg-on-surface` looks like a dark panel on the default palette, turns light on a dark palette, and takes the copy on it with it. The same goes for `bg-on-surface-secondary` and `bg-interactive-text`. A faint tint with nothing on it, such as the gift card's shadow, is decoration, not a field.
- Never put a text token on another row's fill. `text-interactive-text` on `bg-surface`, or `text-on-surface` on `bg-interactive`, passes on the default palette and fails as soon as the merchant changes one of the two colors.
- A fill that is not in the table has no text token: `bg-accent`, the overlays (`bg-overlay`, `bg-overlay-strong`, `bg-overlay-subtle`), and the status fills `bg-success`, `bg-critical`, and `bg-info`. A palette text color on one of them fails when the merchant moves that color: `text-interactive-text` on `bg-overlay-strong` turns black when the merchant picks a light interactive color. Keep accent for small emphasis and focus rings (`DESIGN.md`), use the overlays to dim, and tint the surface for a status message (`bg-critical/10` under `text-on-surface`).
- Copy over an image sits on an overlay made from its own pair's fill: `from-interactive/90` under `text-interactive-text`. Then check the copy against the actual image.
- Opacity counts. An `opacity-*` utility or an `/alpha` color on copy mixes the field into the text and lowers its contrast: check the color it composites to against the thresholds in `DESIGN.md`.
- Buttons carry their own pairs. Use the `button` block, not the `button-*` color tokens by hand.

### DESIGN.md

`DESIGN.md` at the theme root is this shop's design contract. Read it before design or styling work.

- The marker-delimited theme-tokens section is a generated names-only index: contributing source files, custom properties (settings-backed ones annotated), and `@layer components` classes. Values are deliberately omitted — read them in the listed source files or Theme Settings. When you add, remove, or rename tokens or component classes, update the index in the same change; value-only changes never touch it.
- The markdown body is the authored brand layer: design position, brand direction, Do/Don't rules, and component recipes. Grow it by addition as merchant preferences appear. Ask the merchant before removing or changing a rule, and before rewriting an established brand direction.

### Compiled CSS

`assets/styles.min.css` is generated Tailwind output and is what the storefront loads. Never edit it by hand. Author changes in `config/styles.css`; Canvas/Sidekick recompiles and persists the generated asset after theme-source changes. Classic Edit Code does not invoke that compiler, so a source edit made only there can leave the generated asset stale. Edits that arrive from outside Canvas are not compiled either, so a Tailwind class that was never used before may have no effect until the next Canvas change.

## Text direction

The shop sells in English and Filipino. Still use logical utilities (`ms-`, `pe-`, `start-`, `text-start`) instead of left and right ones, and wrap prices and codes that sit inside a sentence in `<bdi>`.

## Motion and interaction feel

Interactions should feel physically responsive without animation dependencies.

- Use easing tokens: `--ease-ui` for snappy UI and `--ease-drawer` for drawers/modals. Never use bare `ease`.
- Add press feedback to interactive controls: `active:scale-[0.97]` or an appropriate scale.
- Prefer asymmetric timing: entrances around 300ms, exits around 200ms.
- Avoid instant DOM removals. Animate out with WAAPI or CSS transitions before removing; animate in with `@starting-style`; crossfade media swaps.
- Prefer interruptible CSS transitions and `@starting-style` over keyframes for UI state changes.
- Stagger grids with small delays, capped at roughly 8 items.
- Gate animation behind `motion-safe:` in markup and `matchMedia('(prefers-reduced-motion: reduce)')` in JS.

## JavaScript

### Component rules

- Use plain custom elements; one component per JS file.
- Register each component with `customElements.define()`.
- Do not introduce JavaScript frameworks, base component classes, refs systems, or declarative event frameworks.
- Scope all DOM reads and listener setup inside `connectedCallback()`.
- Cross-module theme imports use versioned `@theme/*` specifiers from the layout import map. Never use relative `./` or `../` imports between `assets/*.js` modules; relative resolution drops the importing asset's `?v=` cache key.
- Use `AbortController` for listeners or fetches that need cleanup/cancellation.
- Keep template-specific scripts with the templates that use them. Every template using a web component includes the relevant `<script type="module" src="{{ 'file.js' | asset_url }}"></script>`.
- Prefer native HTML/CSS when no DOM listener or command handling is needed.

### Commands

Button-driven interactions use `commandfor`/`command`:

```html
<s-cart id="cart">
  <button commandfor="cart" command="--remove" data-line-key="...">
    ...
  </button>
</s-cart>
```

- `commandfor` references the target element's `id`.
- Custom commands are prefixed with `--`.
- The target receives a `CommandEvent` with `.command` and `.source`.
- Only buttons use commands. `<select>`, `<input>`, and other non-button events use internal listeners in the component.

### Partial-backed updates

For server-backed UI changes, use `@shopify/partial-rendering` rather than introducing a client-side state framework.

Canonical flow:

1. Listen for a command or internal form/control event in `connectedCallback()`.
2. Read data from `event.source.dataset`, form data, or the component DOM.
3. Call Shopify endpoints through URLs derived from Liquid `routes.*` passed via `data-*` attributes.
4. Fetch updated partials with `partials.fetch()`.
5. Apply them with `partials.apply()`, preferably inside `document.startViewTransition()`.
6. Announce meaningful updates with `aria-live` regions.

Use the existing URL-param-driven live form component for forms that update URL params and refresh partials. Use a custom component for non-form interactions or API-backed commands.

## Partial rendering

Partials are inline regions inside templates/layouts:

```liquid
{% partial 'cart-items' %}
  {% for item in cart.items %}
    ...
  {% endfor %}
{% endpartial %}
```

They do not map to files.

- Treat partial names as contracts with JavaScript. If JS fetches `cart-items`, that inline partial name must remain stable.
- A single fetch can request multiple partials: `partials.fetch('cart-items', 'cart-count')`.
- Partials can be declared anywhere in templates/layouts, including captured snippet content.
- Partials can span template/layout boundaries; for example, a layout partial may be refreshed by JavaScript running on a template.
- Add short Liquid comments near non-obvious partial contracts when an agent might otherwise rename or remove them.

## Commerce contracts

- Every native checkout submitter inside `{% form 'cart', cart %}` uses `name="checkout"` (or passes `name: 'checkout'` to the button block). A bare submit button updates the cart instead of signaling checkout.
- Product add-to-cart forms keep `input[name="id"]` as the selected-variant source of truth and synchronize it whenever the variant changes.
- Related and complementary product regions use Shopify recommendations through `routes.product_recommendations_url` or `recommendations.products`, never an arbitrary collection slice.
- Buyer-visible prices use Shopify money filters. Raw numeric conversion is reserved for form values whose platform contract requires a number, such as price-range filter inputs.
- Quantity controls honor `quantity_rule.min`, `.max`, and `.increment`; variant changes resynchronize those values, and cart controls still allow removal to zero. Do not invent an arbitrary maximum when Shopify provides none.

## Translations

- Every user-facing string uses a literal translation key: `{{ 'section.component.label' | t }}`.
- Runtime UI keys live in `locales/en.default.json`; schema labels/options use `locales/en.default.schema.json` with `t:` references.
- Keep translation calls local to where copy is authored and interpolation data is in scope.
- Pass rendered strings or captured content into snippets/blocks, not translation keys.
- Avoid variable translation keys unless genuinely dynamic at runtime.
- Do not reuse the same key variable across multiple `| t` call sites unless those call sites are intentionally coupled.
- Supply interpolation kwargs at the translation call site.
- Do not change the interpolation contract of a shared key. If copy needs new kwargs, create a sibling key and update only the specific call site.
- Rich text translations use `_html` sibling keys. Do not convert a plain key into rich text in place, and do not pipe `_html` translations through `| escape`.

## Comments

Use Liquid comments, one or two lines, that say why and not what. Keep the ones already there: many mark contracts between a template and its script.

## Decision guide

| Question | Answer |
|----------|--------|
| Section? | Never. Inline page features in templates and wrap generic regions with `container`, or compose a bespoke region block that owns its own `<section>`. |
| Container wrap vs bespoke region block? | Generic layout region → wrap content in `container`. Merchant-swappable resource region → bespoke region block with equivalent background and padding settings. |
| JSON template? | Never. Code is the source of truth. |
| Block vs snippet? | Merchant-editable visual storefront element → block. Internal utility → snippet. |
| Block vs inline? | Anything a merchant may want to change — copy, media, resources, links → block, even when used once. Structural or decorative markup → write it directly in the template. |
| Where does this copy live? | Its own `text` block invoked by the template. Never markup written directly in the template, never a content param. |
| Where can blocks be composed? | Templates own page usages and each child's settings/arguments; layouts own global shell usages. Never invoke a block from `blocks/*.liquid`: a per-usage edit must not change another authored usage. |
| Merchant may swap this image, product, or collection? | A picker setting on the block that renders it. Never a hardcoded filename or handle. |
| Applying a brand color? | A palette utility (`bg-surface`, `text-accent`) — it tracks the merchant's palette. A block's color setting is their per-region override, and a raw hex belongs only inside that setting, never in markup. |
| Call to action? | The `button` block, with the `variant` that matches its look (**Buttons and links**). A standalone text link → `link` block. Never a hand-styled `<a>` or `<button>`. |
| Text color on a fill? | The text token paired with that fill (**Color pairs**). Never a text token as the fill under copy, and never a palette text color on an accent, overlay, or status fill. |
| Snippet vs inline? | Reused internal utility, or a self-contained region a layout composes → snippet. Otherwise inline. |
| New explicit block param? | Add only if the block acts on it. Otherwise use `attributes`. |
| Theme setting? | Global brand control → `config/settings_schema.json`. Per-component/context-specific control → block setting or code-level kwarg. |
| Web component vs native HTML? | Needs command handling, DOM listeners, or API-backed updates → web component. Otherwise native HTML/CSS. |
| Partial vs static markup? | JS or URL params need to refresh it → partial. Otherwise static. |
| Live form vs custom component? | Form controls drive URL params → existing live form component. Non-form interaction/API command → custom component. |
