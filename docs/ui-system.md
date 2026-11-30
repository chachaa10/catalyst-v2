# UI System

This document is the persistent guide for UI components and forms. It replaces ad-hoc UI rules. Read it before you change a component, a form, a route action, or `app.css`.

## Stack

- UI base is `shadcn-svelte` with Svelte 5 runes and Tailwind CSS v4.
- Form state is `sveltekit-superforms` v2 with `zod4` and `zod4Client` adapters.
- Field primitives use `formsnap` through `apps/web/src/lib/components/ui/form`.
- Validation schemas use `zod` v4. Define each schema once and share it between load, action, and client.
- Icons use `lucide-svelte`. Do not extend `apps/web/src/lib/ui/icons.ts` for new work.
- Brand colors live in `apps/web/src/app.css` as theme tokens. Use the tokens from `DESIGN.md`. Do not hard-code hex colors in components.

Related docs: `docs/architecture.md` for module boundaries, `docs/design/01-admin/01-screen-list-and-navigation.md` for page anatomy, and `docs/design/shared/design-decisions.md` for the UI decision.

## Directory map

- `apps/web/src/lib/components/ui/*` holds shadcn-svelte components. Each component has its own folder with `index.ts`. Generate them with the shadcn-svelte CLI. Do not edit generated files by hand except for theme tokens. Generated `.svelte` files are exempt from oxlint in `oxlint.config.ts`. Barrel files use direct re-export form.
- `apps/web/src/lib/utils.ts` holds `cn()`. Use it for class merges in every component. It also holds shadcn type helpers. Use `WithElementRef`, `WithoutChild`, `WithoutChildren`, and `WithoutChildrenOrChild` in primitives.
- `apps/web/src/lib/ui/*` holds thin Catalyst wrappers for backward compatibility. Each wrapper imports the shadcn primitive and applies brand defaults. New code imports shadcn primitives directly.
- `apps/web/src/lib/schemas/*` holds shared zod4 schemas. One schema per form. Export both schema and inferred type.
- `components.json` at `apps/web/components.json` pins the shadcn aliases: `$lib/components/ui` for UI, `$lib/utils` for utils, CSS file `src/app.css`.

## Design system

### Token mapping

The theme lives in `apps/web/src/app.css` under `:root`, `.dark`, and `@theme`. `DESIGN.md` owns the palette. The stylesheet holds the values.

| shadcn token             | Light value | Design token   |
| ------------------------ | ----------- | -------------- |
| `--background`           | `#f8fafc`   | surface-subtle |
| `--card`, `--popover`    | `#ffffff`   | surface        |
| `--foreground`           | `#1e293b`   | ink            |
| `--primary`              | `#0070c0`   | primary        |
| `--primary-foreground`   | `#ffffff`   | fixed          |
| `--secondary`, `--muted` | `#f1f5f9`   | surface-subtle |
| `--muted-foreground`     | `#64748b`   | ink-muted      |
| `--accent`               | `#e0f0fd`   | primary-soft   |
| `--destructive`          | `#a33a2b`   | danger         |
| `--border`, `--input`    | `#cbd5e1`   | line           |
| `--ring`                 | `#0070c0`   | primary        |
| `--radius`               | `0.625rem`  | controls       |

The `@theme` block holds the utility tokens.

| Token | Value | Use |
| --- | --- | --- |
| `--color-primary-hover` | `#005a9e` | pressed primary |
| `--color-primary-soft` | `#e0f0fd` | selected row, soft fill |
| `--color-attention` | `#ff6600` | attention marker |
| `--color-attention-hover` | `#e65c00` | attention hover |
| `--color-attention-soft` | `#ffede0` | attention fill |
| `--color-ink`, `--color-ink-muted` | `#1e293b`, `#64748b` | text |
| `--color-line`, `--color-surface`, `--color-surface-subtle` | `#cbd5e1`, `#ffffff`, `#f8fafc` | borders and grounds |
| `--color-success`, `--color-warning`, `--color-danger` | `#2f6b4f`, `#8a5a12`, `#a33a2b` | status text |
| `--radius-control`, `--radius-panel` | `0.625rem`, `1rem` | controls and panels |
| `--shadow-lcc-panel` | `0 16px 40px -12px rgb(15 23 42 / 24%)` | overlay only |

### Legacy aliases

The `--color-lcc-*` names stay for one release. They hold the new palette values. They power `accent.ts` and the legacy pages during migration. New code uses `bg-primary`, `bg-surface`, `text-ink`, `text-ink-muted`, `border-line`, `bg-attention`, and `ring-ring`.

Rules:

- Use orange (`attention`) for one marker only. Do not use it as decoration.
- Do not add a new accent value to `accent.ts` without a design reason. Category accents are data colors, not brand colors.
- Do not use `--color-lcc-*` in new code. Add the semantic token instead.

### Rules

- Use `bg-background text-foreground` on page roots. Use `Card` for panels. Use `Badge` for status dots. Use `Alert` for notices. Use `Tabs` for tab sets.
- Use `lib/feedback/action-feedback.svelte` for an action result. It reads the `notice` and `message` of the action, shows one toast, and clears a `?notice=` parameter that named the result. A toast reports what just happened. A reminder stays in an `Alert` near the record it names.
- Use `accent.ts` only for domain color choice. It maps `Tone` to `Accent` and `Accent` to Tailwind classes. Do not add new accent values without a design reason.
- Keep `Libre Franklin` as `--font-sans`. Keep radius and shadow tokens for one release. Remove `radius-control`, `radius-panel`, and `shadow-lcc-panel` after the last legacy import goes away.
- Dark mode uses `.dark` class. Do not use `prefers-color-scheme` media queries for component colors.
- Focus state must be visible. Use `focus-visible:ring-ring` through shadcn primitives. Do not remove focus rings.
- Keep text to 25 words per sentence in docs. Keep UI copy short and active.

## Components

### Canonical set

Install and use this set first. Add more only through the CLI.

`button`, `input`, `label`, `textarea`, `checkbox`, `select`, `radio-group`, `switch`, `card`, `badge`, `alert`, `form`, `table`, `tabs`, `dialog`, `dropdown-menu`, `popover`, `tooltip`, `separator`, `skeleton`, `sonner`, `avatar`, `progress`, `scroll-area`.

Command:

```bash
cd apps/web
bun x shadcn-svelte@latest add button input label textarea checkbox select card badge alert form table tabs dialog dropdown-menu popover tooltip separator skeleton sonner
```

### Legacy mapping

| Legacy file | Replacement | Note |
| --- | --- | --- |
| `lib/ui/button.svelte` | `components/ui/button` | Keep wrapper with `variant` and `size` props during migration |
| `lib/ui/field.svelte` | `components/ui/form` `Form.Field`, `Form.Control`, `Form.Label`, `Form.Description`, `Form.FieldErrors` | Wrapper stays for non-Superforms pages |
| `lib/ui/controls.ts` | `components/ui/input`, `textarea`, `select`, `checkbox` | Delete after last import goes away |
| `lib/ui/notice.svelte` | `components/ui/alert` | Map `tone` to `variant` |
| `lib/ui/panel.svelte` | `components/ui/card` | Map `padding` to `CardContent` classes |
| `lib/ui/page-header.svelte` | `Typography` plus `components/ui/button` actions | Keep wrapper until admin pages migrate |
| `lib/ui/section-heading.svelte` | `CardTitle` and `CardDescription` | Same as above |
| `lib/ui/empty-state.svelte` | `components/ui/empty` | Map `icon` and `accent` |
| `lib/ui/status-dot.svelte` | `components/ui/badge` | Map `Tone` to `variant` |
| `lib/ui/summary-band.svelte` | `Card` grid | Keep data shape, change markup |
| `lib/ui/tabs.svelte` | `components/ui/tabs` | Replace custom roving tabindex with primitive |
| `lib/ui/record-chain.svelte` | ordered list with `Badge` markers | Keep `steps` shape |
| `lib/ui/action-link.svelte` | `Card` plus `Button` link | Keep `label`, `description`, `href` props |
| `lib/ui/icon.svelte`, `icons.ts`, `icon-tile.svelte` | `lucide-svelte` icons directly | Delete custom icon set after migration |
| `lib/ui/password-policy.svelte` | shadcn `Progress` plus list | Keep password logic from `@catalyst-v2/auth` |

### Rules for components

- Import shadcn primitives in new code. Do not import legacy `lib/ui/*` in new routes.
- Keep legacy prop names stable during migration. Change markup inside the wrapper first. Update call sites in small batches.
- Use `cn()` for every conditional class. Do not join class strings with `+`.
- Use `Snippet` children and `$props()` runes. Do not use slots.
- Use semantic HTML. Use `aria-invalid`, `aria-describedby`, and `role="alert"` through `Form` primitives.

### Native element rule

`bun run check` fails when app markup uses a native element that has a component.
The check reads `apps/web/src/routes/**` and `apps/web/src/lib/components/**`.
It skips `apps/web/src/lib/components/ui/**` because the primitives wrap native elements.

| Native element | Component |
| --- | --- |
| `button` | `Button` |
| `input type="checkbox"` | `Checkbox` |
| `input type="radio"` | `RadioGroup` |
| `input type="range"` | `Slider` |
| `input` | `Input` |
| `label` | `Label` |
| `select`, `option`, `optgroup` | `Select.Root`, `Select.Item`, `Select.Group` |
| `textarea` | `Textarea` |
| `table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`, `caption` | `Table.*` |
| `dialog` | `Dialog` |
| `progress`, `meter` | `Progress` |
| `hr` | `Separator` |

`input type="hidden"` stays legal because Superforms needs it. `svelte:element` fails the check.

Oxlint reads only the `<script>` block of a Svelte file. The rule in `apps/web/scripts/svelte-tags.ts` reads the markup instead. The CLI wrapper is `apps/web/scripts/check-svelte-tags.ts`. Known sites live in `apps/web/scripts/svelte-native-tags-baseline.json`. The check fails on a new site only. The test is `apps/web/test/svelte-tags.test.ts`.

To keep one element, put a comment above it:

```svelte
<!-- ste-svelte-tag-ok: the dialog needs native focus order -->
<button>Close</button>
```

To trim the baseline after a migration, run `bun run check:svelte-tags --write`. Do not run it to accept a new violation.

## Forms

### Architecture

Each server form follows one pattern.

1. Define a zod4 schema in `apps/web/src/lib/schemas/<name>.ts` or next to the route as `schema.ts`.
2. `load` calls `superValidate(zod4(schema))` and returns `{ form }`. Edit pages pass row data as first arg.
3. `+page.svelte` calls `superForm(data.form, { validators: zod4Client(schema) })` and uses `enhance`.
4. `actions` calls `superValidate(event, zod4(schema))`. On failure return `fail(400, { form })`. On success call the use case, then return `message(form, "...")` or redirect.
5. Markup uses `Form.Field`, `Form.Control`, `Form.Label`, `Description`, and `FieldErrors` with shadcn `Input`, `Textarea`, `Select`, `Checkbox`, and `Button`.

Client-only auth forms use Superforms SPA mode with `defaults(zod4(schema))` and `SPA: true`. They keep Better Auth calls in `onUpdate`. They do not post to SvelteKit actions.

### Minimal server form

`schema.ts`:

```ts
import { z } from "zod";

export const formSchema = z.object({
  email: z.email("Enter a valid email."),
});

export type FormSchema = typeof formSchema;
```

`+page.server.ts`:

```ts
import { fail } from "@sveltejs/kit";
import { superValidate } from "sveltekit-superforms";
import { zod4 } from "sveltekit-superforms/adapters";

import { formSchema } from "./schema";

export const load = async () => ({
  form: await superValidate(zod4(formSchema)),
});

export const actions = {
  default: async (event) => {
    const form = await superValidate(event, zod4(formSchema));
    if (!form.valid) return fail(400, { form });
    return { form };
  },
};
```

`form.svelte`:

```svelte
<script lang="ts">
  import * as Form from "$lib/components/ui/form/index.js";
  import { Input } from "$lib/components/ui/input/index.js";
  import { type SuperValidated, type Infer, superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";
  import type { FormSchema } from "./schema";
  import { formSchema } from "./schema";

  let { form: initialForm }: { form: SuperValidated<Infer<FormSchema>> } = $props();
  const form = superForm(initialForm, { validators: zod4Client(formSchema) });
  const { form: formData, enhance } = form;
</script>

<form method="POST" use:enhance>
  <Form.Field {form} name="email">
    <Form.Control>
      {#snippet children({ props })}
        <Form.Label>Email</Form.Label>
        <Input {...props} bind:value={$formData.email} />
      {/snippet}
    </Form.Control>
    <Form.Description>Use the email on your account.</Form.Description>
    <Form.FieldErrors />
  </Form.Field>
  <Form.Button>Submit</Form.Button>
</form>
```

### Route inventory

| Route group | Current state | Target |
| --- | --- | --- |
| `/login`, sign-in and sign-up forms | TanStack `createForm` with `fetch` to `/api/*` | Superforms SPA mode with `zod4Client`, keep `/api` calls in `onUpdate` |
| `/forgot-password`, `/reset-password` | TanStack `createForm` with `authClient` | Superforms SPA mode with `authClient` in `onUpdate` |
| `/admin/students/new`, `/admin/advisers/new`, `/admin/auditors/new`, `/admin/sections/new`, `/admin/terms/new`, `/admin/section-courses/new` | Plain `<form method="post">` with manual `FormData` parsing | Server Superforms with zod4 schema per route |
| `/admin/*/\[id\]` edit pages | Plain `<form method="post">` with manual parsing | Server Superforms prefilled with `superValidate(row, zod4(schema))` |
| `/admin/companies`, `/admin/memberships`, `/admin/placements`, `/admin/moas`, `/admin/verification`, `/admin/permissions`, `/admin/settings` | Mixed plain forms and filters | Server Superforms for mutations, plain GET forms for filters |
| `/admin/audit`, `/admin/reports`, `/admin/catalog`, `/admin/approvals`, `/admin/archive`, `/admin/data-requests` | Read-only or stub pages | No form change, update display components to shadcn |

### Schema rules

- Define the schema outside `load`. This keeps the adapter cache valid.
- Use `z.email()` and current zod4 APIs. Do not use deprecated `z.string().email()`.
- Keep business rules in the core use case. Keep shape and message rules in the zod schema.
- Return `{ form }` on every path. Never drop the form object after `superValidate`.
- Use `message(form, "...")` for success text. Use `setError` for field errors from the server.
- Use `untrack(() => data.form)` only when the linter proves a reactive loop. Default is direct `data.form`.

### Auth special case

Better Auth owns credentials. Superforms owns validation and UX. Keep this split.

- Sign-in, sign-up, forgot password, and reset password stay client-driven.
- Validate with `zod4Client` on the client.
- Call `authClient` or `/api/*` inside `onUpdate` only when `form.valid` is true.
- Show server errors with `Alert` variant `destructive` and `role="alert"`.
- Keep rate limit messages. The limiter returns 429. Show a wait message.

## Migration workflow

1. Add deps and shadcn components with the CLI.
2. Update the tokens in `app.css`. Point the `lcc` aliases at the new values.
3. Rewrite `lib/ui/*` wrappers on top of shadcn primitives.
4. Migrate auth forms to Superforms SPA mode.
5. Migrate one admin create page end to end. Copy the pattern to the rest.
6. Delete `controls.ts`, custom icons, and TanStack form code when no import remains.
7. Run `bun run check`, `bun run check-types`, and `bunx ultracite fix`.

Do not mix TanStack `createForm` and `superForm` on one page. Do not submit JSON with `fetch` from a server Superform. Use `use:enhance` and form actions.

## Checks

- `bun run check` passes with zero Svelte errors.
- `bun run check` reports zero new native elements.
- `bun run check-types` passes with zero type errors.
- `bunx ultracite fix` removes lint and format drift.
- Each form shows client errors before submit, server errors after submit, and a success message or redirect.
- Each page keeps keyboard access, focus rings, and `aria` attributes from `Form` primitives.
