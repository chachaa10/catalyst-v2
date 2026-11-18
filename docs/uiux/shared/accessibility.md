# Accessibility

Scope: shared (Part A8)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes the access rules for every screen.
The target is WCAG 2.1 AA in both themes.
A role layout links here and does not restate the rules.

## 2. Standard

- The target is WCAG 2.1 AA.
- The portal passes in the light theme and the dark theme.
- Test with a keyboard, a screen reader, 200% zoom, and a contrast checker.
- A manual test runs before the design is Done.

## 3. Keyboard

- Every action works by keyboard.
- The tab order follows the visual order.
- The focus ring is 2 px blue with a 2 px white offset.
- A skip link, "Skip to main content", sits first.
- Esc closes a dialog, a menu, and a drawer.
- A dialog traps the focus and returns it to the trigger.
- Enter or Space opens a row menu. The arrow keys move inside it.
- The date picker opens with Enter, moves with the arrow keys, and picks with Enter.
- The file upload opens with Enter.
- No keyboard trap exists outside a dialog.
- A custom control holds a role and the key handling. A native control is better.

## 4. Screen reader

- One h1 per page.
- Landmarks: header, nav, main, and footer.
- The page title is the page name, then " · Catalyst OJT".
- A field holds a label, a helper by `aria-describedby`, and an error by `aria-describedby`.
- A table holds a caption and a `th` with a scope.
- The mark holds alt text, "Catalyst OJT home".
- A decorative icon holds `aria-hidden`.
- An icon button holds an `aria-label`.
- A live region follows A4.
- A status label holds the word in the text.
- A tab holds `role=tab`, `aria-selected`, and a panel.
- A menu holds `role=menu` and `role=menuitem`.
- A progress bar holds `role=progressbar` and `aria-valuenow`.
- A skeleton holds a text label, "Loading students".

## 5. Contrast

| Pair | Ratio | Pass |
| --- | --- | --- |
| Ink on white | 14.63:1 | Yes |
| Muted ink on white | 4.76:1 | Yes |
| Muted ink on subtle ground | 4.55:1 | Yes, do not lighten |
| Blue on white | 5.15:1 | Yes |
| White on blue | 5.15:1 | Yes |
| Success on white | 6.29:1 | Yes |
| Warning on white | 5.91:1 | Yes |
| Danger on white | 6.57:1 | Yes |
| Orange on white | 2.94:1 | No. Never a text colour. |
| Dark ink on dark ground | 17.06:1 | Yes |
| Dark muted ink on dark ground | 6.96:1 | Yes |
| Dark muted ink on dark surface | 5.71:1 | Yes |

- Text holds 4.5:1.
- Large text holds 3:1.
- A UI line and the focus ring hold 3:1.
- No meaning relies on colour.
- Orange is a bar, a dot with a word, or a fill. It is never a text colour.
- An attention badge holds ink text on the soft orange fill.

## 6. Text size

- Body text is 16 px.
- A label is 14 px.
- A caption is 13 px.
- No text is smaller than 13 px.
- The page works at 200% zoom without a loss.
- The page reflows at 320 px.
- No text sits inside an image.
- A line holds 65 to 75 characters.
- Text spacing can grow to 1.5 line height without a clip.

## 7. Touch target

- A target is 44 px.
- Two targets sit 8 px apart.
- The input is 48 px.
- The button is 44 px.
- The phone bottom bar is 56 px plus the safe area.

## 8. Reduced motion

- The portal follows `prefers-reduced-motion`.
- No auto-play.
- No parallax.
- A fade is under 200 ms.
- Under reduced motion, a slide becomes a fade or no motion.
- Under reduced motion, a spinner becomes the text "Loading".
- Under reduced motion, the skeleton stops the shimmer.
- The toast still appears. It does not slide.

## 9. Forms

- Every field holds a label.
- The label sits on top.
- The helper sits under the label.
- The error sits under the field and holds an icon and words.
- The first invalid field gets the focus.
- A summary at the top lists the errors and links to each field.
- `autocomplete` marks name, email, and telephone.
- A field that the user must fill holds a marker. A legend says "Fields with * must be filled."
- A form holds no time limit, except the session.
- A session warning appears at 25 minutes. The user gets 5 minutes to extend. The draft is kept.

## 10. Open questions and risks

- Risk: orange fails 3:1 on white. The design never uses it for text.
- Risk: the focus ring on a blue button. The white offset keeps it visible.
- Risk: the dark theme muted text on the dark surface. The ratio is 5.71:1. It passes.
