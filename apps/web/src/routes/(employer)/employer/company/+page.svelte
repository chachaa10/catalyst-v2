<script lang="ts">
  import { enhance } from "$app/forms";

  import {
    Banner,
    FileUpload,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    checkStateLabel,
    checkStateTone,
    membershipTone,
    statusLabel,
  } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const company = $derived(data.company.ok ? data.company.value : null);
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

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  {#if form?.duplicateCompanyName}
    <Card>
      <CardHeader class="gap-1">
        <h2 class="text-lg font-semibold" id="duplicate-company">
          This company is already on record
        </h2>
        <CardDescription>
          The school holds one record for one company. Ask to join the existing
          record. An Admin decides your access.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action="?/join" class="grid gap-3" method="POST" use:enhance>
          <input name="actorName" type="hidden" value={data.accountName} />
          <input
            name="companyName"
            type="hidden"
            value={form.duplicateCompanyName}
          />
          <div class="flex justify-end">
            <Button class="w-full sm:w-auto" type="submit">
              Ask to join {form.duplicateCompanyName}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  {/if}

  {#if !data.company.ok}
    <Banner
      description={data.company.failure.message}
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
              label={checkStateLabel(company.checks[0].state)}
              tone={checkStateTone(company.checks[0].state)}
            />
            <dl class="grid gap-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <dt class="text-muted-foreground">Decision owner</dt>
                <dd class="text-foreground">
                  {company.checks[0].ownerName ?? "Waiting for a Company Auditor"}
                </dd>
              </div>
              {#if company.checks[0].reason}
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <dt class="text-muted-foreground">Reason</dt>
                  <dd class="text-foreground">{company.checks[0].reason}</dd>
                </div>
              {/if}
            </dl>
            <form
              action="?/evidence"
              class="grid gap-3"
              enctype="multipart/form-data"
              method="POST"
              use:enhance
            >
              <FileUpload
                description="DTI or SEC document. One PDF, up to 10 MB."
                id="registration"
                label="Proof of registration"
                name="file"
              />
              <div class="flex justify-end">
                <Button class="w-full sm:w-auto" type="submit" variant="outline">
                  Send the registration
                </Button>
              </div>
            </form>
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
              label={checkStateLabel(company.checks[1].state)}
              tone={checkStateTone(company.checks[1].state)}
            />
            <dl class="grid gap-2 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <dt class="text-muted-foreground">Decision owner</dt>
                <dd class="text-foreground">
                  {company.checks[1].ownerName ?? "Waiting for a Company Auditor"}
                </dd>
              </div>
              {#if company.checks[1].reason}
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <dt class="text-muted-foreground">Reason</dt>
                  <dd class="text-foreground">{company.checks[1].reason}</dd>
                </div>
              {/if}
            </dl>
            <form
              action="?/representative"
              class="grid gap-3"
              enctype="multipart/form-data"
              method="POST"
              use:enhance
            >
              <FileUpload
                description="A company email, a signed authority letter, or the confirmation that the auditor names. One PDF, up to 10 MB."
                id="authority"
                label="Authority evidence"
                name="file"
              />
              <div class="flex justify-end">
                <Button class="w-full sm:w-auto" type="submit" variant="outline">
                  Send the authority evidence
                </Button>
              </div>
            </form>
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
      <form action="?/save" class="grid gap-4" method="POST" use:enhance>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="company-name">Company name</Label>
            <Input id="company-name" name="name" value={company?.name ?? ""} />
          </div>
          <div class="grid gap-1.5">
            <Label for="company-email">Official email</Label>
            <Input
              id="company-email"
              name="contactEmail"
              type="email"
              value={company?.contactEmail ?? ""}
            />
          </div>
        </div>
        <div class="grid gap-1.5">
          <Label for="company-address">Address</Label>
          <Input id="company-address" name="address" value={company?.address ?? ""} />
        </div>
        <div class="flex justify-end">
          <Button type="submit" variant="outline">
            {company ? "Save the details" : "Create the company"}
          </Button>
        </div>
      </form>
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
      {#if !data.memberships.ok}
        <Banner description={data.memberships.failure.message} tone="warning" />
      {:else if data.memberships.value.length > 0}
        <div class="grid gap-2">
          {#each data.memberships.value as request (request.id)}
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

      <form action="?/join" class="grid gap-3 border-t border-border pt-4" method="POST" use:enhance>
        <input name="actorName" type="hidden" value={data.accountName} />
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="grid gap-1.5">
            <Label for="join-company">Company name</Label>
            <Input
              id="join-company"
              name="companyName"
              placeholder={data.accountName || "Your company"}
            />
          </div>
          <div class="grid gap-1.5">
            <Label for="join-account">Your account</Label>
            <Input disabled id="join-account" value={data.accountName} />
            <p class="text-[13px] text-muted-foreground">
              The Admin sees this name with the request.
            </p>
          </div>
        </div>
        <div class="flex justify-end">
          <Button class="w-full sm:w-auto" type="submit" variant="outline">
            Ask to join the company
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>

  <Banner
    description="The school alone signs the MOA and clears a student to start OJT. This screen holds no school signature, no clearance, and no OJT decision."
    tone="info"
  />
</div>
