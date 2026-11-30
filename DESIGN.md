---
name: Catalyst Internship Portal
description: The OJT working record for La Concepcion College, built as a calm service desk for five roles.
colors:
  primary: "#0070C0"
  primary-hover: "#005A9E"
  primary-soft: "#E0F0FD"
  primary-ink: "#005A9E"
  secondary: "#FF6600"
  secondary-hover: "#E65C00"
  ink: "#1E293B"
  ink-muted: "#5E6E84"
  line: "#CBD5E1"
  canvas: "#F1F4F9"
  surface: "#FFFFFF"
  surface-subtle: "#EEF2F8"
  table-head: "#E6ECF5"
  table-head-ink: "#55647A"
  success: "#2F6B4F"
  success-soft: "#E6F2EC"
  success-ink: "#2F6B4F"
  warning: "#8A5A12"
  warning-soft: "#FBF0DA"
  warning-ink: "#8A5A12"
  danger: "#A33A2B"
  danger-soft: "#F8E6E1"
  danger-ink: "#A33A2B"
  attention: "#FF6600"
  attention-soft: "#FFEDE0"
  attention-ink: "#B34700"
  group-home: "#0070C0"
  group-home-soft: "#E7F2FB"
  group-setup: "#0F766E"
  group-setup-soft: "#E4F2F0"
  group-people: "#6D28D9"
  group-people-soft: "#EEEAFE"
  group-companies: "#15803D"
  group-companies-soft: "#E9F5EE"
  group-records: "#A16207"
  group-records-soft: "#FBF4E4"
  group-output: "#BE123C"
  group-output-soft: "#FDE9EF"
  dark-background: "#0B1220"
  dark-surface: "#151F2E"
  dark-table-head: "#1B2536"
  dark-ink-muted: "#9FB0C6"
  dark-line: "#334155"
  dark-ink: "#F1F5F9"
typography:
  display:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  body:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  body-large:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.01em"
  caption:
    fontFamily: "Libre Franklin, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.01em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  panel: "16px"
  full: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "64px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 20px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 20px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 20px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "48px"
    padding: "0 14px"
  nav-item-active:
    backgroundColor: "{colors.group-home-soft}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 12px"
  table-header:
    backgroundColor: "{colors.table-head}"
    textColor: "{colors.table-head-ink}"
    height: "40px"
  table-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    height: "48px"
  badge-neutral:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "24px"
---

# Design System: Catalyst Internship Portal

## Overview

**Creative North Star: "The Front Desk"**

The interface is a calm service counter. A person walks up, sees the work that waits, and finishes it without study. The blue mark sits in the same place. The next action sits in the same corner of the header. The result of an action appears where the action started. The system asks no one to learn a new pattern on each page.

The surface is white paper on a quiet slate ground. A single institutional blue carries action. A single orange carries attention. Lines do the work that shadows do in other systems. Density is comfortable rather than compact, because staff stay in the portal for hours and students use it on small screens. Type is Libre Franklin at 16px or more for body text, with generous line height.

The stylesheet uses semantic tokens for surfaces, text, actions, and status colors. These tokens adapt to the active theme.

**Key Characteristics:**

- One primary action per view. The action sits in the page header, at the right of the title.
- Feedback lives where the action started. Field errors stay under the field. Success and failure appear as a toast.
- Blue marks action. Orange marks attention. Orange never becomes a normal button.
- Borders define surfaces at rest. Shadows appear only for something that floats.
- Body text at 16px or more, line height 1.6, measure 65 to 75 characters.

## Colors

The palette is two brand colors on a cool slate neutral family. Blue is the daily action color. Orange is rare, and that rarity is what makes it work.

### Primary

- **Institutional Blue** (`#0070C0`): the primary button, the active navigation item, the selected row marker, the focus ring, and the link color on white. This is the one action color.
- **Pressed Blue** (`#005A9E`): hover and pressed states for a primary action, and links on a subtle surface.

### Secondary

- **Attention Orange** (`#FF6600`): a pending state that needs a person, an overdue badge, a data-loss warning, and the star accent in the product mark. It does not mark a normal action.
- **Pressed Orange** (`#E65C00`): hover and pressed states for an attention item.

### Neutral

- **Ink** (`#1E293B`): all primary text, table values, and headings.
- **Muted Ink** (`#5E6E84`): labels, helper text, timestamps, and empty-state prose. It keeps 4.5:1 on the canvas.
- **Line** (`#CBD5E1`): borders on inputs, cards, table rows, and dividers. One weight only, 1px.
- **Canvas** (`#F1F4F9`): the page ground behind the content panel.
- **Surface** (`#FFFFFF`): cards, forms, dialogs, and the main content panel.
- **Subtle Surface** (`#EEF2F8`): quiet inset areas and the segmented control ground.
- **Table head** (`#E6ECF5`): the table header row. The text uses `#55647A` so it passes 4.5:1.
- **Dark ground** (`#0B1220`): the dark theme page ground.
- **Dark surface** (`#151F2E`): the dark theme content panel.
- **Dark table head** (`#1B2536`): the dark theme header row.
- **Dark line** (`#334155`): the dark theme border.
- **Dark muted ink** (`#9FB0C6`): the dark theme secondary text.
- **Dark ink** (`#F1F5F9`): the dark theme primary text. Keep the same blue in both themes.

### Semantic

- **Success** (`#2F6B4F`): approved, complete, and verified states.
- **Warning** (`#8A5A12`): a record that needs review but does not block work.
- **Danger** (`#A33A2B`): errors, destructive actions, and suspended records.
- **Category plum**: an accent for data categories, not a brand color or a status. Light uses `#5B4277` on `#EEE8F6`. Dark uses `#C4B5FD` on `#2E2141`.

**The One Action Rule.** A view has one primary blue button. A second action is secondary, a text link, or a row action. If two actions compete, one of them is wrong.

**The Orange Means Attention Rule.** Orange is a signal, not decoration. Use it on two percent of a screen at most. Never use it for a normal button, a heading, or a large surface.

### Section hues

The admin workspace has six nav groups. Each group carries one hue. The hue marks the place. It never marks an action.

- **Home** (`#0070C0`): the blue of the action color.
- **Setup** (`#0F766E`): terms, sections, and courses.
- **People** (`#6D28D9`): students, staff, and permissions.
- **Companies** (`#15803D`): companies, memberships, and verification.
- **Records** (`#A16207`): placements and the audit trail.
- **Output** (`#BE123C`): reports, archive, and data requests.

Each hue has a soft fill for the active nav item. Each hue has a text-safe ink for that fill. Both pass 4.5:1.

**The Section Hue Rule.** A hue shows the current section. It appears on the nav icon, the group dot, the active nav item, the breadcrumb group, and the band behind the page title. Do not use a section hue for a button, a link, or a status.

## Typography

**Display Font:** Libre Franklin (with `ui-sans-serif` fallback) **Body Font:** Libre Franklin (with `ui-sans-serif` fallback)

**Character:** A civic grotesque with a school-record tone. The self-hosted variable font keeps one voice from the page title to the smallest label. The scale is narrow on purpose, so a reader learns four sizes and stops noticing type.

### Hierarchy

- **Display** (700, `2.5rem`, 1.1): the sign-in heading and the largest page title. One per view.
- **Headline** (700, `1.75rem`, 1.2): page titles and dialog titles.
- **Title** (600, `1.25rem`, 1.35): card titles, section titles, and table group names.
- **Body large** (400, `1.125rem`, 1.6): a page lead sentence. Use only for a short introduction under a title.
- **Body** (400, `1rem`, 1.6): forms, table cells, prose, and messages. This is the default.
- **Label** (600, `0.875rem`, 1.4): field labels, table headers, buttons, and navigation items.
- **Caption** (500, `0.8125rem`, 1.4): timestamps, helper text, and metadata. This is the smallest size.

**The 16px Floor Rule.** Body text is never smaller than `1rem`. Use `0.875rem` only for a label at weight 600 or for a button. Use `0.8125rem` only for metadata. Do not use 12px text.

**The Long Session Rule.** Body line height is 1.6. Table rows use 1.4 with 12px vertical padding. A staff member reads all day, so the text must stay open.

## Layout

The content panel sits on the subtle surface. Width is 1180px at the top end, with 24px side padding below 1024px and 16px below 640px. A twelve-column grid runs inside the panel. Forms use a single column of 420px to 640px.

The admin and staff workspaces use a fixed left sidebar of 264px and a top bar of 64px. The content area scrolls on its own. Below 1024px the sidebar becomes a drawer with a visible menu button. Below 768px a table becomes a card list. A report table keeps a horizontal scroll and a sticky first column.

Every page follows the same four bands:

1. **Breadcrumb and page header.** The title at the left, the status badge next to it, and one primary action at the right. A back link sits above the title.
2. **Context band.** A short description, a filter row, or a summary of four values. This band is optional.
3. **Content.** A table, a card list, a form, or a set of tabs.
4. **Feedback.** The toast region at the bottom right, and the empty state inside the content band. Do not add a second feedback area.

A soft band of the section hue sits behind the header. It fades into the canvas by 220px. The band marks the section. It never carries a status.

Spacing follows a 4px base: 4, 8, 12, 16, 24, 32, 48, 64. Use 24px between sections. Use 32px above a section heading and 12px below it. Group fields with 16px. Separate field groups with 32px.

Breakpoints are 640px, 768px, 1024px, and 1280px.

**The Same Places Rule.** The title, the primary action, the filters, and the back link keep their positions on every page. A user who learns one page knows the next one.

## Elevation & Depth

The system is border-first and mostly flat. A surface is either outlined or floating, never both. Cards, tables, and inputs use a 1px line and no shadow. Shadow appears only for a dialog, a dropdown, a popover, or a drawer, where the element truly leaves the page.

- **Overlay shadow** (`0 16px 40px -12px rgb(15 23 42 / 24%)`): dialogs, popovers, dropdown menus, and drawers.
- **Sticky shadow** (`0 1px 0 0 #CBD5E1`): the top bar when content scrolls under it.

**The Border Before Shadow Rule.** Do not put a 1px border under a wide shadow. That combination reads as a ghost card. Choose one.

## Shapes

Corners are softly rounded and consistent. Controls use a 10px radius. Panels and cards use 16px. Small chips and status badges use a full radius. A circle is reserved for an avatar or a status dot.

Borders are 1px in the line color, or 1px white at 24 percent on blue. Do not stack a rounded child inside a rounded parent with a different radius. Do not use a pill shape for a primary button.

The product mark is the only illustrated form in the system. Do not add a decorative arch, a seal, or a drawn campus shape.

## Components

### Buttons

- **Shape:** 10px radius, 44px minimum height, 20px horizontal padding, label at 14px and weight 600.
- **Primary:** Institutional Blue fill, white label. One per view.
- **Hover and focus:** Pressed Blue on hover, a 2px blue ring with a 2px offset on focus-visible. Do not remove the focus ring.
- **Secondary:** white fill, 1px line border, ink label. Use for the second action and for cancel.
- **Ghost:** no fill and no border at rest. Use in toolbars and table row actions.
- **Danger:** Danger fill, white label. Use only for a destructive action that keeps or removes a record.
- **Disabled:** 45 percent opacity, no shadow, and a not-allowed cursor. Keep the label readable.
- **Loading:** keep the label, add a spinner at the left, and disable the button. Do not change the width.

### Inputs and fields

- **Shape:** 10px radius, 48px height, 1px line border, white fill, 16px text.
- **Label:** above the field, 14px, weight 600. A placeholder is an example, never a label.
- **Focus:** blue border plus a 3px soft blue ring. Always visible.
- **Error:** danger border, a 14px danger message below with an icon, and `aria-invalid`.
- **Helper:** muted ink below the label or the field. Keep it to one line.
- **Select and textarea:** same border and radius. A textarea grows with content up to 240px.

### Tables and lists

One component draws every table. `DataTable` owns the frame, the selection bar, the sort, and the mobile card list. It reads its row and header style from the table primitives, so one edit changes every page.

- **Frame:** a 16px radius card with a 1px line. The frame wraps the desktop table only. A table inside a card passes `frame={false}`.
- **Header:** the table head fill, 14px weight 600 table-head ink, 40px height.
- **Row:** 1px bottom line, 48px minimum height, ink text at 16px. Hover uses the muted surface.
- **Selected row:** the primary soft fill. The count bar sits above the table.
- **Numeric cells:** right-aligned with tabular numerals.
- **Row action:** at the end of the row, ghost style, icon plus label below 1280px.
- **Empty:** a short sentence, one line of guidance, and the primary action when the user can create the first record.
- **Mobile:** below 768px each row becomes a card with a label and value pair per field. The frame does not wrap the card list.
- **Pagination:** a second card below the table. The current page uses the primary soft fill.

### Status badges

- **Shape:** full radius, 1px inset ring, 2px by 10px padding, 13px label at weight 600.
- **Dot:** a 6px dot in the mark color, unless the badge carries an icon.
- **Neutral:** muted surface and muted ink.
- **Active:** primary soft fill with primary ink.
- **Success:** success soft fill with success ink.
- **Warning and attention:** the soft fill with the matching ink. The dot keeps the orange signal.
- **Danger:** danger soft fill with danger ink.
- **Rule:** a status always includes text and a dot or icon. Color never carries the meaning alone.

### Summary cards

- **Shape:** 16px radius, 1px line, white fill, 20px padding.
- **Icon tile:** a 32px rounded square in a tone soft fill, with the tone ink icon.
- **Label:** muted ink at 13px. **Value:** ink at 24px with tabular numerals. **Hint:** muted ink at 13px.
- **Tone:** the tile colour names the queue concern. Danger for a failed send. Attention for a case that waits for a person. Warning for a decision or a deadline. Active for a live count. Neutral for a plain count.
- **Edge:** a warning, attention, or danger card gets a matching 1px border. A hover raises the border to the primary tint.

### Panels and cards

- **Shape:** 16px radius, 1px line, white fill, 24px padding.
- **Title:** 20px weight 600. A description below in muted ink.
- **Shadow:** none at rest. Use the overlay shadow only if the panel floats.
- **Rule:** do not nest a card inside a card. Use a divider or a subheading instead.

### Navigation

- **Sidebar:** 264px, white fill, 1px right line. Group labels at 13px weight 600 muted ink, with a 6px dot in the group hue. Each item is 40px high with an icon at 20px in the group hue.
- **Active item:** the group soft fill, the group icon, and the group ink label at weight 600. Do not add a side bar or an inset stripe.
- **Top bar:** 64px, white fill, a 1px bottom line, the product mark at the left, and the user menu at the right.
- **Breadcrumb:** 14px with a slash separator. The group crumb carries the group hue. The current page is ink, not a link.

### Feedback

- **Inline:** field errors below the field. A reminder about the page state stays in an alert near the record it names.
- **Toast:** bottom right, 360px wide, one action at most. Success dismisses after 5 seconds. An error stays until the user dismisses it. An action result always shows as a toast, never as an inline banner.
- **Toast content:** the tone icon and the status word first, then the exact words of the feedback register. Use the same toast for every role.
- **Dialog content:** a dialog asks a decision. It holds no field that can be lost: no reason, no select, no text input. A reason sits in the page or card that owns the record, in an inline panel opened by the action. A dialog that would need a field becomes a page, a drawer, or an inline panel.
- **Alert:** 1px border with a tinted surface, a title at weight 600, and one short sentence.
- **Empty state:** centered in the content band, one icon at 32px, one title, one sentence, and one action.

**The Where It Happened Rule.** Feedback appears next to the control that caused it. A toast reports the result of a save. A toast never replaces a field error.

## Do's and Don'ts

### Do:

- **Do** keep one primary blue action per view, at the right of the page title.
- **Do** keep the page header, filter row, and feedback areas in the same place on every page.
- **Do** use 16px body text, 1.6 line height, and a 65 to 75 character measure.
- **Do** use a visible focus ring on every control. Use a 2px blue ring with a 2px offset.
- **Do** give every control a visible label. Put the label above the field.
- **Do** keep touch targets at 44px or more, and form inputs at 48px.
- **Do** use the product mark from `public/catalyst-logo.png` on a light ground and `public/catalyst-logo-dark.png` on a dark ground. Keep clear space of half the mark width.
- **Do** set the text selection color, the caret, the scrollbar, and the focus ring from this palette.
- **Do** draw every record list with `DataTable`, so one edit changes every table.
- **Do** respect `prefers-reduced-motion`. Keep opacity changes and remove transforms.

### Do Not:

- **Do not** use orange for a normal action, a link, a heading, or a large surface.
- **Do not** put color alone on a state. Add text or an icon.
- **Do not** nest a card inside a card.
- **Do not** put a wide shadow under a 1px border.
- **Do not** use gradient text, glass panels, or blur as decoration.
- **Do not** add a tiny uppercase eyebrow above a heading. The heading carries its own weight.
- **Do not** use a pill shape for a primary button or a square shape for a badge.
- **Do not** hide the primary action in a menu on a small screen.
- **Do not** use stock photos of students. Use the real campus photo or no photo.
- **Do not** redraw, recolor, or crop the product mark. Do not invent an official LCC seal.
