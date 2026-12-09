<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { page } from "$app/state";
  import { untrack } from "svelte";

  import { LoadingButton } from "#lib/components/app/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { resetDefaults, resetPasswordSchema } from "#lib/auth/forms.ts";
  import PasswordPolicy from "#lib/ui/password-policy.svelte";

  import type { AuthFormState } from "@/routes/login/form-transport.js";
  import { postAction, stateOf, unique } from "@/routes/login/form-transport.js";
  import AuthShell from "@/components/auth-shell.svelte";

  let { form }: { form: AuthFormState | null | undefined } = $props();
  const token = $derived(page.url.searchParams.get("token"));
  const initial = untrack(() => form ?? null);
  let done = $state(Boolean(initial?.done));
  let status = $state(initial?.status ?? "");

  let failure = $state.raw<AuthFormState | null>(
    initial?.error || initial?.errors ? initial : null
  );

  const resetForm = createForm(() => ({
    defaultValues: resetDefaults,
    onSubmit: async ({ value }) => {
      failure = null;
      const outcome = await postAction("reset", { ...value, token: token ?? "" });

      if (!outcome.ok) {
        failure = { error: outcome.error };

        return;
      }

      const state = stateOf(outcome.result);

      if (state?.error || state?.errors) {
        failure = state;

        return;
      }

      if (state?.done) {
        done = true;
        status = state.status ?? "Password updated. Return to login and sign in.";
      }
    },
    validators: { onBlur: resetPasswordSchema, onSubmit: resetPasswordSchema },
  }));

  const submitting = resetForm.useSelector((state) => state.isSubmitting);
</script>

<AuthShell
  lead="Choose a new password for your account."
  title="Reset password"
>
  <div class="grid gap-5 rounded-xl border border-border bg-card p-5 text-card-foreground sm:p-6">
    {#if done}
      <div class="rounded-lg border border-success/40 bg-success-soft p-4 text-sm leading-6" role="status">
        <p>{status || "Password updated. Return to login and sign in."}</p>
      </div>
    {:else}
      <form
        action="?/reset"
        class="grid gap-5"
        method="post"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          if (!submitting.current) {
            void resetForm.handleSubmit();
          }
        }}
      >
        <input name="token" type="hidden" value={token ?? ""} />
        {#if failure?.error}
          <div class="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm leading-6 text-destructive" role="alert">
            <p>{failure.error}</p>
          </div>
        {/if}

        <resetForm.Field name="password">
          {#snippet children(field)}
            {@const errors =
              failure?.errors?.["password"] ??
              unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="reset-password">New password</Field.Label>
              <Input
                aria-invalid={errors.length ? true : undefined}
                autocomplete="new-password"
                id="reset-password"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="password"
                value={field.state.value}
              />
              <PasswordPolicy value={field.state.value} />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          {/snippet}
        </resetForm.Field>

        <resetForm.Field name="confirmPassword">
          {#snippet children(field)}
            {@const errors =
              failure?.errors?.["confirmPassword"] ??
              unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
            <Field.Field data-invalid={errors.length ? true : undefined}>
              <Field.Label for="reset-confirm">Confirm password</Field.Label>
              <Input
                aria-invalid={errors.length ? true : undefined}
                autocomplete="new-password"
                id="reset-confirm"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="password"
                value={field.state.value}
              />
              {#if errors.length}
                <Field.Error errors={errors.map((message) => ({ message }))} />
              {/if}
            </Field.Field>
          {/snippet}
        </resetForm.Field>

        <LoadingButton
          class="w-full"
          disabled={submitting.current}
          loading={submitting.current}
          loadingLabel="Updating…"
          type="submit"
        >
          Update password
        </LoadingButton>
      </form>
    {/if}
  </div>

  <p class="mt-6 text-center text-sm leading-6">
    <a class="font-semibold underline underline-offset-4" href="/login">Back to login</a>
  </p>
</AuthShell>
