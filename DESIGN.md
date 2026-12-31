<!-- design-tokens:generated:start -->

### Token and class sources

- `config/styles.css`
- `snippets/theme-styles.liquid`

### Custom properties

- `--animate-bahaghari`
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
- `--color-header`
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
- `--color-button-primary-hover`
- `--color-button-primary-hover-text`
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

# DESIGN.md for Marahuyo

The design contract for this shop, as the live theme stands on December 28, 2026. Read it before design work and keep it current. Where to find files is in `AGENTS.md`.

- **Generated tokens (marked section above):** names only. Read the values in the listed source files or in Theme settings. Keep the list in sync when tokens or classes are added, removed or renamed.
- **Body:** brand direction, rules and recipes. Add to it as the merchant's preferences appear.

## Design position

A lit gallery at night. Dark Kamagong espresso regions trade places with warm cream ones, and gold is the light that leads the eye to one action. Big, quiet serif headings, slow spacing, warm photographs of real-looking homes.

- **Brand:** Marahuyo, memories kept in a home that glows. "Bawat alaala, may tahanan."
- **For:** Filipinos giving a personal gift for an anniversary, debut, graduation, remembrance or a family member abroad. It should feel like an heirloom, not a novelty.
- **Avoid:** pastel gift-shop energy, stickers, confetti, neon, tilted photos, cold white product grids.
- **Trust** comes from facts the merchant gave: made to order, remake or refund rules, privacy of photos. Never from invented reviews, ratings, counters or urgency.

## Colors

Change these in Theme settings, not in markup.

| Name | Value | Token | Use |
|---|---|---|---|
| Warm cream | #F5EFE6 | `surface` | Page and light regions |
| Parchment | #EFE7DA | `surface-secondary` | Cards and recessed areas on cream |
| Kamagong espresso | #2C1E16 | `on-surface`, `accent`, `deep` | Text on cream, small emphasis, focus ring, dark regions |
| Ginto gold | #C9963B | `gilt`, `interactive` | Main buttons, hairlines, small labels on espresso |
| Warm umber | #5C4A3E | `on-surface-secondary` | Body text on cream |
| Soft cream | #D8CFC2 | `on-night-secondary` | Body text on espresso |

Contrast, already measured:

- Gold text belongs on espresso only (6.1:1). On cream it is 2.3:1 and can't be read, so use `text-accent` (espresso) for small labels there.
- Text on a gold button is black on cream regions and espresso inside `scheme-night`. Never cream or white on gold (2.3:1).
- Cream on espresso is 14:1. Use cream, never pure white.
- The lamp glow colors (`glow-sinag`, `glow-aninag`, `glow-tanglaw`) are for lamp previews only.

## Type

- **Headings:** Cormorant Garamond, loaded from the theme's own files. Regular weight, sentence case, tight lines, balanced wrapping.
- **Body and labels:** Plus Jakarta Sans, 16px or larger for reading text, about 60 characters a line.
- **Small uppercase labels:** sparingly, only where they carry information. Not above every heading.
- **Italic serif:** for a short tagline, one per region.
- Prices use tabular figures. No third font.

## Layout

- Width `max-w-page` with `px-margin`. Roomy vertical space, one idea per region.
- Buttons are pills. Cards have small rounded corners. Hero and world photos may sit in an arched frame.
- Alternate dark and light regions. Don't stack two dark ones.
- Design for a phone first: a 360px screen must never scroll sideways, and every control is at least 44px tall.
- The promise strip stays pinned at the bottom of the home page, so keep the last line of any region clear of it.

## Parts

- **Main button:** `button-primary`, gold pill. One main action per region.
- **Second button:** `button-outline`, or a text `link`.
- **Dark region:** wrap it in the `scheme-night` utility. It flips text, borders, buttons and focus rings for everything inside, so blocks need no colors of their own.
- **Product card:** `snippets/mh-catalog.liquid`. Photo first, serif title, live price, crossed-out price only when Shopify has a compare-at price.
- **Edition colors and names:** Diwa, Tala, Hiraya, always in that order.
- **Header:** espresso glass bar with the centered logo, and the tab row below it with a gold line on the current tab.
- **Footer:** espresso, logo, tagline, Baybayin mark, four link columns.
- **Help, gift set, Valentine's and tracking pages:** bands styled by `assets/mh-pages.css` (`mhx-` classes) and `assets/marahuyo-product-unified.css` (`mh-band`).
- **Decoration:** filigree corners and the sunburst already carry the brand. Don't add new ornaments.

## Photos

- Warm, low light. Lamps are shown lit. The wood keeps its real color; only the acrylic and the air around it take the glow.
- Never swap in stock faces or a photo of a real customer. Use files the merchant has in Content > Files.
- Every photo needs a plain description, unless the words beside it already say it.

## Motion

Slow light, quick hands. Regions may fade in gently, and controls press down slightly with `--ease-ui`. Keep everything behind `motion-safe:`. No parallax, and nothing new that moves by itself; the home slider and the review slider are enough.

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
5. **Contrast is non-negotiable:** 4.5:1 for body text, 3:1 for large text, and 3:1 for visual cues required to identify controls or states; adjust lightness until it passes while keeping the hue. Some older parts break this; do not repeat or worsen them.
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

### Standalone text link

Use the public `link` block for ordinary standalone navigation. Keep links underlined with on-surface text, a secondary on-surface hover color, the accent focus outline, a 44px minimum block-axis target, and `active:scale-[0.97]` press feedback. Do not substitute it for command/form buttons, card overlays, menu links, or platform-owned links.

### Gift-card artwork

The standalone gift-card page is the sanctioned exception to the rule against new ornaments. Its single code-owned Plain material may use a token-derived gradient face, edge and glint highlights, a restrained card shadow, and a static dimensional tilt pose, with pointer-following motion and a hover lift only for fine pointers when motion is allowed. Keep identity, value, message, and metadata fully readable without motion. Do not reuse this decorative treatment on product or resource cards.

### Password invitation

Use one split-screen launch composition: editorial media and caption beside a restrained brand/message panel, with password entry as the primary action and opening updates as the quieter secondary action. Resolve media from the existing image block so a merchant-selected image wins over Brand cover art and the first-product fallback; when no image resolves, remove the media panel rather than leaving a vacant split. Keep both real Shopify forms in separate native dialogs, preserve a no-JavaScript password path, and never introduce alternate password designs or controls that select between them.

## Maintaining this file

- **Update** the generated token index when custom properties or `@layer components` classes are added, removed, or renamed; value-only changes never touch it. In the theme repository, `pnpm run design:generate` syncs the marked section; without that tooling, mirror the name changes manually.
- **Grow** the authored layer when global styles change or merchant preferences emerge. Record new dislikes as Don’t rules immediately.
- **Guard:** An out-of-date `DESIGN.md` is worse than none. If the generated tokens section and the theme source disagree, the source is right — update before designing.
