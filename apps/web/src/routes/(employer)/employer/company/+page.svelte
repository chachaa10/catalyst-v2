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
  import { membershipTone, statusLabel } from "#lib/ojt/format.js";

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
      <Card>
        <CardHeader class="gap-1">
          <CardTitle class="text-base font-semibold">
            Check 1 · Company identity
          </CardTitle>
          <CardDescription>
            The Company Auditor compares the registration document with the legal details.
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-3">
          <StatusBadge
            label={statusLabel(company.status)}
            tone={statusTone}
          />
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
              <Button type="submit" variant="outline">Send the registration</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="gap-1">
          <CardTitle class="text-base font-semibold">
            Check 2 · Your authority
          </CardTitle>
          <CardDescription>
            A registration document proves the organization, not your authority to act for it.
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-3">
          <StatusBadge
            label={statusLabel(company.representativeStatus)}
            tone={membershipTone[company.membershipStatus]}
          />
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
              <Button type="submit" variant="outline">Send the authority evidence</Button>
            </div>
          </form>
        </CardContent>
      </Card>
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

  <Banner
    description="The school alone signs the MOA and clears a student to start OJT. This screen holds no school signature, no clearance, and no OJT decision."
    tone="info"
  />
</div>
