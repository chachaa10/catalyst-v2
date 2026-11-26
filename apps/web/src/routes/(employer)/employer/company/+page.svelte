<script lang="ts">
  import { enhance } from "$app/forms";

  import {
    Banner,
    FileUpload,
    PageHeader,
    StatusBadge
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    companyTone,
    membershipTone,
    statusLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const company = $derived(data.company.ok ? data.company.value : null);
</script>

<svelte:head>
  <title>Company record · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="A registration document proves the organization. It does not prove that you act for it. The Company Auditor checks both."
    title="Company record"
  >
    {#snippet actions()}
      {#if company}
        <StatusBadge
          label={statusLabel(company.status)}
          tone={companyTone[company.status]}
        />
        <StatusBadge
          label={`Access: ${statusLabel(company.membershipStatus)}`}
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
      title="The company record is not available"
      tone="warning"
    />
  {:else if company}
    {#if company.blockedReason}
      <Banner description={company.blockedReason} tone="warning" />
    {/if}

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Company details</CardTitle>
        <CardDescription>
          Use the legal name and address that appear on the registration document.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action="?/save" class="grid gap-4" method="POST" use:enhance>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="grid gap-1.5">
              <Label for="company-name">Company name</Label>
              <Input id="company-name" name="name" value={company.name} />
            </div>
            <div class="grid gap-1.5">
              <Label for="company-email">Official email</Label>
              <Input
                id="company-email"
                name="contactEmail"
                type="email"
                value={company.contactEmail ?? ""}
              />
            </div>
          </div>
          <div class="grid gap-1.5">
            <Label for="company-address">Address</Label>
            <Input id="company-address" name="address" value={company.address} />
          </div>
          <div class="flex justify-end">
            <Button type="submit">Save the company</Button>
          </div>
        </form>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Proof of registration</CardTitle>
        <CardDescription>
          One PDF. The auditor names any item to correct.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if company.evidence.length > 0}
          <ul class="grid gap-2">
            {#each company.evidence as evidence (evidence.label)}
              <li class="rounded-lg border border-border bg-card p-3 text-sm">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-medium text-foreground">{evidence.label}</span>
                  <StatusBadge
                    label={statusLabel(evidence.status)}
                    tone={companyTone[evidence.status]}
                  />
                </div>
                <p class="mt-1 text-[13px] text-muted-foreground">
                  {evidence.file.fileName}
                </p>
                {#if evidence.returnReason}
                  <p class="mt-1 text-[13px] leading-5 text-foreground">
                    Reason: {evidence.returnReason}
                  </p>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}

        <form
          action="?/evidence"
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          use:enhance
        >
          <FileUpload
            description="DTI or SEC document, or the evidence the auditor named. One PDF, up to 10 MB."
            id="registration"
            label="Registration document"
            name="file"
          />
          <div class="flex justify-end">
            <Button type="submit" variant="outline">Send the evidence</Button>
          </div>
        </form>
      </CardContent>
    </Card>

    {#if company.membershipStatus === "none"}
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Join an existing company</CardTitle>
          <CardDescription>
            Request access to an existing record. The auditor checks that you act for the company.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action="?/join" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
            <div class="grid gap-1.5">
              <Label for="join-name">Company name</Label>
              <Input class="w-72" id="join-name" name="companyName" />
            </div>
            <Button type="submit" variant="outline">Request access</Button>
          </form>
        </CardContent>
      </Card>
    {/if}
  {/if}
</div>
