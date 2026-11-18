# Motion and Timing

Scope: shared (Part A9)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes when a thing moves and how long it takes.
Motion explains a change and then stops.
A role layout links here and does not restate a timing.

## 2. Timing table

| Event | Time | Motion |
| --- | --- | --- |
| Press | 0 ms | The fill darkens at once |
| Hover | 120 ms | The fill or the line changes |
| Focus | 0 ms | The ring appears at once |
| Toast in | 200 ms | Fade and 8 px rise |
| Toast out | 150 ms | Fade |
| Dialog in | 200 ms | Fade and scale from 0.98 to 1 |
| Dialog out | 150 ms | Fade |
| Drawer in | 300 ms | Slide from the left |
| Drawer out | 250 ms | Slide to the left |
| Panel change | 250 ms | Fade |
| Page | 0 ms | No transition |
| Spinner start | 1 s after the action | The spinner appears |
| Slow message | 10 s | The text appears |
| Success toast | 5 s | It stays |
| Info toast | 8 s | It stays |
| Undo bar | 10 s | It stays |

## 3. Acknowledge

- The pressed state is instant. The button darkens.
- The focus ring is instant.
- A row selection is instant.
- A checkbox check is instant.
- No motion on the acknowledge. The user must see the action at once.

## 4. Progress

- Under 1 s: no spinner. The pressed state covers it.
- After 1 s: a spinner in the button or the section.
- A known length: a progress bar.
- The first load: a skeleton.
- After 10 s: a slow message, "This takes longer than usual. [Retry]".
- The spinner holds a word: "Saving", "Loading students", or "Sending offer".

## 5. Transitions

- A toast fades in and rises 8 px.
- A dialog fades in and scales from 0.98 to 1.
- A drawer slides from the left.
- A panel fades.
- A page does not slide.
- The toast does not bounce.
- The dialog does not bounce.

## 6. What never animates

- No bounce.
- No spring.
- No shake.
- No auto-play.
- No parallax.
- No page transition.
- No flash.
- One moving element at a time.

## 7. Reduced motion

- The portal follows `prefers-reduced-motion`.
- A slide becomes a fade or no motion.
- The spinner becomes the text "Loading".
- The skeleton stops the shimmer.
- The toast still appears, without a slide.
- The progress bar still fills.
- No auto-play.

## 8. Open questions and risks

- Risk: a 200 ms toast under reduced motion. Use no motion.
- Risk: a spinner word that is not true. Use "Loading", not "Almost done".
