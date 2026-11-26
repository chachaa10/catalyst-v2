<script lang="ts">
  import { enhance } from "$app/forms";

  import { Banner, PageHeader, StatusBadge } from "#lib/components/app/index.js";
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
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const application = $derived(data.application);
  const openOffer = $derived(application.offerStatus === "open");
  const canWithdraw = $derived(
    !["accepted", "withdrawn", "rejected"].includes(application.status)
  );
</script>

<svelte:head>
  <title>{application.postingTitle} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${application.companyName} · sent ${formatManilaDateTime(application.submittedAt)}`}
    title={application.postingTitle}
  >
    {#snippet actions()}
      <StatusBadge
        label={statusLabel(application.status)}
        tone={applicationTone[application.status]}
      />
      <Button href="/student/applications" variant="outline">Back to the applications</Button>
    {/snippet}
  </PageHeader>

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The answer</CardTitle>
      <CardDescription>
        A company offer is not clearance to start. The adviser checks the initial folder.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      {#if openOffer}
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge label="Offer open" tone="warning" />
          {#if application.offerDeadline}
            <span class="text-[13px] text-muted-foreground">
              Answer by {formatManilaDate(application.offerDeadline)}
            </span>
          {/if}
        </div>
        {#if data.offerId}
          <div class="flex flex-wrap gap-2">
            <form action="?/respond" method="POST" use:enhance>
              <input name="offerId" type="hidden" value={data.offerId} />
              <input name="response" type="hidden" value="accept" />
              <Button type="submit">Accept the offer</Button>
            </form>
            <form action="?/respond" method="POST" use:enhance>
              <input name="offerId" type="hidden" value={data.offerId} />
              <input name="response" type="hidden" value="decline" />
              <Button type="submit" variant="outline">Decline the offer</Button>
            </form>
          </div>
        {:else}
          <Banner
            description="The server does not publish the offer id on this application yet, so Catalyst cannot record an answer. Nothing changed. Ask your adviser which step comes next."
            title="The offer answer is not open yet"
            tone="warning"
          />
        {/if}
      {:else if application.offerStatus}
        <StatusBadge
          label={`Offer ${statusLabel(application.offerStatus)}`}
          tone={offerTone[application.offerStatus]}
        />
        {#if application.status === "accepted"}
          <Banner
            description="Ask the company for the signed acceptance form. Then send the initial folder to your adviser."
            tone="info"
          />
          <Button href="/student/placement">Open the initial folder</Button>
        {/if}
      {:else}
        <p class="text-sm text-muted-foreground">
          The company has not sent an offer yet. The company answers first.
        </p>
      {/if}

      {#if application.interview}
        <div class="rounded-lg border border-border bg-muted/50 p-3 text-sm">
          <p class="font-semibold text-foreground">Interview</p>
          <p class="text-muted-foreground">
            {formatManilaDateTime(application.interview.scheduledAt)} ·
            {application.interview.mode}
          </p>
          {#if application.interview.notes}
            <p class="text-muted-foreground">{application.interview.notes}</p>
          {/if}
        </div>
      {/if}

      {#if application.rejectionReason}
        <Banner
          description={application.rejectionReason}
          title="The company did not continue"
          tone="warning"
        />
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Your files</CardTitle>
      <CardDescription>
        The company reads the resume and the endorsement letter. It never reads your folder or your journal.
      </CardDescription>
    </CardHeader>
    <CardContent class="grid gap-2 text-sm">
      <p class="text-foreground">Resume attached</p>
      {#if application.endorsementDocumentId}
        <p class="text-foreground">Endorsement letter attached</p>
      {/if}
      <p class="text-[13px] text-muted-foreground">
        Consent recorded {formatManilaDateTime(application.consentAt)}. A download needs the
        audited private file route, so this screen shows no file link.
      </p>
    </CardContent>
  </Card>

  {#if canWithdraw}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Withdraw the application</CardTitle>
        <CardDescription>
          State the reason. The company sees that you withdrew.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action="?/withdraw" class="grid gap-3" method="POST" use:enhance>
          <div class="grid gap-1.5">
            <Label for="withdraw-reason">Reason</Label>
            <Input id="withdraw-reason" name="reason" />
          </div>
          <div class="flex justify-end">
            <Button type="submit" variant="outline">Withdraw</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  {/if}
</div>
