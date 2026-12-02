# UI System

This document is the persistent guide for UI components and forms. It replaces ad-hoc UI rules. Read it before you change a component, a form, a route action, or `app.css`.

## Stack

- UI base is `shadcn-svelte` with Svelte 5 runes and Tailwind CSS v4.
- Form state is TanStack Svelte Form with `createForm`. SvelteKit actions own every write.
- Field primitives are native controls with shadcn `Field`, `Input`, `Textarea`, `Select` and `Button`.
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

### Theme colors

- Use `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, and `ring-ring` for surfaces, text, and controls.
- Pair status fills with their matching ink, such as `bg-success-soft` with `text-success-ink`.
- Use orange (`attention`) for one marker only. Do not use it as decoration.
- Keep category accents separate from brand colors. The plum accent pairs `bg-category-plum-soft` with `text-category-plum` in both themes.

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
| `lib/ui/field.svelte` | `components/ui/field` with native controls | Wrapper stays for legacy pages |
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

`input type="hidden"` stays legal for scope fields that named actions read. `svelte:element` fails the check.

Oxlint reads only the `<script>` block of a Svelte file. The rule in `apps/web/scripts/svelte-tags.ts` reads the markup instead. The CLI wrapper is `apps/web/scripts/check-svelte-tags.ts`. Known sites live in `apps/web/scripts/svelte-native-tags-baseline.json`. The check fails on a new site only. The test is `apps/web/test/svelte-tags.test.ts`.

To keep one element, put a comment above it:

```svelte
<!-- ste-svelte-tag-ok: the dialog needs native focus order -->
<button>Close</button>
```

To trim the baseline after a migration, run `bun run check:svelte-tags --write`. Do not run it to accept a new violation.

## Forms

### Architecture

Every mutation form follows one pattern.

1. Define a zod schema once, next to the route or in a shared module. Both the client and the server import it.
2. `load` owns the initial data. It returns the row or list the page needs on first render.
3. `+page.svelte` creates the form with `createForm` from `@tanstack/svelte-form`. The markup keeps a native `<form method="post" action="?/…">` with named controls, so the form still works without JavaScript.
4. Named SvelteKit actions parse `FormData` with the same schema. They own validation, authorization, audit records and outcome text. Failure preserves values and returns field errors; success returns the confirmed record or a redirect.
5. With JavaScript, `onsubmit` calls the form handler and posts through a small action transport that deserializes the action result and applies it. No separate JSON API replaces the action.
6. Interactive reads use TanStack Svelte Query with scoped keys. Initial page data is never fetched again through Query. Writes cancel in-flight reads, apply an optimistic change, reconcile with the authoritative result, roll back only the failed change, and skip refetch for a confirmed no-op.

Sign-out is a named action on `/login`. Shared chrome posts to it through `lib/auth/sign-out-form.svelte`. Do not call `authClient.signOut()` from an `onclick` handler in a shared component.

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

import { formSchema } from "./schema";

export const actions = {
  default: async ({ request }) => {
    const values = Object.fromEntries(await request.formData());
    const parsed = formSchema.safeParse(values);
    if (!parsed.success) {
      return fail(400, { error: "Check the email.", values });
    }
    return { outcome: parsed.data };
  },
};
```

`form.svelte`:

```svelte
<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";

  import { Input } from "#lib/components/ui/input/index.js";
  import { formSchema } from "./schema";

  let { form }: PageProps = $props();

  const formApi = createForm(() => ({
    defaultValues: { email: "" },
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      // Post through the action transport, then apply the result.
    },
  }));
</script>

<form method="post" onsubmit={(event) => {
  event.preventDefault();
  void formApi.handleSubmit();
}}>
  <formApi.Field name="email">
    {#snippet children(field)}
      <Input name={field.name} value={field.state.value}
        onblur={field.handleBlur}
        oninput={(event) => field.handleChange(event.currentTarget.value)} />
    {/snippet}
  </formApi.Field>
  <button type="submit">Submit</button>
</form>
```

### Route inventory

Every app form uses TanStack Svelte Form. This covers public entry and recovery, Terms acceptance, all five role workspaces, Admin setup and operations, shared sign-out, and filter forms. Read-only GET filters that only navigate stay load-driven. Use the same schema on both sides and keep native controls.

### Schema rules

- Define the schema outside `load` so both paths import one copy.
- Use current zod v4 APIs such as `z.email()`. Do not use deprecated string email helpers.
- Keep business rules in the core use case. Keep shape and message rules in the zod schema.
- Return field errors and the submitted values on failure. Never drop the user's entries unless the value is unsafe to keep.
- Use the exact feedback text from `apps/web/src/lib/feedback/register.ts` for registered actions.
- Keep a pending state on sensitive writes. Do not show an unconfirmed decision as final.

### Auth special case

Better Auth owns credentials and sessions. TanStack Form owns validation and UX. Keep this split.

- Sign-in, sign-up, forgot password and reset password post to named SvelteKit actions. Those actions call the existing auth handlers and forward session cookies.
- Validate with the shared zod schemas on both sides.
- Show server errors with `role="alert"` and keep the entered values where safe.
- Keep rate limit messages. The limiter returns 429. Show a wait message.
- A sign-out or actor change discards the root Query scope so no private cache survives the identity change.

## Migration workflow

1. Add shadcn components with the CLI when a new primitive is needed.
2. Update semantic tokens for both themes in `app.css`.
3. Rewrite `lib/ui/*` wrappers on top of shadcn primitives.
4. Define one zod schema and use it in the action and the TanStack Form client.
5. Keep the native `<form method="post">` markup and named inputs.
6. Add scoped Query only for reads that refresh while the page is open.
7. Run `bun run check`, `bun run check-types`, and `bunx ultracite fix`.

Do not post JSON to a separate endpoint when a named SvelteKit action owns the write. Do not fetch the same data through both `load` and Query.

## Checks

- `bun run check` passes with zero Svelte errors.
- `bun run check` reports zero new native elements.
- `bun run check-types` passes with zero type errors.
- `bunx ultracite fix` removes lint and format drift.
- Each form shows client errors before submit, server errors after submit, and a success message or redirect.
- Each page keeps keyboard access, focus rings, and `aria` attributes from `Form` primitives.
