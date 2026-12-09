<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import EyeIcon from "@lucide/svelte/icons/eye";
  import EyeOffIcon from "@lucide/svelte/icons/eye-off";
  import { untrack } from "svelte";

  import { LoadingButton } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { signInDefaults, signInSchema } from "#lib/auth/forms.ts";

  import type { AuthFormState } from "./form-transport.js";
  import { postAction, stateOf, unique } from "./form-transport.js";

  let {
    form: initialForm,
    switchToSignUp,
  }: {
    form: AuthFormState | null | undefined;
    switchToSignUp: () => void;
  } = $props();

  const initial = untrack(() => initialForm ?? null);

  let failure = $state.raw<AuthFormState | null>(
    initial?.error || initial?.errors ? initial : null
  );

  let status = $state("");
  let resend = $state("");
  let showPassword = $state(false);

  const signInForm = createForm(() => ({
    defaultValues: {
      identifier: initial?.values?.["identifier"] ?? signInDefaults.identifier,
      password: signInDefaults.password,
    },
    onSubmit: async ({ formApi, value }) => {
      failure = null;
      status = "Signing in…";
      resend = "";
      const sent = await postAction("signIn", value);

      if (!sent.ok) {
        failure = { error: sent.error };
        status = "";

        return;
      }

      const state =
        sent.result === undefined ? null : stateOf(sent.result);

      if (state?.error || state?.errors) {
        failure = state;
        status = "";

        return;
      }

      formApi.reset(signInDefaults);
      status = "";
    },
    validators: { onBlur: signInSchema, onSubmit: signInSchema },
  }));

  const submitting = signInForm.useSelector((state) => state.isSubmitting);

  const resendVerification = async () => {
    const { identifier } = signInForm.state.values;

    if (!identifier) {
      return;
    }

    const sent = await postAction("resend", { identifier });

    if (!sent.ok) {
      resend =
        sent.error ?? "The service is unavailable. Try again.";

      return;
    }

    const state =
      sent.result === undefined ? null : stateOf(sent.result);

    resend =
      state?.error ??
      "If the account needs verification, an email is on the way.";
  };
</script>

<div class="grid gap-5">
  <form
    action="?/signIn"
    class="grid gap-5"
    method="post"
    novalidate
    onsubmit={(event) => {
      event.preventDefault();
      if (!submitting.current) {
        void signInForm.handleSubmit();
      }
    }}
  >
    {#if failure?.error}
      <div class="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm leading-6 text-destructive" role="alert">
        <p>{failure.error}</p>
        {#if failure.emailNotVerified}
          <div class="mt-3">
            <Button
              class="min-h-11 text-sm font-semibold underline underline-offset-4"
              onclick={resendVerification}
              type="button"
              variant="link"
            >
              Resend verification email
            </Button>
            {#if resend}
              <p class="mt-2 text-xs leading-5" role="status">{resend}</p>
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    <signInForm.Field name="identifier">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["identifier"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-in-identifier">Email or Student Number</Field.Label>
          <Input
            aria-describedby={errors.length ? "sign-in-identifier-error" : undefined}
            aria-invalid={errors.length ? true : undefined}
            autocomplete="username"
            id="sign-in-identifier"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="12341234 or acme@company.com"
            type="text"
            value={field.state.value}
          />
          <Field.Description>
            Students use their student number. Staff and employers use their email.
          </Field.Description>
          {#if errors.length}
            <Field.Error id="sign-in-identifier-error" errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signInForm.Field>

    <signInForm.Field name="password">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["password"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-in-password">Password</Field.Label>
          <div class="relative">
            <Input
              aria-describedby={errors.length ? "sign-in-password-error" : undefined}
              aria-invalid={errors.length ? true : undefined}
              autocomplete="current-password"
              class="pr-12"
              id="sign-in-password"
              name={field.name}
              onblur={field.handleBlur}
              oninput={(event) => field.handleChange(event.currentTarget.value)}
              placeholder="Your password"
              type={showPassword ? "text" : "password"}
              value={field.state.value}
            />
            <Button
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              class="absolute inset-y-0 right-0 h-full w-11 rounded-r-lg text-muted-foreground"
              onclick={() => (showPassword = !showPassword)}
              size="icon"
              type="button"
              variant="ghost"
            >
              {#if showPassword}
                <EyeOffIcon class="size-4" aria-hidden="true" />
              {:else}
                <EyeIcon class="size-4" aria-hidden="true" />
              {/if}
            </Button>
          </div>
          {#if errors.length}
            <Field.Error id="sign-in-password-error" errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signInForm.Field>

    <div class="flex justify-end">
      <a class="min-h-11 text-sm font-semibold inline-flex items-center" href="/forgot-password">
        Forgot password?
      </a>
    </div>

    <LoadingButton
      class="w-full"
      disabled={submitting.current}
      loading={submitting.current}
      loadingLabel="Signing in…"
      type="submit"
    >
      Sign in
    </LoadingButton>
  </form>

  <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>

  <div class="border-t border-border pt-6">
    <p class="text-sm text-muted-foreground">
      New here?
      <Button
        class="min-h-11 font-semibold underline underline-offset-4"
        onclick={switchToSignUp}
        type="button"
        variant="link"
      >
        Create a company account
      </Button>
    </p>
    <p class="mt-3 text-xs leading-5 text-muted-foreground">
      Students, advisers, and auditors receive accounts from the OJT office.
    </p>
  </div>
</div>
