<script lang="ts">
  import { deserialize } from "$app/forms"
  import { inviteStaffSchema, staffRoleSchema } from "@catalyst-v2/core/identity/contract"
  import { createForm } from "@tanstack/svelte-form"
  import { z } from "zod"

  import {
    FormActions,
    LoadingButton,
    PageHeader,
  } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import * as Field from "#lib/components/ui/field/index.js"
  import { Input } from "#lib/components/ui/input/index.js"
  import { NativeSelect, NativeSelectOption } from "#lib/components/ui/native-select/index.js"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const fieldErrorsSchema = z.record(z.string(), z.array(z.string()))

  const inviteActionSchema = z.object({
    email: z.string().optional(),
    error: z.string().optional(),
    errors: fieldErrorsSchema.optional(),
    success: z.string().optional(),
  })

  const fieldMessageSchema = z.object({ message: z.unknown().optional() })

  const failureSchema = z.looseObject({
    error: z.string().optional(),
    message: z.string().optional(),
  })

  type InviteActionValue =
    | boolean
    | number
    | string
    | null
    | undefined
    | Record<string, string[]>

  type InviteActionData = Record<string, InviteActionValue>

  let serverError = $state("")
  let serverErrors: Record<string, string[]> = $state({})
  let sent = $state("")

  const pageError = $derived(
    form && "error" in form && form["error"]
      ? withoutBracketHint(form["error"])
      : ""
  )

  const submit = async (action: string, values: Record<string, string>) => {
    const body = new URLSearchParams(values);

    const response = await fetch(`?/${action}`, {
      body,
      headers: { accept: "application/json", "x-sveltekit-action": "true" },
      method: "POST",
    });

    return deserialize<never, InviteActionData>(
      await response.text()
    );
  }

  const inviteForm = createForm(() => ({
    defaultValues: data.values,
    onSubmit: async ({ formApi, value }) => {
      serverError = "";
      serverErrors = {};
      const result = await submit("invite", value);

      if (result.type === "success") {
        const parsed = inviteActionSchema.safeParse(result.data);

        if (parsed.success && parsed.data.success) {
          sent = parsed.data.success;
          formApi.reset(data.values);

          return;
        }
      }

      if (result.type === "failure" && result.data) {
        const parsed = inviteActionSchema.safeParse(result.data);
        const failure = failureSchema.safeParse(result.data);
        serverErrors = parsed.success ? (parsed.data.errors ?? {}) : {};
        serverError = withoutBracketHint(
          failure.success
            ? (failure.data.message ?? failure.data.error ?? "The invitation was not sent.")
            : "The invitation was not sent."
        );
      }
    },
    validators: { onBlur: inviteStaffSchema, onSubmit: inviteStaffSchema },
  }));

  const submitting = inviteForm.useSelector((state) => state.isSubmitting);

  const messages = (fieldName: string, errors: unknown[]) => {
    const parsed = errors.flatMap((entry) => {
      const text = z.string().safeParse(entry);

      if (text.success) {
        return text.data ? [text.data] : [];
      }

      const object = fieldMessageSchema.safeParse(entry);

      const message = object.success ? String(object.data.message ?? "") : String(entry ?? "");

      return message ? [message] : [];
    });

    return parsed.length > 0 ? parsed : (serverErrors[fieldName] ?? []);
  };

  const roleLabel = (role: string) =>
    role.charAt(0).toUpperCase() + role.slice(1);

  const notice = $derived(
    sent || (form && "success" in form && form["success"] ? form["success"] : "")
  );
</script>

<svelte:head>
  <title>Invite a staff account · Catalyst</title>
</svelte:head>

<div class="grid gap-6">
  <PageHeader
    title="Invite a staff account"
    description="The invitation sends one link. The link works once and expires in 48 hours. All fields are required."
  >
    {#snippet breadcrumb()}
      <Button href="/admin/staff" variant="ghost" class="min-h-11 w-fit -ml-3">
        Back to staff accounts
      </Button>
    {/snippet}
  </PageHeader>

  <ActionFeedback message={serverError || pageError} notice={notice} title="Invitation sent" />

  <form
    action="?/invite"
    class="grid gap-8 xl:grid-cols-[minmax(0,40rem)_minmax(14rem,1fr)]"
    method="post"
    novalidate
    onsubmit={(event) => {
      event.preventDefault();
      if (!submitting.current) {
        void inviteForm.handleSubmit();
      }
    }}
  >
    <div class="grid min-w-0 content-start gap-8">
      <fieldset class="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
        <legend class="text-xl font-semibold text-foreground">Account</legend>

        <div class="mt-4 grid gap-5">
          <inviteForm.Field name="name">
            {#snippet children(field)}
              {@const errors = messages("name", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="name">Full name</Field.Label>
                <Input
                  aria-describedby={errors.length ? "name-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  autocomplete="name"
                  id="name"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="name-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </inviteForm.Field>

          <inviteForm.Field name="email">
            {#snippet children(field)}
              {@const errors = messages("email", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="email">School email</Field.Label>
                <Input
                  aria-describedby={errors.length ? "email-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  autocomplete="email"
                  id="email"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="email"
                  value={field.state.value}
                />
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="email-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </inviteForm.Field>

          <inviteForm.Field name="role">
            {#snippet children(field)}
              {@const errors = messages("role", field.state.meta.errors)}
              <Field.Field data-invalid={errors.length ? true : undefined}>
                <Field.Label for="role">Role</Field.Label>
                <NativeSelect
                  aria-describedby={errors.length ? "role-error" : undefined}
                  aria-invalid={errors.length ? true : undefined}
                  id="role"
                  name={field.name}
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  {#each staffRoleSchema.options as role (role)}
                    <NativeSelectOption value={role}>{roleLabel(role)}</NativeSelectOption>
                  {/each}
                </NativeSelect>
                <Field.Description>
                  Assign the sections after the account accepts the invitation.
                </Field.Description>
                {#if errors.length}
                  <Field.Error errors={errors.map((message) => ({ message }))} id="role-error" />
                {/if}
              </Field.Field>
            {/snippet}
          </inviteForm.Field>
        </div>
      </fieldset>

      <FormActions>
        <Button href="/admin/staff" variant="secondary">Cancel</Button>
        <LoadingButton
          loading={submitting.current}
          loadingLabel="Sending invitation"
          type="submit"
        >
          Send invitation
        </LoadingButton>
      </FormActions>
    </div>

    <aside class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 class="text-xl font-semibold text-foreground">Before you start</h2>
      <ul class="grid gap-4 text-sm leading-6 text-muted-foreground">
        <li>The link shows once. The account holder sets the password.</li>
        <li>An Admin invitation needs an existing active Admin to approve it.</li>
        <li>The school allows two active Admin accounts.</li>
        <li>The role sets the starting permissions. You can change them later.</li>
      </ul>
    </aside>
  </form>
</div>
