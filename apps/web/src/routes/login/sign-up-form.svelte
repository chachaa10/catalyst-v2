<script lang="ts">
  import type { ActionResult } from "$app/forms";
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";

  import { LoadingButton } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { signUpDefaults, signUpSchema } from "#lib/auth/forms.ts";
  import PasswordPolicy from "#lib/ui/password-policy.svelte";

  import type { AuthFormState } from "./form-transport.js";
  import { postAction, stateOf, unique } from "./form-transport.js";

  let {
    form: initialForm,
    switchToSignIn,
  }: {
    form: AuthFormState | null | undefined;
    switchToSignIn: () => void;
  } = $props();

  const isActionResult = (value: unknown): value is ActionResult =>
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof value.type === "string";

  const initial = untrack(() => initialForm ?? null);
  let done = $state(Boolean(initial?.accountCreated));

  let failure = $state.raw<AuthFormState | null>(
    initial?.error || initial?.errors ? initial : null
  );

  let status = $state(initial?.status ?? "");

  const signUpForm = createForm(() => ({
    defaultValues: {
      ...signUpDefaults,
      acceptTerms: initial?.values?.["acceptTerms"] === "true",
      address: initial?.values?.["address"] ?? signUpDefaults.address,
      companyName: initial?.values?.["companyName"] ?? signUpDefaults.companyName,
      contactName: initial?.values?.["contactName"] ?? signUpDefaults.contactName,
      email: initial?.values?.["email"] ?? signUpDefaults.email,
      industry: initial?.values?.["industry"] ?? signUpDefaults.industry,
    },
    onSubmit: async ({ value }) => {
      failure = null;
      status = "Creating account…";
      const sent = await postAction("signUp", value);

      if (!sent.ok) {
        failure = { error: sent.error };
        status = "";

        return;
      }

      const state = isActionResult(sent.result) ? stateOf(sent.result) : null;

      if (state?.error || state?.errors) {
        failure = state;
        status = "";

        return;
      }

      if (state?.accountCreated) {
        done = true;
        status =
          state.status ??
          "Account created. Check your email for a verification link.";
      }
    },
    validators: { onBlur: signUpSchema, onSubmit: signUpSchema },
  }));

  const submitting = signUpForm.useSelector((state) => state.isSubmitting);
</script>

{#if done}
  <div class="rounded-lg border border-success/40 bg-success-soft p-4 text-sm leading-6" role="status">
    <p>{status || "Account created. Check your email for a verification link."}</p>
  </div>
{:else}
  <form
    action="?/signUp"
    class="grid gap-5"
    method="post"
    novalidate
    onsubmit={(event) => {
      event.preventDefault();
      if (!submitting.current) {
        void signUpForm.handleSubmit();
      }
    }}
  >
    {#if failure?.error}
      <div class="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm leading-6 text-destructive" role="alert">
        <p>{failure.error}</p>
      </div>
    {/if}

    <signUpForm.Field name="companyName">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["companyName"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-up-company">Company name</Field.Label>
          <Input
            aria-describedby={errors.length ? "sign-up-company-error" : undefined}
            aria-invalid={errors.length ? true : undefined}
            autocomplete="organization"
            id="sign-up-company"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Acme Corporation"
            type="text"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error id="sign-up-company-error" errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <signUpForm.Field name="contactName">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["contactName"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-up-contact">Contact person</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            autocomplete="name"
            id="sign-up-contact"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Maria Santos"
            type="text"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <signUpForm.Field name="email">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["email"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-up-email">Work email</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            autocomplete="email"
            id="sign-up-email"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="you@company.com"
            type="email"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <signUpForm.Field name="password">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["password"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-up-password">Password</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            autocomplete="new-password"
            id="sign-up-password"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Create a strong password"
            type="password"
            value={field.state.value}
          />
          <PasswordPolicy value={field.state.value} />
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <signUpForm.Field name="industry">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["industry"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-up-industry">Industry</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            autocomplete="off"
            id="sign-up-industry"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Information technology"
            type="text"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <signUpForm.Field name="address">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["address"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="sign-up-address">Office address</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            autocomplete="street-address"
            id="sign-up-address"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder="Street, city, province"
            type="text"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <signUpForm.Field name="acceptTerms">
      {#snippet children(field)}
        {@const errors =
          failure?.errors?.["acceptTerms"] ??
          unique(field.state.meta.errors.map((entry) => entry?.message ?? ""))}
        <Field.Field
          data-invalid={errors.length ? true : undefined}
          orientation="horizontal"
        >
          
          <Checkbox
            aria-invalid={errors.length ? true : undefined}
            checked={field.state.value}
            class="size-4 rounded border-border accent-primary"
            id="sign-up-terms"
            name={field.name}
            value="on"
            onCheckedChange={(checked) => field.handleChange(checked === true)}
          />
          <Field.Label class="font-normal" for="sign-up-terms">
            I accept the terms of the internship partnership.
          </Field.Label>
          {#if errors.length}
            <Field.Error errors={errors.map((message) => ({ message }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </signUpForm.Field>

    <LoadingButton
      class="w-full"
      disabled={submitting.current}
      loading={submitting.current}
      loadingLabel="Creating account…"
      type="submit"
    >
      Create company account
    </LoadingButton>
  </form>
{/if}

<div aria-atomic="true" class={status && !done ? "text-sm text-muted-foreground" : "sr-only"} role="status">{status}</div>

<div class="border-t border-border pt-6">
  <p class="text-sm text-muted-foreground">
    Have an account?
    <Button
      class="min-h-11 font-semibold underline underline-offset-4"
      onclick={switchToSignIn}
      type="button"
      variant="link"
    >
      Sign in
    </Button>
  </p>
</div>
