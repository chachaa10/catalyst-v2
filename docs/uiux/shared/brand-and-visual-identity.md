# Brand and Visual Identity

Scope: shared (Part A3)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the brand, the colour roles, the type, and the tone.
`DESIGN.md` owns the token values. This file owns the use.
A role file links here and does not restate the palette.

## 2. School identity

- The portal is the working record of La Concepcion College.
- The product name is "Catalyst Internship Portal".
- The phone short name is "Catalyst OJT".
- The employer sees the school brand, not a company brand.
- The product mark stands in until the school supplies a logo.

## 3. Logo use

- The top bar holds the product mark at the left, the product name, and the school line.
- The phone holds the mark and the short name.
- The mark is the only image. No stock photo and no decorative art.
- The sign-in page holds one calm panel.
- The mark keeps the same place on every screen.

## 4. Color

| Token | Value | Use |
| --- | --- | --- |
| Primary | `#0070C0` | The primary button, the active navigation item, the focus ring, and a link |
| Primary hover | `#005A9E` | Hover and pressed primary |
| Attention | `#FF6600` | A pending state, an overdue badge, and a data-loss warning |
| Attention hover | `#E65C00` | Hover and pressed attention |
| Success | `#2F6B4F` | Approved, complete, and verified |
| Warning | `#8A5A12` | A record that needs review |
| Danger | `#A33A2B` | An error, a destructive action, and a suspended record |
| Ink | `#1E293B` | Primary text |
| Muted ink | `#64748B` | Labels, helper text, and timestamps |
| Line | `#CBD5E1` | Borders and dividers |
| Surface | `#FFFFFF` | Cards, forms, and dialogs |
| Subtle surface | `#F8FAFC` | The page ground and table headers |

### Rules

- Blue marks action. A view holds one blue filled button.
- Orange marks attention. It covers 2% of the screen at most. It never marks a normal button.
- Green, amber, and red mark a status. They never carry the meaning alone.
- The contrast meets WCAG 2.1 AA in both themes.

## 5. Type

**Family:** Libre Franklin, with `ui-sans-serif` and `system-ui` fallback.

| Role | Size | Weight | Use |
| --- | --- | --- | --- |
| Display | 2.5rem | 700 | The sign-in heading and the largest page title |
| Headline | 1.75rem | 700 | A page title and a dialog title |
| Title | 1.25rem | 600 | A card title and a section title |
| Body large | 1.125rem | 400 | A short lead under a title |
| Body | 1rem | 400 | Forms, table cells, and messages |
| Label | 0.875rem | 600 | A field label, a table header, a button, and a nav item |
| Caption | 0.8125rem | 500 | A timestamp, helper text, and metadata |

### Rules

- Body text is 16 px or more.
- Line height is 1.6 for body text.
- A line holds 65 to 75 characters.
- No text is smaller than 13 px.

## 6. Tone

- The tone is calm and respectful.
- The portal speaks to the user as "you".
- No slang, no emoji, and no exclamation mark.
- The tone is formal but not cold.
- The student is an adult. The message does not talk down.
- A message names the fact and the next step.

## 7. Dark mode

- The portal holds a light theme and a dark theme.
- It follows the system setting.
- A manual switch sits in the account menu.
- The blue stays the same in both themes.
- The dark ground is `#0F172A`. The dark surface is `#1E293B`. The dark line is `#334155`. The dark muted ink is `#94A3B8`. The dark ink is `#F8FAFC`.

## 8. Open questions and risks

- Open: the school logo file. The product mark stands in until the school supplies one.
- Risk: a school brand guide may clash with the blue. Check the contrast before the change.
- Risk: a dark theme doubles the contrast checks. Test each status colour on the dark ground.
