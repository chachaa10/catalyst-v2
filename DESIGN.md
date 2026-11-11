# LCC Campus Blue

Design system for the Catalyst Internship Portal at La Concepcion College. The source is the campus facade in `apps/web/static/lcc-campus.jpg`. The building supplies the palette and the arch motif. The interface must feel like a school record system, not a startup product.

## Principles

1. Daylight clarity. The page is bright, calm, and legible at midday.
2. Institutional weight. Cobalt and white carry authority. Terracotta carries warmth.
3. One arch. The arch is the signature. Use it once per view, not as a pattern.
4. Record first. The form and the record chain are the content. Decoration stays quiet.
5. No invented brand. Use the LCC wordmark and the real campus photo. Do not draw a fake seal.

## Palette

| Token | Hex | Use |
| --- | --- | --- |
| `--lcc-cobalt` | `#2D8FE0` | Primary actions, active states, focus rings |
| `--lcc-cobalt-deep` | `#145A96` | Headings, pressed states, links on chalk |
| `--lcc-cobalt-soft` | `#DCEBF8` | Selected rows, quiet highlights |
| `--lcc-terracotta` | `#C96F45` | Accent, student hint, small rules |
| `--lcc-terracotta-soft` | `#F3D8C8` | Warm surface, tags |
| `--lcc-chalk` | `#F6F2E9` | Page ground |
| `--lcc-paper` | `#FFFCF5` | Form surface, cards |
| `--lcc-ink` | `#1B2428` | Primary text |
| `--lcc-stone` | `#6B7673` | Secondary text, borders |
| `--lcc-line` | `#D8D2C4` | Dividers, input borders |
| `--lcc-error` | `#A33A2B` | Errors and destructive actions |
| `--lcc-success` | `#2F6B4F` | Success and approval |

Use white `#FFFFFF` for arch outlines and column forms. Use the dark brown `#39342D` only for the photo frame shadow and the wooden door reference.

## Typography

Use Libre Franklin for display, body, and labels. It is a civic grotesque with a school-record tone. The font is self-hosted from `apps/web/static/fonts/libre-franklin-latin.woff2`. The file is a variable Latin subset.

| Role       | Size            | Weight | Line height | Tracking |
| ---------- | --------------- | ------ | ----------- | -------- |
| Display    | 56px / 3.5rem   | 700    | 1.02        | -0.03em  |
| H1         | 40px / 2.5rem   | 700    | 1.08        | -0.02em  |
| H2         | 28px / 1.75rem  | 600    | 1.15        | -0.01em  |
| Body large | 18px / 1.125rem | 400    | 1.55        | 0        |
| Body       | 16px / 1rem     | 400    | 1.5         | 0        |
| Label      | 14px / 0.875rem | 600    | 1.2         | 0.01em   |
| Caption    | 12px / 0.75rem  | 500    | 1.3         | 0.02em   |

Do not use all caps for sentences. Use a small caps label for a field group or a table header. Do not use a tiny uppercase kicker above a heading.

## Shape and space

- Radius: 12px for cards, panels, and inputs. 8px for buttons. 999px only for a status dot or an avatar.
- Border: 1px `--lcc-line` on paper. 1px `rgba(255,255,255,0.24)` on cobalt.
- Shadow: `0 24px 60px -32px rgba(27, 36, 40, 0.35)`. Use one shadow per view.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Content width: 1180px. Form column: 420px. Auth panel padding: 48px desktop, 24px mobile.
- The arch: a top-rounded form, radius `999px 999px 12px 12px` or a `border-radius: 50% 50% 0 0` frame. Use it for the campus photo or one hero panel. Do not repeat it as a card shape.

## Layout

### Desktop auth

A split view. The left 52 percent is a cobalt field. A white arch outline frames the campus photo. The record chain runs down the field as a quiet spine: Company, MOA, Placement, Completion. The right 48 percent is a paper panel. The panel holds the wordmark, a single heading, the form, and the alternate path.

### Mobile auth

The cobalt field becomes a compact top band. The campus photo sits in a low arch. The paper panel starts below. Keep the form title and the first field above the fold at 390x844. Do not hide the employer signup link below a menu.

## Components

### Button

- Primary: cobalt fill, white text, 48px height, 8px radius, 600 weight.
- Hover: `--lcc-cobalt-deep`. Active: translateY(1px). Focus: 3px `--lcc-cobalt-soft` ring plus 1px deep outline.
- Secondary: paper fill, 1px line, ink text.
- Text link: deep cobalt, underline offset 3px.
- Disabled: 45 percent opacity, no shadow.

### Field

- Label above the input, 14px, 600.
- Input 48px height, paper fill, 1px line, 12px radius, 16px text.
- Focus: cobalt border and 3px soft ring.
- Error: error border and a 14px message below. Keep the message specific.
- Helper: stone text. Put the student-number hint here.

### Status

- Use a dot plus text, not a pill alone.
- Pending: terracotta dot. Approved: success dot. Suspended: error dot. Closed: stone dot.

### Record chain

A vertical line of four short entries. Each entry has a number, a label, and one sentence. Use it on the left panel only. It explains the product without a marketing paragraph.

## Motion

- Duration: 160ms for controls, 240ms for panels.
- Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Entry: the form panel fades up 8px once. The photo does not move.
- Respect `prefers-reduced-motion`. Remove transforms and keep opacity.

## Accessibility

- Text contrast is at least 4.5:1. Cobalt on white is for large text or controls, not body copy.
- Every field has a visible label. Placeholders are examples, not labels.
- Focus is always visible. Do not remove the outline without a replacement.
- Errors use text and an icon. Do not use color alone.
- Touch targets are at least 44px.
- The photo has alt text that names the campus building.

## Don'ts

- No gradient text.
- No glass or blur panels.
- No tiny uppercase eyebrow above a heading.
- No generic purple or teal education palette.
- No fake seal, fake flag, or fake official mark.
- No more than one arch shape per view.
- No nested cards.
- No pill-shaped primary buttons.
- No stock photos of students. Use the real campus photo or no photo.

## Source

`apps/web/static/lcc-campus.jpg` shows the La Concepcion College facade. It is the visual reference for the cobalt, terracotta, chalk, and arch language.
