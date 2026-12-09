---
name: Catalyst Internship Portal
description: A calm service desk for La Concepcion College's five OJT roles.
---

# Design direction

Treat Catalyst as the OJT front desk, not a promotional site. A person should see what needs their attention, what happened, and what they can do next without studying the navigation.

- Give summaries and actions a stable hierarchy. Use quiet surfaces and stronger emphasis for the next action or an outcome that needs attention.
- Use familiar school language. Write labels for the work, not for internal states. Keep reasons near the records that need them.
- Give every role a complete phone and desktop workflow. Prefer readable content and restrained movement over dashboard decoration.
- Use the existing Catalyst mark. Do not redraw, recolor, or crop it. Use the school's name as text until it supplies official LCC marks. Do not present a placeholder as official.

## Student dashboard: Wallet Home

This section applies only to the student dashboard route. It does not change other roles or other routes.

- Surface brief: `apps/web/.impeccable/surfaces/src-routes-student-student-page-svelte.md`
- Built surface: `apps/web/src/routes/(student)/student/+page.svelte`

**Mechanism.** Hours remaining act as a wallet balance. The student checks the balance first each morning. The next action sits below the balance in the same hero panel.

**Palette.** Wallet blue carries the balance and the progress fill. Green stays reserved for recorded hours and recorded credits. Token values live in `apps/web/src/app.css` under `:root` and `.dark`.

| Token | Light | Dark | Use on this surface |
| --- | --- | --- | --- |
| `wallet-deep` | `#0b3d91` | `#8fb8ff` | Balance numeral |
| `wallet-accent` | `#2f7bff` | `#5ea2ff` | Unit text and progress fill |
| `primary` | `#0070c0` | `#0070c0` | The one solid primary action |
| `primary-soft` | `#e0f0fd` | `#16304d` | Progress track and quiet hover surface |
| `primary-ink` | `#005a9e` | `#8fc7f5` | Quick action icons and text links |
| `success-soft` | `#e6f2ec` | `#10301f` | Percent recorded marker |
| `success-ink` | `#2f6b4f` | `#6ee7a8` | Recorded credit amounts in week rows |

**Type.** Use Libre Franklin. Set the balance numeral at `text-6xl` and at `sm:text-7xl` on larger screens. Use tabular numerals for the balance, the progress labels, and the recorded credits. Use weights 400 and 600 only. Do not place an eyebrow label above a heading.

**Components.**

- **Balance hero.** Show the oversized balance numeral first. Show the recorded and target line under it. Use a thick progress bar with scale endpoints for zero hours and the target.
- **Quick actions.** Use one compact panel with `divide-y` rows. Suppress the weekly reports row when the next action already points to weekly reports. Do not show the same destination twice.
- **Week rows.** Use transaction style rows. Show the week label at the left. Show a recorded credit such as `+40 h` right aligned before the status badge when hours are recorded.
- **Notices.** Use a flat notices panel. Keep notices quiet and separate from the balance hero.

**Hierarchy.** Use one solid primary action in the hero. Keep quick actions as rows, not solid buttons. Show each status once, with an icon or dot marker and text together. Do not repeat a status in a second badge or with color alone. Avoid borders around panels. Separate panels by surface and spacing. Keep row dividers quiet and inside one panel only.

The [UI system](docs/ui-system.md) covers interaction and accessibility rules. [App styles](apps/web/src/app.css) define tokens, typography, and the light and dark palettes.
