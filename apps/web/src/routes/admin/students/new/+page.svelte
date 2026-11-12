<script lang="ts">
  import Button from "#lib/ui/button.svelte"
  import { inputClass, selectClass } from "#lib/ui/controls.ts"
  import Field from "#lib/ui/field.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const programs = $derived(data.options.programs)
</script>

<div class="space-y-6">
  <PageHeader
    icon="graduation-cap"
    accent="plum"
    title="Create student"
    description="Add one student record and sign-in account."
  />

  {#if form?.message}
    <Notice tone="error" class="max-w-[1040px]">{form.message}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,720px)_280px]">
    <Panel padding="lg">
      <form method="post">
        <fieldset class="space-y-4">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone"
          >
            Identity
          </legend>

          <div class="grid gap-4 sm:grid-cols-3">
            <Field for="firstName" label="First name">
              <input
                id="firstName"
                name="firstName"
                class={inputClass}
                autocomplete="given-name"
                required
              />
            </Field>
            <Field for="middleName" label="Middle name" optional>
              <input
                id="middleName"
                name="middleName"
                class={inputClass}
                autocomplete="additional-name"
              />
            </Field>
            <Field for="lastName" label="Last name">
              <input
                id="lastName"
                name="lastName"
                class={inputClass}
                autocomplete="family-name"
                required
              />
            </Field>
          </div>

          <Field for="extensionName" label="Name extension" optional>
            <input
              id="extensionName"
              name="extensionName"
              class={inputClass}
              placeholder="Jr, Sr, III"
            />
          </Field>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-lcc-line pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone"
          >
            Academic record
          </legend>

          <Field
            for="studentId"
            label="Student ID"
            helper="Use exactly 8 digits. For example, 12341234."
          >
            <input
              id="studentId"
              name="studentId"
              class={inputClass}
              placeholder="12341234"
              inputmode="numeric"
              maxlength="8"
              pattern="[0-9]{8}"
              required
            />
          </Field>

          <div class="grid gap-4 sm:grid-cols-2">
            <Field for="program" label="Program">
              <select id="program" name="program" class={selectClass} required>
                <option value="">Select a program</option>
                {#each programs as program (program.code)}
                  <option value={program.code}>{program.code.toUpperCase()} · {program.name}</option>
                {/each}
              </select>
            </Field>
            <Field for="yearLevel" label="Year level">
              <select id="yearLevel" name="yearLevel" class={selectClass} required>
                <option value="">Select a year</option>
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset class="mt-8 space-y-4 border-t border-lcc-line pt-6">
          <legend
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone"
          >
            Account
          </legend>
          <Field for="email" label="Email address">
            <input
              id="email"
              name="email"
              type="email"
              class={inputClass}
              autocomplete="email"
              required
            />
          </Field>
          <Field
            for="password"
            label="Temporary password"
            helper="At least 12 characters."
          >
            <input
              id="password"
              name="password"
              type="password"
              class={inputClass}
              autocomplete="new-password"
              minlength="12"
              maxlength="128"
              required
            />
          </Field>
        </fieldset>

        <div
          class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-lcc-line pt-6"
        >
          <p class="text-sm text-lcc-stone">
            The account starts active and must change the password.
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <Button href="/admin/students" variant="secondary">Cancel</Button>
            <Button type="submit">Create student</Button>
          </div>
        </div>
      </form>
    </Panel>

    <aside class="space-y-4">
      <Panel>
        <h2 class="text-base font-semibold">Before you start</h2>
        <ul class="mt-4 space-y-4 text-sm leading-6 text-lcc-stone">
          <li class="border-t border-lcc-line pt-4 first:border-0 first:pt-0">
            Student IDs use 8 digits from the registrar list.
          </li>
          <li class="border-t border-lcc-line pt-4">
            The program controls the student role scope.
          </li>
          <li class="border-t border-lcc-line pt-4">
            Section enrollment is assigned after the account exists.
          </li>
        </ul>
      </Panel>
    </aside>
  </div>
</div>
