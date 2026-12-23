<!-- design-tokens:generated:start -->

### Token and class sources

- `config/styles.css`
- `snippets/theme-styles.liquid`

### Custom properties

- `--color-surface` — settings-backed
- `--color-surface-secondary` — settings-backed
- `--color-on-surface` — settings-backed
- `--color-on-surface-secondary` — settings-backed
- `--color-border`
- `--color-accent` — settings-backed
- `--color-gilt` — settings-backed
- `--color-gilt-bright` — settings-backed
- `--color-gilt-line` — settings-backed
- `--color-deep` — settings-backed
- `--color-ivory` — settings-backed
- `--color-on-night` — settings-backed
- `--color-on-night-secondary` — settings-backed
- `--color-glow-sinag` — settings-backed
- `--color-glow-aninag` — settings-backed
- `--color-glow-tanglaw` — settings-backed
- `--scheme-night-bg`
- `--scheme-night-fg`
- `--color-interactive` — settings-backed
- `--color-interactive-text` — settings-backed
- `--color-button-primary` — settings-backed
- `--color-button-primary-text` — settings-backed
- `--color-button-secondary`
- `--color-button-secondary-text`
- `--color-button-outline-border` — settings-backed
- `--color-button-outline-text` — settings-backed
- `--color-sale`
- `--color-compare`
- `--color-success`
- `--color-warning`
- `--color-warning-text`
- `--color-critical`
- `--color-info`
- `--color-overlay`
- `--color-overlay-strong`
- `--color-overlay-subtle`
- `--radius-sm`
- `--radius`
- `--radius-lg`
- `--radius-button` — settings-backed
- `--radius-card` — settings-backed
- `--radius-input` — settings-backed
- `--font-body` — settings-backed
- `--font-heading` — settings-backed
- `--ease-ui`
- `--ease-drawer`
- `--default-transition-timing-function`
- `--spacing-page`
- `--spacing-margin`
- `--spacing-touch-target`
- `--spacing-dialog-max-height`
- `--spacing-hero`
- `--spacing-drawer-width`
- `--spacing-notification-width`
- `--shadow`
- `--shadow-lg`
- `--shadow-xl`
- `--aspect-landscape`
- `--safe-area-inset-top`
- `--safe-area-inset-right`
- `--safe-area-inset-bottom`
- `--safe-area-inset-left`
- `--safe-area-inset-inline`
- `--safe-area-inset-inline-start`
- `--safe-area-inset-inline-end`

### Component classes (`@layer components`)

- `placeholder-texture`
- `swatch-sm`
- `swatch-md`
- `swatch-lg`
- `button-primary`
- `button-secondary`
- `button-outline`
- `button-ghost`
- `button-surface`
- `quantity-selector-outlined`
- `quantity-selector-filled`
- `richtext`
- `overlay-panel`
- `remove-icon-top`
- `remove-icon-bottom`
- `stagger-fade-in`
- `nav-has-dropdown`
- `nav-dropdown`
- `nav-dropdown-mega`
- `nav-disclosure`
- `nav-disclosure-icon`
- `nav-dropdown-inner`
- `nav-dropdown-group`
- `nav-dropdown-item`
- `nav-dropdown-row`
- `nav-dropdown-disclosure`
- `nav-dropdown-submenu`
- `nav-submenu-inner`

<!-- design-tokens:generated:end -->

# DESIGN.md for Marahuyo Studio (Nocturnal Gallery)

This document is the design contract for this shop. AI agents read this file before design work and keep it current as the brand evolves. Agents are the audience. Optimize edits for machine reading, not human prose.

Two layers with different owners:

- **Generated tokens (marked section above):** A names-only index of what this theme adds on top of Tailwind — contributing source files, custom properties (settings-backed ones annotated), and component classes. Values are deliberately omitted; read them in the source files or Theme Settings. The index never repeats Tailwind’s built-in vocabulary; when a Tailwind-default name appears (`--radius-lg`, `--shadow-xl`), the theme re-declares it and owns its value — never assume the stock Tailwind value for an indexed name. The index must be kept in sync when tokens or classes are added, removed, or renamed, either manually by the Canvas Agent or programmatically via `pnpm run design:generate`.
- **Body:** Brand direction, rationale, Do/Don’t rules, component recipes, meaning and sensibilities. Agents write and grow this layer with the merchant.

## Current design position

Marahuyo Nocturnal Gallery (set Dec 2026 with the merchant). Supersedes the brandless substrate.

- Alternating surfaces: deep Kamagong espresso "gallery" regions (`bg-interactive text-interactive-text`) trade off with warm cream "tabletop" regions (`bg-surface`, `bg-surface-secondary`). A page reads dark → light → dark like walking through a lit gallery at night.
- Muted gold is punctuation: `--color-gilt` (#C5A059) for hairline rules and small labels on espresso only; `accent` (#86652A, darkened gold) for focus rings and small emphasis on cream.
- Arched frames: hero-adjacent product imagery sits in arch-topped frames (`rounded-t-full` on a portrait image wrapper) echoing a lamp's glow and a window at home.
- Pill buttons (Buttons radius = pill), softly rounded cards (0.5rem).
- Editorial serif headings (Cormorant) at display scale, quiet sans body (Plus Jakarta Sans).

## Brand direction

- **Brand image:** Marahuyo Studio is where a family's memories get a home that glows. "Bawat alaala, may tahanan."
- **Audience:** Filipinos gifting milestones (anniversaries, debuts, graduations, remembrance, OFW families), buying a ₱699–₱1,499 keepsake that must feel heirloom, not novelty.
- **Direction:** Luxury editorial restraint warmed by Filipino artisanal craft. Big serif type, slow spacing, warm golden-light photography against espresso darkness. Avoids pastel novelty-gift energy, stickers, confetti, cold white product-on-white grids.
- **Feelings → consequences:**
  - Warmth → espresso and cream world, golden-hour lamp photography, cream text instead of pure white.
  - Heirloom craft → hand-made studio story, tool/bench imagery, wood and engraving detail.
  - Trust → promises from the merchant's business summary only: free nationwide shipping built into price, privacy-first photo/video deletion after fulfillment, Next-Order QR Voucher (MARAHUYO99) in every package. No 24-hour proof, reviews, ratings, or social links unless the merchant supplies them.
  - Intimacy → arched frames, generous whitespace, one idea per region.
  - Celebration → the unboxing ritual (Liham ng Alaala letter, keepsake box, voucher) gets its own region.

## Colors

| Name | Value | Token | Role |
|---|---|---|---|
| Warm Cream | #F8F4EE | `surface` (setting) | Page and tabletop regions |
| Kamagong Espresso | #2B1E16 | `on_surface` + `interactive` (settings) | Text on cream; gallery region fill; primary buttons |
| Linen | #EFE5D6 | `surface_2` (setting) | Recessed cream regions, cards |
| Antique Gold (dark) | #86652A | `accent` (setting) | Focus ring, small emphasis on cream (4.6:1) |
| Muted Gold | #C5A059 | `--color-gilt` (private) | Hairlines, small labels on espresso only (6.5:1) |
| Umber | #6A5444 | `--color-on-surface-secondary` | Secondary text on cream |
| Sand line | #DDCFBA | `--color-border` | Hairline borders on cream |
| Interactive text | = surface cream | `--color-interactive-text` | Chosen in theme-styles when cream clears 4.5:1 on interactive |

Overlays are espresso-tinted (`rgb(24 16 11 / …)`), never neutral black.

## Typography

- Display/headings: Cormorant (`cormorant_n5`), fallback serif stack. Regular weight, tight leading (`leading-[1.02]` on hero, `leading-tight` elsewhere), sentence case, `text-balance`.
- Body: Plus Jakarta Sans (`plus_jakarta_sans_n4`), 16–18px, `leading-relaxed`, measure ≤ 60ch.
- Labels: overline block (uppercase, tracking-wider, 12px) used sparingly, only where it carries information (promise names, product family).
- No italics except a single editorial accent if a future brief asks.

## Spacing and composition

- Page max width `max-w-page` (80rem) with `px-margin`; regions use `py-24` desktop / `py-16` mobile rhythm.
- Gaps: 6 / 10 / 16 spacing steps. One idea per region; asymmetric 7/5 splits preferred over 50/50.
- Radius: buttons pill, cards 0.5rem, arch frames `rounded-t-full`.
- Shadows only on overlays/dialogs; depth comes from light and the dark/light alternation.

## Components

- Primary button: `button-primary` (espresso fill, cream label, pill) on cream; on espresso use `button-surface` (cream fill, espresso label). Size `h-12 px-7 text-sm`.
- Secondary button: `button-outline` on cream; on espresso/images an outline with cream border via the `text-interactive-text border-current` treatment.
- Product card: arch-free 4:5 image in `rounded-card`, serif title, price in body sans; linen `bg-surface-secondary` image well.
- Header: cream bar, espresso text, sand hairline bottom border, sticky.
- Footer: espresso gallery region; large serif tagline, gilt hairline, promise line, menu, policies.
- Inputs: rounded 0.5rem, sand border.

## Dos and Don'ts

- Do alternate espresso and cream regions down the homepage; never stack two espresso regions.
- Do keep gold as hairlines/labels; never a gold fill under text.
- Do photograph lamps lit, in warm low light.
- Don't use pastel or neon imagery, playful stickers, confetti, or tilted images.
- Don't use pure white text on espresso; use `text-interactive-text` (cream).
- Don't add eyebrow text above every heading.

## Motion philosophy

Slow light, quick hands. Content regions may fade in gently (`stagger-fade-in`, ≤8 items); controls get `active:scale-[0.97]` press feedback with `--ease-ui`. No parallax, no autoplay carousels. Everything gated behind `motion-safe:`.

## Styling system

> Architecture facts, not brand choices. These hold on every surface that edits this theme.

Tailwind CSS v4 is first-class here — in the theme and in the Canvas editor architecture that compiles it:

- Shared styling is Tailwind utility classes written directly in Liquid markup. `config/styles.css` is the single global authored stylesheet (`@import "tailwindcss" source(none)` plus explicit `@source` scans of `assets/*.js`, `blocks/`, `snippets/`, `templates/`, and `layout/`). CSS that utilities cannot express stays with its owning block in an inline `{% style %}` tag; the tag renders with the block, so those rules ship only on pages that render it, which is why the block must render at most once per page. `{% stylesheet %}` is never used.
- The full default Tailwind vocabulary — utilities, responsive prefixes, state variants, arbitrary properties — is available and is the default styling tool. Reach for standard Tailwind classes first; this file deliberately does not enumerate them.
- Use Tailwind's canonical candidate forms and shorthands. `tailwindcss canonicalize` can explain improvements, but its sorted output is not a formatting target. Preserve existing class order and Liquid interpolation boundaries when applying its recommendations.
- A Tailwind JIT compile runs on change: when theme source (`.liquid`, `assets/*.js`, `config/styles.css`) changes in the Canvas editor, Canvas/Sidekick recompiles the stylesheet, so any statically visible class in scanned sources ships in production CSS without manual registration.
- `@theme` tokens extend that vocabulary with token-derived utilities (`bg-surface`, `text-on-surface`, `rounded-button`, `ease-ui`). Prefer these over arbitrary values whenever a token exists.

## Token API

The design system has two token surfaces with different change mechanisms:

- **Public (settings-backed):** every custom property annotated “settings-backed” in the generated index. Theme Settings (`config/settings_schema.json`) drive these through the runtime bridge (`snippets/theme-styles.liquid`); the bridge renders after the compiled stylesheet, so the bridge value always wins. Change these through Theme Settings so the merchant sees and owns the choice; a competing value written in CSS is overridden at runtime.
- **Private (build-time):** every unannotated custom property in the index (spacing, shadows, easing, overlays, semantic colors, fixed radii). Change their initial values in `config/styles.css`.

Compiler and editing-surface constraints:

- `config/styles.css` is the global authored source of truth. Canvas/Sidekick compiles it after theme-source changes and persists generated `assets/styles.min.css`, which the storefront loads. Edit the source; never edit the generated asset. Block-owned selectors stay co-located in their block's single `{% style %}` tag so unrelated pages never load them.
- Change public tokens through Theme Settings and private tokens in `config/styles.css`. New `@theme` tokens and statically discoverable utility classes become available when Canvas/Sidekick recompiles the source.
- Classic Edit Code does not itself invoke the compiler. A source edit made only through that surface can leave the generated asset stale; use a compiler-backed workflow rather than editing `assets/styles.min.css`.

Promoting a private token to a setting (making it public):

1. Add the setting to `config/settings_schema.json` (respect the theme-settings cap in `AGENTS.md`).
2. Emit the property from the `:root` block in `snippets/theme-styles.liquid`, converting the setting value as needed.
3. Keep the schema default and the CSS initial value identical; in the theme repository, `spec:audit` fails when they diverge.
4. Update the generated token index — the property gains the settings-backed annotation.

## Hard constraints

> These hold regardless of brand direction. `AGENTS.md` carries the full rules.

1. **Use the theme’s real token names only.** The generated tokens section is the entire theme-token vocabulary; standard Tailwind utilities are fair game where no token applies. Never invent parallel token names, and never write raw palette values where a token exists.
2. **Change brand-wide values through the token API** (see above) — Theme Settings for public tokens, CSS token values for private ones, honoring the live-shop constraints — never by scattering arbitrary values through markup.
3. **Utility candidates must be statically visible.** Tailwind compiles with `source(none)`; use complete class names in scanned markup, schema values, literal mappings, or embedded LiquidDoc examples. Standalone Markdown is outside the scan. Select whole classes rather than assembling fragments; documented external presets use explicit layered base CSS instead of duplicate safelists.
4. **Canonicalize candidates, not class-list formatting.** Prefer canonical utilities over redundant, deprecated, or unnecessarily arbitrary equivalents. Keep the source order stable and apply only semantic canonicalizer recommendations, especially around Liquid output and control-flow tags.
5. **Contrast is non-negotiable:** 4.5:1 for body text, 3:1 for large text, and 3:1 for visual cues required to identify controls or states; adjust lightness until it passes while keeping the hue. The initial “Base Theme” may contain exceptions; whether debt or intentional, do not repeat or worsen them.
6. **Motion uses the easing tokens** and is gated behind `motion-safe:`; never bare `ease`.
7. **Commerce contracts stay intact:** Shopify money filters for prices, translation keys for user-facing strings, quantity rules, and checkout submitter names.

## Do / Don’t

> Grows by addition as merchant preferences appear. One line per rule with the token or value inline. Ask the merchant before removing or changing a rule.

### Do

- Use “background surface” + “text on surface” tokens for content regions and a “background surface secondary” token for recessed regions.
- Use a “color accent” token as punctuation (focus, small emphasis), never as a large surface.
- Use stock Tailwind utilities in templates and blocks. Typography sizes belong to the Heading/Text size selectors; font families still follow merchant settings. Avoid custom classes and tokens when Tailwind supplies the treatment.
- Typography blocks default to `text-pretty`. Use regular heading weight and Tailwind default line heights; reserve overrides for an intentional call-site treatment.
- Verify collection-card text against the actual image when choosing an “overlay”, and recheck every non-white overlay after changing the interactive palette. A “dark overlay” default is not a contrast guarantee.

### Don’t

- Don’t use arbitrary values (`bg-[#...]`, `rounded-[Npx]`) where a token utility exists.
- Don’t add hover zoom transforms to product, resource, or collection card imagery; the product page gallery’s subtle `motion-safe` hover zoom is the sanctioned exception.
- Don’t introduce fonts outside the two theme font settings.

## Component recipes

> How tokens combine for this shop’s components. Update a recipe when a component is restyled; add one when a new pattern is installed.

### Night scheme (`scheme-night` utility)

Wrap an espresso region whose children include forms, pickers, or palette-driven blocks in `scheme-night`. It captures the palette on the wrapper, then re-points children's surface/on-surface/border/accent/interactive/button tokens: cream text, gilt primary buttons with espresso labels, gilt focus rings. Used by the Silahis product top and the add-ons promo card. Simple espresso bands with only text can keep `bg-interactive text-interactive-text`.

### Page templates

- `product.silahis`: night-scheme gallery + buy column with glow swatches (fixed LED colours, the only sanctioned raw hex in markup), then cream "Make it truly yours".
- `product.gunita`: cream tabletop, tagline in accent serif, six print-style frames on linen, WebAR + privacy pair.
- `collection.add-ons`: cream grid, accent top rule on each card, night-scheme promo card framed in gilt.
- `page.story`: espresso hero → cream craft → espresso promises → cream FAQ (`details` accordion) → espresso closing.

### Standalone text link

Use the public `link` block for ordinary standalone navigation. Keep links underlined with on-surface text, a secondary on-surface hover color, the accent focus outline, a 44px minimum block-axis target, and `active:scale-[0.97]` press feedback. Do not substitute it for command/form buttons, card overlays, menu links, or platform-owned links.

### Gift-card artwork

The standalone gift-card page is the sanctioned exception to the brandless substrate's no-ornament rule. Its single code-owned Plain material may use a token-derived gradient face, edge and glint highlights, a restrained card shadow, and a static dimensional tilt pose, with pointer-following motion and a hover lift only for fine pointers when motion is allowed. Keep identity, value, message, and metadata fully readable without motion. Do not reuse this decorative treatment on product or resource cards.

### Password invitation

Use one split-screen launch composition: editorial media and caption beside a restrained brand/message panel, with password entry as the primary action and opening updates as the quieter secondary action. Resolve media from the existing image block so a merchant-selected image wins over Brand cover art and the first-product fallback; when no image resolves, remove the media panel rather than leaving a vacant split. Keep both real Shopify forms in separate native dialogs, preserve a no-JavaScript password path, and never introduce alternate password designs or controls that select between them.

## Maintaining this file

- **Update** the generated token index when custom properties or `@layer components` classes are added, removed, or renamed; value-only changes never touch it. In the theme repository, `pnpm run design:generate` syncs the marked section; without that tooling, mirror the name changes manually.
- **Grow** the authored layer when global styles change or merchant preferences emerge. Record new dislikes as Don’t rules immediately.
- **Guard:** An out-of-date `DESIGN.md` is worse than none. If the generated tokens section and the theme source disagree, the source is right — update before designing.

## Homepage (Dec 2026 mockup rebuild)

- Announcement bar: espresso, cream uppercase micro-text, tracked 0.18em. Header: `scheme-night` espresso bar with `border-gilt/60` hairline; sunburst + MARAHUYO/STUDIO wordmark shows until a Brand logo exists.
- Hero: `scheme-night`, 55/45 grid, gilt eyebrow, Cormorant 58px headline with the merchant-approved italic gilt accent ("may tahanan."), gilt primary pill + gilt-bordered outline pill, arched image in a gilt-bordered arch. Trust bar sits inside the hero under a `border-gilt/50` rule.
- Showcase: cream region, centered header, two 20px (`rounded-[1.25rem]`) cards: night card (Silahis) and linen card with gilt border (Gunita).
- Craft strip: cream, `border-y border-gilt/70`, italic accent numerals. On cream, "gold" text uses `text-accent` (#86652A) for contrast; `text-gilt` stays on espresso only.

## Global foundation (Batch 1, Dec 2026)

- Theme settings > Marahuyo brand owns: Deep Kamagong #1F150F (`bg-deep`), Ivory card #FBF8F3 (`bg-ivory`), Antique gold #C8A252 (`text-gilt`, `border-gilt`), hover gold #E5C170 (`text-gilt-bright`), hairline strength (`border-gilt-line`), Warm Umber body on light (`text-on-surface-secondary`), dark-surface heading/body (`text-on-night`, `text-on-night-secondary`), lamp glows (`*-glow-sinag|aninag|tanglaw`), filigree toggle/size/opacity. Palette: surface #F8F4EE, surface_2 parchment #EFE8DC, on_surface/interactive #2B1E16.
- Headings: -0.01em tracking everywhere, h1/h2 leading 1.14; extra heading weights 400/600 + italics and body 500/600 load from the font settings. Prices (`data-price`) are tabular, weight 600.
- Filigree: `snippets/marahuyo-filigree.liquid` (show/size/opacity/inset params, defaults from settings); `filigree-corners` delegates to it.
- Announcement bar: `bg-deep`, 34px, three promise text blocks with gold dots (mobile shows the first). Header: `scheme-night`, 64/76px, `border-gilt/25`, edge filigree, logo block with emblem picker (sunburst fallback) + stacked wordmark text blocks; nav tabs cream → `gilt-bright` hover, 2px gilt bar on `aria-current`; icons 1.5 stroke, gold hover, gold cart badge with espresso bold count.
- Eyebrow gold #C8A252 is only legible on espresso; on cream keep `text-accent` (#86652A).
- Copy source of truth (Dec 2026): MARAHUYO_SUMMARY.docx in Files. Only state facts from it (editions Simula ₱1,199/₱1,499 and Hiraya ₱1,499/₱1,899; Gunita Standard ₱699/₱899 and Large ₱899/₱1,149; 7 add-ons; engraving options; Daet fulfillment with owner anonymity). Homepage Screen 6 is now "Finishing Touches" (add-ons + voucher), replacing testimonials.

## Dec 12 2026 additions

- Header is two-tier: row 1 = search + contact (start), centred logo, localization/account/cart (end); row 2 (md+) = overline-style nav rail with gilt diamonds between tabs (`::before` on each link after the first). A one-level submenu renders as the `nav-dropdown-mega` image-tile panel (arched tiles, `bg-deep`, gilt border).
- Lamp glow previews use `snippets/mh-glow-layers.liquid`: a `mix-blend-mode: color` tint masked above the wooden base line plus a bloom, and a soft-light spill on the base's top edge. Never filter the whole lamp photo; the wood keeps its colour. Pass `base_line` per photo.
- All collections page: espresso hero with arched photo → two heirloom feature rows (Silahis night card, Gunita linen card) → arched collection cards on linen → product grid where the two hero products span two columns.
- Account pages live at `/?view=orders` and `/?view=profile` (`templates/index.orders|profile.liquid`), linked from the `storefront-account-menu`. Edits still save in Shopify customer accounts.
- Gift card: `product.gift-card` (espresso card artwork + amount picker + recipient fields) and a branded band on `gift_card`.
