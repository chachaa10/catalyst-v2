---
name: Catalyst Web App
description: La Concepcion College internship and OJT portal design system for public, auth and app surfaces.
colors:
  background: "oklch(1 0 0)"
  foreground: "oklch(0.145 0 0)"
  card: "oklch(1 0 0)"
  muted: "oklch(0.97 0 0)"
  muted-foreground: "oklch(0.5 0 0)"
  border: "oklch(0.922 0 0)"
  ring: "oklch(0.708 0 0)"
  primary: "oklch(0.488 0.243 264.376)"
  primary-foreground: "oklch(0.97 0.014 254.604)"
  destructive: "oklch(0.48 0.2 27.325)"
  state-info-soft: "oklch(0.95 0.03 260.375)"
  state-info-ink: "oklch(0.42 0.12 260.375)"
  state-success-soft: "oklch(0.95 0.04 160)"
  state-success-ink: "oklch(0.38 0.09 160)"
  state-warning-soft: "oklch(0.96 0.05 85)"
  state-warning-ink: "oklch(0.45 0.09 75)"
  state-danger-soft: "oklch(0.96 0.03 25)"
  state-danger-ink: "oklch(0.45 0.16 25)"
  state-neutral-soft: "oklch(0.96 0.002 286.375)"
  state-neutral-ink: "oklch(0.42 0.008 286.375)"
  brand-navy: "#102b45"
  brand-step-a: "#15344f"
  brand-step-b: "#193d59"
  brand-step-c: "#1f4561"
  brand-trace: "#74a4c5"
  brand-gold: "#f4bd62"
  brand-on-navy: "#ffffff"
  brand-on-navy-muted: "#d7e4f0"
  brand-on-navy-subtle: "#e7f0f8"
  landing-ink: "#0b2033"
  landing-ground: "#0d2539"
  landing-panel: "#11304a"
  landing-panel-company: "#102b45"
  landing-card: "#f5f7fb"
  landing-cobalt: "#2b47f5"
  landing-gold-hover: "#ffd07a"
  admin-banner: "#123c82"
  admin-sky: "#51bcff"
  admin-star: "#ffc13b"
typography:
  display:
    fontFamily: "IBM Plex Serif, ui-serif, Georgia, Cambria, serif"
    fontSize: "clamp(56px, 5.97vw, 92px)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "IBM Plex Serif, ui-serif, Georgia, Cambria, serif"
    fontSize: "clamp(36px, 3.5vw, 48px)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.03em"
  title:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  card-title:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16.5px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  body:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  body-small:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label-mono:
    fontFamily: "IBM Plex Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.01em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  3xl: "22px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  gutter: "64px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.lg}"
    padding: "0 10px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "color-mix(in oklch, {colors.primary} 80%, transparent)"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.lg}"
  button-brand-gold:
    backgroundColor: "{colors.brand-gold}"
    textColor: "{colors.brand-navy}"
    rounded: "{rounded.lg}"
    padding: "0 22px"
    height: "46px"
  button-brand-gold-hover:
    backgroundColor: "{colors.landing-gold-hover}"
    textColor: "{colors.brand-navy}"
    rounded: "{rounded.lg}"
  button-outline-navy:
    backgroundColor: "rgba(255, 255, 255, 0.02)"
    textColor: "{colors.brand-on-navy}"
    rounded: "{rounded.lg}"
    padding: "0 22px"
    height: "46px"
  button-landing-cobalt:
    backgroundColor: "{colors.landing-cobalt}"
    textColor: "{colors.brand-on-navy}"
    rounded: "{rounded.lg}"
    padding: "0 22px"
    height: "46px"
  brand-chip:
    backgroundColor: "{colors.brand-on-navy}"
    rounded: "{rounded.lg}"
    width: "40px"
    height: "40px"
  surface-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "16px"
  landing-milestone-card:
    backgroundColor: "{colors.brand-on-navy}"
    textColor: "{colors.brand-navy}"
    rounded: "{rounded.xl}"
    padding: "16px 18px"
    width: "268px"
  landing-track:
    backgroundColor: "{colors.landing-panel}"
    textColor: "{colors.brand-on-navy}"
    rounded: "{rounded.2xl}"
    padding: "30px 32px"
  record-item:
    backgroundColor: "{colors.landing-card}"
    textColor: "{colors.brand-navy}"
    rounded: "{rounded.full}"
    width: "24px"
    height: "24px"
---

# Design System: Catalyst Web App

## Overview

**Creative North Star: "The Verified Ascent"**

Catalyst is a school-owned path from company posting to approved OJT placement. The public landing page turns that path into one cliff of deep navy ground and terraced blue steps. A light-blue trace climbs the staircase to a single gold summit star. White milestone cards sit on the climb. The staircase is not decoration. It carries the promise that every stage has a school check.

Behind the landing page sits the app itself. It is a calm, cool light surface with a cobalt primary. IBM Plex Sans carries interface text, IBM Plex Serif carries display and long-form headings, and IBM Plex Mono carries identifiers, steps and data. The public brand world uses navy, step blue, trace blue and gold. The app world uses cobalt, neutral greys and soft state tones. Both worlds share the same type families, radius scale and motion vocabulary.

**Key Characteristics:**
- Deep navy public stage with terraced step blocks, a light-blue trace and one gold accent.
- Cool white app ground with a cobalt primary and soft enum state pairs.
- Self-hosted IBM Plex Sans, IBM Plex Serif and IBM Plex Mono at every surface.
- Restrained elevation. Cards use soft cool shadows, not hard offset edges.
- Motion honors reduced motion at every layer. The ascent animation is the one orchestrated sequence.

## Colors

The palette separates a calm cool app system from a saturated navy public world.

### Primary
- **Cobalt** (oklch(0.488 0.243 264.376)): The app primary. Fills default buttons, active controls, focus tints and links. The dark mode uses oklch(0.424 0.199 265.638) as primary fill and oklch(0.78 0.12 264.376) as primary ink.
- **Cobalt Ink** (oklch(0.97 0.014 254.604)): Text on primary fills.
- **Landing Cobalt** (#2b47f5): The landing accent for step labels, record marks and the cobalt call-to-action. It is a landing-only constant and does not replace the app primary token.

### Secondary
- **Brand Gold** (#f4bd62): The single gold accent. It marks the summit star, the primary public call-to-action and active step numbers. Hover lifts to #ffd07a.

### Neutral
- **App Ground** (oklch(1 0 0)): Page background. **Ink** (oklch(0.145 0 0)) is body text. **Mist** (oklch(0.97 0 0)) is muted fill. **Stone** (oklch(0.5 0 0)) is muted text. **Boundary** (oklch(0.922 0 0)) is borders and inputs.
- **Brand Navy** (#102b45): Public ground, text on gold, and the base of the stepped ascent.
- **Step Blues** (#15344f, #193d59, #1f4561): The three terrace fills. They repeat up the staircase and carry the auth stage illustration.
- **Trace Blue** (#74a4c5): Fine lines, orbital rings, dashed paths and step markers.
- **On-Navy Tones** (#ffffff, #d7e4f0, #e7f0f8): Headlines, muted copy and subtle labels on navy.
- **Landing Grounds** (#0b2033, #0d2539, #11304a, #102b45): Hero ground, track section, track card and company track card. The record panel sits on light #f5f7fb.
- **Admin Banner** (#123c82, #51bcff, #ffc13b): The admin-shell banner overrides. White text sits on the banner. Sky is the focus ring and star is the star mark.
- **Enum State Pairs**: Each status uses a soft fill and a dark ink. Info (oklch(0.95 0.03 260.375) / oklch(0.42 0.12 260.375)), success (oklch(0.95 0.04 160) / oklch(0.38 0.09 160)), warning (oklch(0.96 0.05 85) / oklch(0.45 0.09 75)), danger (oklch(0.96 0.03 25) / oklch(0.45 0.16 25)) and neutral (oklch(0.96 0.002 286.375) / oklch(0.42 0.008 286.375)). All pairs pass WCAG AA for normal text on the soft fill.

### Named Rules

**The Cobalt Governs Rule.** App surfaces use cobalt for primary action and active state. Navy, step blue and gold belong to the public and auth brand world. Do not paint app chrome navy or gold.

**The One Gold Accent Rule.** Gold marks one thing per view: the summit, the primary public action or an active step number. Gold is never a background wash and never a second competing call-to-action on the same row.

**The Ink On Soft Rule.** Status badges always pair the soft token as background with the ink token as text. Never invert the pair and never signal status with color alone.

## Typography

**Display Font:** IBM Plex Serif, with Georgia and Cambria fallbacks. It carries the landing hero, section headings and long-form headings.

**Body Font:** IBM Plex Sans, with system sans fallbacks. It carries default interface text, labels, buttons and navigation.

**Label-Mono Font:** IBM Plex Mono, with system mono fallbacks. It carries step numbers, record marks, IDs, codes and data values.

All three families are self-hosted from public/fonts. Sans loads weights 400, 500, 600 and 700. Serif loads 400 to 700. Mono loads 400 to 700. The base layer sets font-size-adjust from font.

### Hierarchy
- **Display** (Serif, 700, clamp(56px, 5.97vw, 92px), line-height 0.98, tracking -0.035em): The landing hero line only. On small screens it drops to clamp(42px, 12vw, 56px).
- **Headline** (Serif, 700, clamp(36px, 3.5vw, 48px), line-height 1.06, tracking -0.03em): Landing section headings. The record panel and close use clamp(32px, 2.9vw, 42px) and clamp(34px, 3.6vw, 48px).
- **Title** (Sans, 600, 26px, line-height 1.2, tracking -0.025em): Track headings. Drops to 23px on mobile.
- **Card Title** (Sans, 600, 16.5px, line-height 1.2, tracking -0.015em): Milestone card titles. App card titles use 16px, weight 500, line-height snug.
- **Body** (Sans, 400, 16px, line-height 1.5): Default copy and form input text. The landing lead is 17px at line-height 1.55 with a 520px measure.
- **Body Small** (Sans, 400, 14px, line-height 1.45): Descriptions, notes and dense table text. App captions and meta use 12px.
- **Label Mono** (Mono, 600, 11px, line-height 1.2, tracking 0.01em): Step markers, record marks and data labels.

### Named Rules

**The Serif Summits Rule.** Serif appears only on display and section headings. Never set Serif on buttons, form controls or dense text. Never set Sans on the hero line.

**The Mono Data Rule.** Mono marks identifiers, codes, step numbers, hours, timestamps and file sizes. It does not set paragraphs or headings meant to be read as prose.

**The Plex Rule.** Only IBM Plex Sans, Serif and Mono. Do not add a fourth family or swap in a display face.

## Layout

The app shell uses a collapsible sidebar of fixed width on desktop and a sticky top bar of 64px. The header uses a translucent ground with backdrop blur. Main content sits in a centered column. The default shell main is max-w-6xl with 16px horizontal padding on mobile, 24px at small and 32px at large. Admin pages use a full-width surface with 14px inner padding, rising to 20px at 1024px.

The landing page uses a 64px side gutter and a 1312px content cap. The hero is full-bleed and at least 900px tall or one viewport height. The hero copy column caps at 760px. Three milestone cards sit at percentage positions on the right of the desktop hero. They collapse into a responsive auto-fit grid below 1100px. The tracks section pairs a 1.2fr heading with a 0.8fr lead. Two track cards split 1.05fr and 0.95fr. The record panel splits 0.9fr copy to 1.1fr list. The close section is a flex row with wrapping calls to action.

Spacing follows a 4px base unit. Controls use 4 to 12px inner gaps. Cards and fields use 16 to 24px gaps. Landing sections use 56 to 96px vertical padding. The landing rhythm is 64px gutters on desktop, 28px below 1100px and 20px below 640px.

Breakpoints in code:
- App: 640px small, 768px medium, 1024px large.
- Landing: 1099px collapse of the hero art and grids, 900px nav wrap, 640px mobile stack.
- Auth: 820px single column, 541px and 540px compact card, 520px footer.

### Named Rules

**The Terraced Ascent Rule.** The public hero keeps one clear diagonal climb from lower left to upper right. The staircase, trace line, milestone cards and summit star share that direction. Do not scatter decorative elements across the hero.

**The Cool Ground Rule.** App pages sit on the cool white background. Do not tint the app ground navy or export the landing ground into app chrome.

## Elevation & Depth

The app is mostly flat. Depth comes from borders, tonal layering and soft shadows. Cards use a 1px ring and no shadow by default. The admin page surface uses a soft 0 3px 14px shadow at 7 percent ink. The auth card uses a soft two-layer shadow at 5 and 3 percent ink. The landing milestone cards lift on navy with long soft shadows. They rise 5px on hover and deepen the shadow.

### Shadow Vocabulary
- **Surface Rest** (`0 3px 14px color-mix(in srgb, var(--foreground) 7%, transparent)`): Admin page surface only.
- **Auth Card Rest** (`0 6px 24px color-mix(in oklch, var(--foreground) 5%, transparent), 0 1px 3px color-mix(in oklch, var(--foreground) 3%, transparent)`): Auth card.
- **Milestone Rest** (`0 20px 48px rgba(3, 12, 24, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.08)`): Landing milestone card on navy.
- **Milestone Hover** (`0 28px 64px rgba(3, 12, 24, 0.52)`): Hovered landing milestone card.
- **Record Panel** (`0 30px 80px rgba(3, 12, 24, 0.35)`): Light record panel on navy.
- **Gold Hover** (`0 10px 26px rgba(244, 189, 98, 0.3)`): Gold button hover. Cobalt hover uses `0 10px 26px rgba(43, 71, 245, 0.28)`.
- **Brand Chip** (`0 4px 14px rgba(3, 12, 24, 0.3)`): White logo chip on navy.

Z-index layers: sidebar 10, top bar 40, overlays 50. Toasts sit above overlays. The landing top bar uses 5, hero body 4 and cards and proof strip 6.

### Named Rules

**The Soft Lift Rule.** Shadows are soft, cool and low in count. Never use hard offset shadows, colored drop glows on container cards or more than one lifted layer at a time.

**The Overlay Budget Rule.** Floating layers use the shared overlay z-layer. Never add ad-hoc z-index values outside the named scale.

## Shapes

Corners are generous and consistent. The base radius token is 0.625rem. The Tailwind inline scale derives from it: sm 6px, md 8px, lg 10px, xl 14px, 2xl 18px, 3xl 22px and 4xl 26px. Buttons and inputs use the 8 to 10px range. Cards use 14px. Auth cards use 18px. Landing track cards use 18px. The record panel uses 22px. Chips, badges and status pills use full rounding. The landing brand chip is a 40px rounded square at 10px radius, 34px in the footer at 9px radius.

Borders are 1px and low contrast. On navy, borders use translucent trace blue or white. The record panel is a light slab with 22px radius and an inner 56px padding. SVG art uses crisp geometric shapes with rounded line caps and joins. No hand-drawn sketch style and no clip art.

### Named Rules

**The Rounded Surface Rule.** Radius matches component size. Use 8 to 10px for controls, 14px for content cards, 18px for large panels and full rounding for pills and badges.

**The Crisp Geometry Rule.** Illustration is geometric SVG. Steps are rectangles, paths are clean curves and markers are circles. Never use sketch style, texture noise or raster illustration.

## Components

**Buttons.** Buttons are inline-flex, centered, nowrap and selected off. The app button uses a 32px default height, 10px horizontal padding and 14px medium text over the 10px radius. The default variant fills cobalt with Cobalt Ink. Outline uses a 1px border on the background fill. Secondary uses the secondary fill. Ghost shows only on hover. Destructive uses a soft danger tint with danger ink. Link is a cobalt underline on hover. Hover shifts the fill, active scales to 0.98 and nudges down 1px, disabled drops to 50 percent opacity, focus-visible shows a 3px ring. On navy the landing button overrides the app ghost base: gold fills #f4bd62 with navy text, outline is white text on a 1px translucent white border, cobalt fills #2b47f5 with white text. Landing buttons come in 38px small with 13.5px text and 46px large with 15px text. Gold and cobalt hovers lift 2px. Gold carries a slow light sweep. The gold sweep already runs inside a hidden overflow and must not be applied to small inline links.

**Brand Chip.** A white rounded square holds the Catalyst logo. It is 40px with a 34px image in the topbar and 34px with a 28px image in the footer. It carries a soft shadow on navy. The logo is never recolored, stretched or rotated. Minimum logo size is 24px with quarter-width clearspace.

**Inputs and Fields.** Inputs are 32px tall by default, full width, 10px radius, 1px border and 14px text at small screens and up. Padding is 10px horizontal. Focus-visible switches the border to the ring color and adds a 3px ring at 50 percent. Invalid state switches the border to destructive and adds a 3px destructive ring. Disabled drops opacity to 50 percent and blocks pointer events. Field groups stack label, control and error with an 8px gap. Labels use 14px medium text. Auth inputs grow to 44px.

**Cards.** App cards are 14px rounded white surfaces with a 1px ring at 10 percent ink, 16px inner spacing and 14px body text. Cards inside an admin page surface drop their shadow. Card headers use a 1fr auto grid when an action is present. Card titles use 16px medium sans. The landing milestone card is a 268px white card with 14px radius, 16px 18px padding and navy text. It uses the Milestone Rest shadow. Its body text is 12px at 1.45 line height in slate grey. Its footer job row is separated by a 1px #e6ebf2 rule. On hover it rises 5px and deepens the shadow.

**Badges and Status Chips.** Badges are inline-flex pills at 20px height with 8px horizontal padding, 12px medium text and full rounding. The default fills cobalt with Cobalt Ink. The outline variant uses a border. Numeric or state badges use the soft and ink state tokens. The landing sample badge is navy text on #e8ecff, and the gold sample badge is #7a5310 on #fdf1dc. Status never relies on color alone. The value sits in the text.

**Landing Track Cards.** Two track cards sit side by side. Each is an 18px rounded panel with 30px 32px padding and a 1px translucent trace border. The student card fills #11304a. The company card fills #102b45 with a translucent gold border. Each head pairs a 38px rounded icon tile with a 26px sans heading. The student tile is trace-tinted and the company tile is gold-tinted. Steps stack with 18px gaps. Each step pairs a 24px circular mono number in gold-on-translucent-gold with a 15px semibold title on a 24px line box and 13px trace-muted body. The footer sits under a 1px divider and holds the gold action plus a 12px note.

**Landing Footer.** The footer sits on #081a2a with a stepped line illustration at the lower right. Its grid holds three columns: the brand block with logo and blurb, a Portal link list and the La Concepcion College contact list. Contact rows pair a 32px rounded trace-tinted icon tile with an 11px muted label and a 13px light value. External links open in a new tab and carry an accessible name. The bottom bar has a 1px translucent trace rule, the copyright line "© <year> La Concepcion College. All rights reserved." with the year supplied by the server load, and Privacy and Terms links.

**Record Item.** The record panel lists six items in a two-column grid with 22px row and 28px column gaps. Each item has a 24px navy circle with a gold check icon, a 14px semibold navy title and a 12.5px slate description. The item icon is a circular mark, not a bullet. List semantics stay in the markup.

**Navigation and Shell.** The app sidebar is a 64px logo header over grouped navigation. Active and hover items use the muted fill. Collapsed width animates at 350ms on the smooth ease, and labels fade out with a short delayed transition. The sticky top bar holds breadcrumbs, a role pill using the info soft and ink pair, header actions and a theme toggle. Public navigation is a simple text row on navy with #c7d6e5 links that turn white on hover. The topbar sign-in link uses #dbe7f2.

### Named Rules

**The One Primary Rule.** Each view has one primary call-to-action. On landing, the gold action wins. Secondary actions use outline or ghost. Destructive actions stay danger-tinted and never share a row with an unrelated primary.

**The Label Every Field Rule.** Every field has a visible label. Optional fields say (optional). Every pending submit disables the button, sets aria-busy and shows a gerund label.

**The Visible Focus Rule.** Every interactive element shows a visible focus ring. Focus-visible uses a 3px ring in the app and a 2px gold outline with 3px offset on landing links. Never remove outlines globally.

## Do's and Don'ts

### Do:
- **Do** use cobalt oklch(0.488 0.243 264.376) for app primary actions and active state.
- **Do** use brand navy #102b45, step blues #15344f, #193d59 and #1f4561, trace blue #74a4c5 and gold #f4bd62 on public and auth surfaces.
- **Do** keep one gold accent per view and one primary action per row.
- **Do** set display and section headings in IBM Plex Serif and interface text in IBM Plex Sans.
- **Do** set step numbers, IDs, codes and data in IBM Plex Mono.
- **Do** pair state soft tokens with state ink tokens as ink on soft.
- **Do** use the radius scale from the 0.625rem base: 8 to 10px for controls, 14px for cards, 18px for large panels.
- **Do** honor prefers-reduced-motion. The landing disables the ascent animation and hover transforms. The auth stage removes all transitions and animations. The app global rule collapses animation and transition durations.
- **Do** keep focus-visible rings at 3px in the app and a 2px gold outline on landing links.
- **Do** use Hugeicons at 16, 20 or 24px with a square aspect and no rotation.

### Don't:
- **Don't** add a fourth font family or replace the IBM Plex trio.
- **Don't** use hard offset shadows or heavy drop shadows on app cards.
- **Don't** use emoji or unicode glyphs as icons. Use Hugeicons.
- **Don't** use sketch-style illustration or raster scenes. Keep the ascent in crisp geometric SVG.
- **Don't** use gold as an app background or put navy chrome inside the app shell.
- **Don't** hide status meaning in color alone.
- **Don't** drop focus outlines or rely on hover-only reveals.
- **Don't** stretch, rotate or recolor the Catalyst logo.
- **Don't** add kicker or eyebrow labels above headings as a house style.
