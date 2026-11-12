<script lang="ts">
  import Button from "#lib/ui/button.svelte"
  import { inputClass } from "#lib/ui/controls.ts"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { form }: PageProps = $props()
</script>

<div class="space-y-6">
  <PageHeader
    icon="shield"
    accent="plum"
    title="Create auditor"
    description="Add one auditor and sign-in account."
  />

  {#if form?.message}
    <Notice tone="error" class="max-w-[1040px]">{form.message}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,720px)_280px]">
    <Panel padding="lg">
      <form method="post">
        <fieldset class="space-y-4">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
            Identity
          </legend>
          <div class="grid gap-4 sm:grid-cols-3">
            <Field for="firstName" label="First name">
              <input id="firstName" name="firstName" class={inputClass} autocomplete="given-name" required />
            </Field>
            <Field for="middleName" label="Middle name" optional>
              <input id="middleName" name="middleName" class={inputClass} autocomplete="additional-name" />
            </Field>
            <Field for="lastName" label="Last name">
              <input id="lastName" name="lastName" class={inputClass} autocomplete="family-name" required />
            </Field>
          </div>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-lcc-line pt-6">
          <legend class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone">
            Account
          </legend>
          <Field for="email" label="Email address">
            <input id="email" name="email" type="email" class={inputClass} autocomplete="email" required />
          </Field>
          <Field
            for="password"
            label="Temporary password"
            helper="At least 12 characters."
          >
            <input id="password" name="password" type="password" class={inputClass} autocomplete="new-password" minlength="12"
              maxlength="128" required />
          </Field>
        </fieldset>

        <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-lcc-line pt-6">
          <p class="text-sm text-lcc-stone">
            The account starts active and is scoped to the institution.
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <Button href="/admin/auditors" variant="secondary">Cancel</Button>
            <Button type="submit">Create auditor</Button>
          </div>
        </div>
      </form>
    </Panel>

    <aside>
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>
        <ul class="mt-4 space-y-4 text-sm leading-6 text-lcc-stone">
          <li class="border-t border-lcc-line pt-4 first:border-0 first:pt-0">
            The auditor role is scoped to the institution.
          </li>
          <li class="border-t border-lcc-line pt-4">
            Auditors review verification cases for their scope.
          </li>
          <li class="border-t border-lcc-line pt-4">
            The temporary password is not stored in plain text.
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</div>
