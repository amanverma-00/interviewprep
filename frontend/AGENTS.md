# Frontend design and implementation guide

These rules apply to every file under `frontend/`. Follow them before adding or changing UI code.

## Required workflow

1. Read the brief before writing code. State a one-line design read that names the page type, audience, visual language and design family.
2. Use Taste's `design-taste-frontend` workflow for new pages and redesigns. Set `DESIGN_VARIANCE`, `MOTION_INTENSITY` and `VISUAL_DENSITY` from the brief. Do not fall back to a centered hero, generic glass cards, purple gradients or endless motion without a reason.
3. Use `awesome-design-skills` when a visual style is needed. Pick one style and read both its `SKILL.md` and `DESIGN.md` before implementing. Keep the chosen style consistent across the page.
4. Apply Unslop to every visible string. Prefer plain, specific copy with an active voice. Remove filler, hype, generic claims, AI vocabulary, decorative emojis, em dashes and unnecessary colons.
5. Before handoff, run the Vercel `web-design-guidelines` review against the changed files. Fix findings that apply to this project, then report any remaining warning.

## Visual system

- Keep one temperature for all grays on a page. Use one accent color and reuse it for links, selected states and status colors.
- Use at most five font sizes per page. Do not use thin text for small labels.
- Use fewer alignment lines. A rule or divider must explain a grouping. Remove stray lines.
- Use an asymmetric or left-aligned composition when the brief supports it. Use cards only when elevation communicates hierarchy.
- Use eased gradients when a gradient is necessary. Never create a hard band where a gradient meets the page.
- Tint shadows toward the background or accent. Avoid un-tinted black smudges.
- Let selected highlights extend beyond the text when that improves the selected row's visual connection.
- Keep quote marks outside quoted text with `hanging-punctuation` where supported.

## Interaction and motion

- Keep animations smooth at 24 fps or above. Animate `transform` and `opacity` where possible, and avoid layout-triggering animation.
- Respect `prefers-reduced-motion`. Provide a usable static state.
- Never use `transition: all`. List the properties that change.
- Make motion interruptible and give autoplay loops a pause or stop control.
- Keep button labels on one line with `white-space: nowrap`.
- Preserve visible `:focus-visible` rings. Never remove a focus indicator without an equally clear replacement.
- Use semantic controls. Use `<button>` for actions and `<a>` or React Router `<Link>` for navigation.
- Give icon-only buttons an `aria-label` and hide decorative icons from assistive technology.

## Responsive and content rules

- Use `min-height: 100svh` or `100dvh` for full-height sections. Do not use `100vh` for mobile full-screen layouts.
- Test at 320px, 390px, 768px, 1024px and 1440px. Nothing may scroll sideways.
- Handle long text and identifiers with `min-width: 0`, `overflow-wrap`, truncation or line clamping. Truncate filenames in the middle so the version and extension remain visible.
- Use slashed-zero numerals for codes, IDs and other ambiguous identifiers with `font-variant-numeric: slashed-zero`.
- Show urgency in words and supporting text, not with color alone.
- Keep overlapping avatars, cards and media in one fading group so elements do not show through while fading.
- Prevent image-swap flashes. Reserve image dimensions and use stable placeholders or crossfades.

## Accessibility, forms and metadata

- Use semantic heading order and include a skip link on pages with a main navigation.
- Give every form control a label, meaningful `name`, correct `type`, and useful `autocomplete` value. Do not block paste.
- Put validation beside the relevant field and expose asynchronous messages with `aria-live="polite"`.
- Keep touch targets usable and add `touch-action: manipulation` to interactive controls where appropriate.
- Give images explicit `width` and `height`. Lazy-load below-fold images and provide useful `alt` text, or `alt=""` for decorative media.
- Add a real document title, description, Open Graph title and description, preview image and matching `theme-color` metadata for public pages.
- Set `color-scheme: dark` on dark pages and make native selects readable in dark mode.
- Use `Intl.DateTimeFormat` and `Intl.NumberFormat` for dates, times and numbers.

## Project constraints

- This frontend uses React, TypeScript, Vite and plain CSS. Check `frontend/package.json` before importing a dependency.
- Reuse the existing design tokens and components before adding new ones. Keep page-specific rules in the page stylesheet.
- Do not change backend behavior, API contracts or authentication flows during a visual task unless the request explicitly includes it.
- Keep visible copy in the product voice. Do not add claims about users, customers or results unless the repository already proves them.
