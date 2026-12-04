<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import * as Field from "#lib/components/ui/field/index.js";

  import type { OwnMembershipView } from "#lib/ojt/views.js";

  import { joinCompanySchema } from "./schemas.js";
  import type { EmployerScope } from "@/routes/(employer)/employer/employer-scope.js";
  import { employerBody, employerWrite } from "@/routes/(employer)/employer/employer-query.js";
  import type { PageProps } from "./$types";

  type CompanyData = PageProps["data"]["company"];

  type MembershipData = PageProps["data"]["memberships"];

  let {
    actorName,
    buttonLabel,
    fixedCompany = null,
    queryKey,
    scope,
  }: {
    actorName: string;
    buttonLabel: string;
    fixedCompany?: string | null;
    queryKey: QueryKey;
    scope: EmployerScope;
  } = $props();

  const client = useQueryClient();
  let message = $state("");
  let problem = $state("");

  const joinForm = createForm(() => ({
    defaultValues: {
      actorName,
      companyName: fixedCompany ?? "",
    },
    onSubmit: async ({ value }) => {
      problem = "";
      message = "";

      const result = await employerWrite<
        { company: CompanyData; memberships: MembershipData }
      >({
        action: "join",
        body: employerBody(scope, { ...value, companyName: value.companyName.trim() }),
        client,
        optimistic: (current) => ({
          ...current,
          memberships: {
            ok: true as const,
            value: [
              {
                companyName: value.companyName.trim(),
                decidedAt: null,
                id: "pending-membership",
                reason: null,
                requestedAt: new Date().toISOString(),
                status: "pending",
              } satisfies OwnMembershipView,
              ...(current.memberships.ok ? current.memberships.value : []),
            ],
          },
        }),
        queryKey,
      });

      if ("outcome" in result && result.outcome !== undefined) {
        message = result.outcome.message ?? "The request is on record.";

        return;
      }

      if ("failure" in result && result.failure !== undefined) {
        problem = result.failure.error;

        return;
      }

      problem = "The result is unknown. Open the company record again.";
    },
    validators: { onSubmit: joinCompanySchema },
  }));

  const submitting = joinForm.useSelector((state) => state.isSubmitting);
</script>

<form
  action="?/join"
  class="grid gap-3"
  method="POST"
  onsubmit={(event) => {
    event.preventDefault();
    if (!submitting.current && !joinForm.state.isSubmitting) {
      void joinForm.handleSubmit();
    }
  }}
>
  <input name="actorName" type="hidden" value={actorName} />
  <input name="assignment" type="hidden" value={scope.assignmentId} />
  <input name="company" type="hidden" value={scope.companyId} />
  {#if fixedCompany}
    <input name="companyName" type="hidden" value={fixedCompany} />
  {:else}
    <joinForm.Field name="companyName">
      {#snippet children(field)}
        {@const errors = field.state.meta.errors.map((entry) => entry?.message ?? "")}
        <Field.Field data-invalid={errors.length ? true : undefined}>
          <Field.Label for="join-company">Company name</Field.Label>
          <Input
            aria-invalid={errors.length ? true : undefined}
            id="join-company"
            name={field.name}
            onblur={field.handleBlur}
            oninput={(event) => field.handleChange(event.currentTarget.value)}
            placeholder={actorName || "Your company"}
            value={field.state.value}
          />
          {#if errors.length}
            <Field.Error errors={errors.map((item) => ({ message: item }))} />
          {/if}
        </Field.Field>
      {/snippet}
    </joinForm.Field>
  {/if}
  <div class="flex justify-end">
    <Button
      class="w-full sm:w-auto"
      disabled={submitting.current}
      type="submit"
      variant="outline"
    >
      {submitting.current ? "Sending…" : buttonLabel}
    </Button>
  </div>
  {#if message}
    <p class="text-[13px] font-medium text-success" role="status">{message}</p>
  {/if}
  {#if problem}
    <p class="text-[13px] font-medium text-destructive" role="alert">{problem}</p>
  {/if}
</form>
