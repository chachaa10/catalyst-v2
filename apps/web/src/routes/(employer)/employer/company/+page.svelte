<script lang="ts">
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { untrack } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import {
    checkStateLabel,
    checkStateTone,
    membershipTone,
    statusLabel,
  } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import CompanyUploadForm from "./company-upload-form.svelte";
  import JoinCompanyForm from "./join-company-form.svelte";
  import SaveCompanyForm from "./save-company-form.svelte";
  import { employerOptions } from "@/routes/(employer)/employer/employer-query.js";

  let { data, form }: PageProps = $props();

  const actionFormSchema = z
    .object({
      duplicateCompanyName: z.string().nullable().optional(),
      error: z.string().optional(),
      errors: z.record(z.string(), z.array(z.string())).optional(),
      outcome: z
        .object({
          duplicateCompanyName: z.string().nullable().optional(),
          message: z.string().optional(),
        })
        .optional(),
      values: z.record(z.string(), z.string()).optional(),
    })
    .catch({});

  const client = useQueryClient();
  const scope = $derived(data.scope);

  const options = $derived(
    employerOptions({
      client,
      initialData: { company: data.company, memberships: data.memberships },
      params: {},
      parts: ["company"],
      scope,
      url: "/employer/data/company",
    })
  );

  const query = createQuery(() => options);
  const queryKey = untrack(() => options.queryKey);

  const confirmed: {
    company: PageProps["data"]["company"];
    memberships: PageProps["data"]["memberships"];
  } = $derived(query.data ?? { company: data.company, memberships: data.memberships });

  const company = $derived(confirmed.company.ok ? confirmed.company.value : null);

  const registration = $derived(company?.checks[0]);

  const authority = $derived(company?.checks[1]);

  const membershipRows = $derived(
    confirmed.memberships.ok ? confirmed.memberships.value : []
  );

  const actionForm = $derived(actionFormSchema.parse(form));

  let duplicateName = $state<string | null>(null);

  const duplicate = $derived.by(() => {
    if (duplicateName) {
      return duplicateName;
    }

    if (actionForm.duplicateCompanyName !== undefined) {
      return actionForm.duplicateCompanyName;
    }

    return actionForm.outcome?.duplicateCompanyName ?? null;
  });

  const notice = $derived(actionForm.outcome?.message ?? "");

  const failure = $derived(actionForm.error ?? "");

  const fieldErrors = $derived(actionForm.errors);

  const fieldValues = $derived(actionForm.values);

  const statusTone = $derived.by(() => {
    if (company?.status === "verified") {
      return "success" as const;
    }

    if (company?.status === "rejected" || company?.status === "suspended") {
      return "danger" as const;
    }

    return company?.status === "pending" ? ("warning" as const) : ("neutral" as const);
  });
</script>

<svelte:head>
  <title>Company record · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Two separate checks decide whether this company can recruit in Catalyst. The company identity must pass, and the person who acts for it must pass."
    title="Company record"
  >
    {#snippet actions()}
      {#if company}
        <StatusBadge
          label={`Company: ${statusLabel(company.status)}`}
          tone={statusTone}
        />
        <StatusBadge
          label={`Your access: ${statusLabel(company.representativeStatus)}`}
          tone={membershipTone[company.membershipStatus]}
        />
      {/if}
    {/snippet}
  </PageHeader>

  {#if failure}
    <Banner description={failure} tone="error" />
  {/if}
  {#if notice}
    <Banner description={notice} tone="success" />
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The company record could not refresh. Reopen the company record to check the checks."
      title="The refresh failed"
      tone="warning"
    />
  {/if}

  {#if duplicate}
    <Card>
      <CardHeader class="gap-1">
        <h2 class="text-lg font-semibold" id="duplicate-company">
          This company is already on record
        </h2>
        <CardDescription>
          {actionForm.outcome?.message ??
          `The school already holds ${duplicate} at that address.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <JoinCompanyForm
          actorName={data.accountName}
          buttonLabel={`Ask to join ${duplicate}`}
          fixedCompany={duplicate}
          {queryKey}
          {scope}
        />
      </CardContent>
    </Card>
  {/if}

  {#if !confirmed.company.ok}
    <Banner
      description={confirmed.company.failure.message}
      title="No company record yet"
      tone="info"
    />
  {:else if company}
    {#if company.blockedReason}
      <Banner
        description={company.blockedReason}
        title="Recruitment stays closed"
        tone="warning"
      />
    {:else}
      <Banner
        description="Both checks passed. You can publish a posting for your program."
        title="Recruitment is open"
        tone="success"
      />
    {/if}

    <div class="grid gap-4 sm:grid-cols-2">
      <section aria-labelledby="check-company-registration" class="min-w-0">
        <Card>
          <CardHeader class="gap-1">
            <h2
              class="text-base font-semibold"
              id="check-company-registration"
            >
              Check 1 · Company registration
            </h2>
            <CardDescription>
              Proof of registration. The Company Auditor compares the document
              with the legal details.
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            <StatusBadge
              label={checkStateLabel(registration?.state ?? "missing")}
              tone={checkStateTone(registration?.state ?? "missing")}
            />
            <dl class="grid gap-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <dt class="text-muted-foreground">Decision owner</dt>
                <dd class="text-foreground">
                  {registration?.ownerName ?? "Waiting for a Company Auditor"}
                </dd>
              </div>
              {#if registration?.reason}
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <dt class="text-muted-foreground">Reason</dt>
                  <dd class="text-foreground">{registration?.reason}</dd>
                </div>
              {/if}
            </dl>
            <CompanyUploadForm
              action="evidence"
              buttonLabel="Send the registration"
              description="DTI or SEC document. One PDF, up to 10 MB."
              id="registration"
              label="Proof of registration"
              {queryKey}
              {scope}
            />
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="check-representative-authority" class="min-w-0">
        <Card>
          <CardHeader class="gap-1">
            <h2
              class="text-base font-semibold"
              id="check-representative-authority"
            >
              Check 2 · Representative authority
            </h2>
            <CardDescription>
              Authority evidence. A registration document proves the
              organization, not your authority to act for it.
            </CardDescription>
          </CardHeader>
          <CardContent class="space-y-3">
            <StatusBadge
              label={checkStateLabel(authority?.state ?? "missing")}
              tone={checkStateTone(authority?.state ?? "missing")}
            />
            <dl class="grid gap-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <dt class="text-muted-foreground">Decision owner</dt>
                <dd class="text-foreground">
                  {authority?.ownerName ?? "Waiting for a Company Auditor"}
                </dd>
              </div>
              {#if authority?.reason}
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <dt class="text-muted-foreground">Reason</dt>
                  <dd class="text-foreground">{authority?.reason}</dd>
                </div>
              {/if}
            </dl>
            <CompanyUploadForm
              action="representative"
              buttonLabel="Send the authority evidence"
              description="A company email, a signed authority letter, or the confirmation that the auditor names. One PDF, up to 10 MB."
              id="authority"
              label="Authority evidence"
              {queryKey}
              {scope}
            />
          </CardContent>
        </Card>
      </section>
    </div>

    {#if company.evidence.length > 0}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Evidence on record</CardTitle>
        </CardHeader>
        <CardContent class="grid gap-2">
          {#each company.evidence as evidence (evidence.label)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
              <span class="text-sm text-foreground">{evidence.label}</span>
              <StatusBadge
                label={statusLabel(evidence.status)}
                tone="neutral"
              />
              {#if evidence.returnReason}
                <p class="w-full text-[13px] text-foreground">
                  Reason: {evidence.returnReason}
                </p>
              {/if}
            </div>
          {/each}
        </CardContent>
      </Card>
    {/if}
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Company details</CardTitle>
      <CardDescription>
        Use the legal name and address that appear on the registration document. A new
        company waits for the Company Auditor.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <SaveCompanyForm
        {company}
        {...(fieldErrors ? { initialErrors: fieldErrors } : {})}
        {...(fieldValues ? { initialValues: fieldValues } : {})}
        {queryKey}
        {scope}
        onDuplicate={(name) => (duplicateName = name)}
      />
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Your company access</CardTitle>
      <CardDescription>
        An Admin decides each request. A request grants nothing on its own, so publishing
        still waits for the decision.
      </CardDescription>
    </CardHeader>
    <CardContent class="grid gap-4">
      {#if "failure" in confirmed.memberships}
        <Banner description={confirmed.memberships.failure.message} tone="warning" />
      {:else if membershipRows.length > 0}
        <div class="grid gap-2">
          {#each membershipRows as request (request.id)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">
                  {request.companyName}
                </p>
                <p class="text-[13px] text-muted-foreground">
                  Asked {formatManilaDate(request.requestedAt)}
                  {#if request.decidedAt}
                    · decided {formatManilaDate(request.decidedAt)}
                  {/if}
                </p>
              </div>
              <StatusBadge label={statusLabel(request.status)} tone={membershipTone[request.status]} />
            </div>
            {#if request.reason}
              <p class="text-[13px] leading-5 text-muted-foreground">
                {request.reason}
              </p>
            {/if}
          {/each}
        </div>
      {/if}

      <div class="grid gap-3 border-t border-border pt-4">
        <div class="grid gap-1.5">
          <p class="text-sm font-semibold text-foreground">Your account</p>
          <p class="text-[13px] text-muted-foreground">
            {data.accountName || "Your account"} · the Admin sees this name with the request.
          </p>
        </div>
        <JoinCompanyForm
          actorName={data.accountName}
          buttonLabel="Ask to join the company"
          {queryKey}
          {scope}
        />
      </div>
    </CardContent>
  </Card>

  <Banner
    description="The school alone signs the MOA and clears a student to start OJT. This screen holds no school signature, no clearance, and no OJT decision."
    tone="info"
  />
</div>
