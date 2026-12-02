<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { untrack } from "svelte";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import * as Field from "#lib/components/ui/field/index.js";

  import { saveCompanySchema } from "./schemas.js";
  import type { EmployerScope } from "../employer-scope.js";
  import { employerBody, employerWrite } from "../employer-query.js";
  import type { PageProps } from "./$types";

  type CompanyData = PageProps["data"]["company"];
  type MembershipData = PageProps["data"]["memberships"];
  type CompanyView = NonNullable<Extract<CompanyData, { ok: true }>["value"]>;

  let {
    company,
    initialErrors,
    initialValues,
    onDuplicate,
    queryKey,
    scope,
  }: {
    company: CompanyView | null;
    initialErrors?: Partial<Record<string, string[]>>;
    initialValues?: Record<string, string>;
    onDuplicate?: (name: string) => void;
    queryKey: QueryKey;
    scope: EmployerScope;
  } = $props();

  const defaults = untrack(() => ({
    address: initialValues?.address ?? company?.address ?? "",
    contactEmail: initialValues?.contactEmail ?? company?.contactEmail ?? "",
    name: initialValues?.name ?? company?.name ?? "",
  }));
  const client = useQueryClient();
  let message = $state("");
  let problem = $state("");

  const saveForm = createForm(() => ({
    defaultValues: defaults,
    onSubmit: async ({ value }) => {
      problem = "";
      message = "";
      const result = await employerWrite<
        { company: CompanyData; memberships: MembershipData }
      >({
        action: "save",
        body: employerBody(scope, {
          address: value.address.trim(),
          contactEmail: value.contactEmail.trim(),
          name: value.name.trim(),
        }),
        client,
        optimistic: (current) => {
          if (!current.company.ok || !current.company.value) {
            return current;
          }
          const next: CompanyView = {
            ...current.company.value,
            address: value.address.trim(),
            contactEmail: value.contactEmail.trim(),
            name: value.name.trim(),
          };
          return { ...current, company: { ok: true as const, value: next } };
        },
        queryKey,
        reconcile: (snapshot, raw) => {
          const saved = raw.data as
            | { address: string; contactEmail: string; name: string }
            | undefined;
          if (!saved || !snapshot.company.ok || !snapshot.company.value) {
            return snapshot;
          }
          return {
            ...snapshot,
            company: {
              ok: true as const,
              value: { ...snapshot.company.value, ...saved },
            },
          };
        },
      });
      if (result.ok) {
        message =
          result.outcome.message ??
          (result.outcome.status === "unchanged"
            ? "The company details are already saved. No changes made."
            : "The company record is saved.");
        const duplicateName = result.outcome as typeof result.outcome & {
          duplicateCompanyName?: string;
        };
        if (duplicateName.duplicateCompanyName) {
          onDuplicate?.(duplicateName.duplicateCompanyName);
        }
        return;
      }
      if ("transport" in result) {
        problem = "The result is unknown. Open the company record again.";
        return;
      }
      problem = result.failure.error;
      if (result.failure.duplicateCompanyName) {
        onDuplicate?.(result.failure.duplicateCompanyName);
      }
    },
    validators: { onChange: saveCompanySchema, onSubmit: saveCompanySchema },
  }));
  const submitting = saveForm.useSelector((state) => state.isSubmitting);
  const saveLabel = $derived.by(() => {
    if (submitting.current) {
      return "Saving…";
    }
    return company ? "Save the details" : "Create the company";
  });
</script>

<form
  action="?/save"
  class="grid gap-4"
  method="POST"
  onsubmit={(event) => {
    event.preventDefault();
    if (!submitting.current && !saveForm.state.isSubmitting) {
      void saveForm.handleSubmit();
    }
  }}
>
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="company" type="hidden" value={scope.companyId} />
  <div class="grid gap-3 sm:grid-cols-2">
    <saveForm.Field name="name">
      {#snippet children(field)}
        {@const errors = initialErrors?.name ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="company-name">Company name</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="company-name"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </saveForm.Field>
    <saveForm.Field name="contactEmail">
      {#snippet children(field)}
        {@const errors = initialErrors?.contactEmail ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="company-email">Official email</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="company-email"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            type="email"
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </saveForm.Field>
  </div>
  <saveForm.Field name="address">
    {#snippet children(field)}
      {@const errors = initialErrors?.address ?? field.state.meta.errors.map((entry) => entry?.message ?? "")}
      <Field.Field data-invalid={errors.length ? true : undefined}>
        <Field.Label for="company-address">Address</Field.Label>
        <Input
          aria-invalid={errors.length ? true : undefined}
          id="company-address"
          name={field.name}
          onblur={field.handleBlur}
          oninput={(event) => field.handleChange(event.currentTarget.value)}
          value={field.state.value}
        />
        {#if errors.length}
          <Field.Error errors={errors.map((item) => ({ message: item }))} />
        {/if}
      </Field.Field>
    {/snippet}
  </saveForm.Field>
  <div class="flex justify-end">
    <Button
      disabled={submitting.current}
      type="submit"
      variant="outline"
    >
      {saveLabel}
    </Button>
  </div>
  {#if message}
    <p class="text-[13px] font-medium text-success" role="status">{message}</p>
  {/if}
  {#if problem}
    <p class="text-[13px] font-medium text-destructive" role="alert">{problem}</p>
  {/if}
</form>
