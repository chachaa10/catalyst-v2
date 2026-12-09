<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";

  import { LoadingButton } from "#lib/components/app/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { forgotDefaults, forgotPasswordSchema } from "#lib/auth/forms.ts";

  import type { AuthFormState } from "@/routes/login/form-transport.js";
  import { postAction, stateOf, unique } from "@/routes/login/form-transport.js";
  import AuthShell from "@/components/auth-shell.svelte";

  let { form }: { form: AuthFormState | null | undefined } = $props();
  const initial = untrack(() => form ?? null);
  let sent = $state(Boolean(initial?.sent));
  let status = $state(initial?.status ?? "");

  let failure = $state.raw<AuthFormState | null>(
    initial?.error || initial?.errors ? initial : null
  );

  const forgotForm = createForm(() => ({
    defaultValues: {
      email: initial?.values?.["email"] ?? forgotDefaults.email,
    },
    onSubmit: async ({ value }) => {
      failure = null;
      const outcome = await postAction("request", value);

      if (!outcome.ok) {
        failure = { error: outcome.error };

        return;
      }

      const state = outcome.result ? stateOf(outcome.result) : null;

      if (state?.error || state?.errors) {
        failure = state;

        return;
      }

      if (state?.sent) {
        sent = true;
        status = state.status ?? "If the account exists, a reset link is on the way.";
      }
    },
    validators: { onBlur: forgotPasswordSchema, onSubmit: forgotPasswordSchema },
  }));

  const submitting = forgotForm.useSelector((state) => state.isSubmitting);
</script>

<AuthShell
  lead="Enter your account email to receive a reset link."
  title="Forgot password"
>
  <div class="grid gap-5 rounded-xl border border-border bg-card p-5 text-card-foreground sm:p-6">
    {#if sent}
      <div class="rounded-lg border border-success/40 bg-success-soft p-4 text-sm leading-6" role="status">
        <p>{status || "If the account exists, a reset link is on the way."}</p>
      </div>
    {:else}
      <form
        action="?/request"
        class="grid gap-5"
        method="post"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          if (!submitting.current) {
            void forgotForm.handleSubmit();
          }
        }}
      >
        {#if failure?.error}
          <div class="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm leading-6 text-destructive" role="alert">
            <p>{failure.error}</p>
          </div>
        {/if}

        <forgotForm.Field name="email">
          {#snippet children(field)}
            {@const errors =
              failure?.errors?.["email"] ??
              unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="forgot-email">Email</Field.Label>
              <Input
                aria-describedby={errors.length ? "forgot-email-error" : undefined}
                aria-invalid={errors.length ? true : undefined}
                autocomplete="email"
                id="forgot-email"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                placeholder="you@example.com"
                type="email"
                value={field.state.value}
              />
              <Field.Description>Use the email you signed up with.</Field.Description>
              {#if errors.length}
                <Field.Error id="forgot-email-error" errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          {/snippet}
        </forgotForm.Field>

        <LoadingButton
          class="w-full"
          disabled={submitting.current}
          loading={submitting.current}
          loadingLabel="Sending…"
          type="submit"
        >
          Send reset link
        </LoadingButton>
      </form>
    {/if}
  </div>

  <p class="mt-6 text-center text-sm leading-6">
    <a class="font-semibold underline underline-offset-4" href="/login">Back to login</a>
  </p>
</AuthShell>
