<script lang="ts">
  import { createForm } from "@tanstack/svelte-form"
  import { z } from "zod"

  import { authClient } from "#lib/auth-client.ts"
  import { LoadingButton, PageHeader } from "#lib/components/app/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { actionToast } from "#lib/feedback/action-toast.ts"

  import { settle } from "../../../../lib/settle.ts"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const profileSchema = z.object({
    name: z.string().trim().min(1, "Enter a display name."),
  })

  const profileForm = createForm(() => ({
    defaultValues: { name: data.user.name || "" },
    onSubmit: async ({ value }) => {
      const result = await settle(() =>
        authClient.updateUser({ name: value.name.trim() })
      )
      if (!result.ok) {
        actionToast({ text: "The service is unavailable. Try again.", tone: "error", title: "Name not saved" })
      } else if (result.value.error) {
        actionToast({ text: "The name did not save. Try again.", tone: "error", title: "Name not saved" })
      } else {
        actionToast({ text: "The name is saved.", tone: "success", title: "Name saved" })
      }
    },
    validators: { onBlur: profileSchema, onSubmit: profileSchema },
  }))
  const saving = profileForm.useSelector((state) => state.isSubmitting)
  const profileValues = profileForm.useSelector((state) => state.values)

  const dirty = $derived(
    profileValues.current.name.trim() !== (data.user.name || "").trim()
  )
</script>

<svelte:head>
  <title>Profile · Admin · Catalyst</title>
  <meta name="description" content="Admin profile with name, email, and role." />
</svelte:head>

<div class="grid gap-8">
  <PageHeader
    description="Update your display name and review the account you are signed in with."
    title="Profile"
  />

  <section aria-labelledby="profile-details" class="grid gap-5 rounded-xl border border-border bg-card p-4 pt-5 sm:p-5 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
    <div>
      <h2 id="profile-details" class="text-lg font-semibold text-foreground">Account details</h2>
      <p class="mt-1 max-w-[38ch] text-muted-foreground">
        Your email and role are read-only.
      </p>
    </div>

    <form
      aria-busy={saving.current}
      class="grid gap-5"
      novalidate
      onsubmit={(event) => {
        event.preventDefault()
        void profileForm.handleSubmit()
      }}
    >
      <profileForm.Field name="name">
        {#snippet children(field)}
          {@const errors = field.state.meta.errors.map((entry) =>
            typeof entry === "object" && entry !== null && "message" in entry
              ? String((entry as { message: unknown }).message ?? "")
              : String(entry ?? "")
          ).filter(Boolean)}
          <Field.Field data-invalid={errors.length ? true : undefined}>
            <Field.Label for="profile-name">Display name</Field.Label>
            <Input
              aria-describedby={errors.length ? "profile-name-error" : undefined}
              aria-invalid={errors.length ? true : undefined}
              autocomplete="name"
              id="profile-name"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              type="text"
              value={field.state.value}
            />
            {#if errors.length}
              <p class="text-sm font-medium text-danger-ink" id="profile-name-error">
                {errors[0]}
              </p>
            {/if}
          </Field.Field>
        {/snippet}
      </profileForm.Field>

      <dl class="divide-y divide-border border-y border-border">
        <div class="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt class="text-muted-foreground">Email</dt>
          <dd class="font-medium wrap-break-word text-foreground" id="profile-email">{data.user.email}</dd>
        </div>
        <div class="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <dt class="text-muted-foreground">Role</dt>
          <dd class="font-medium text-foreground capitalize" id="profile-role">{data.actor.role}</dd>
        </div>
      </dl>

      <div class="flex flex-wrap items-center gap-3">
        {#if !dirty}
          <span class="text-sm text-muted-foreground">No unsaved changes.</span>
        {/if}
        <LoadingButton
          class="min-h-11"
          disabled={!dirty}
          loading={saving.current}
          loadingLabel="Saving..."
          type="submit"
        >
          Save name
        </LoadingButton>
      </div>
    </form>
  </section>
</div>
