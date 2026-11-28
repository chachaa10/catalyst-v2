<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import { invalidateAll } from "$app/navigation";

  import {
    Banner,
    ConfirmDialog,
    LiveRegion,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import {
    applicationGuidance,
    offerResponseGuidance
  } from "#lib/ojt/application-guidance.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const application = $derived(data.application);
  const openOffer = $derived(
    application.status === "offered" && application.offerStatus === "open"
  );
  const canWithdraw = $derived(
    !["accepted", "withdrawn", "rejected"].includes(application.status)
  );
  const guidance = $derived(
    applicationGuidance({
      offerStatus: application.offerStatus,
      status: application.status
    })
  );

  let offerDialogOpen = $state(false);
  let pendingResponse = $state<"accept" | "decline">("accept");
  let acceptForm = $state<HTMLFormElement>();
  let declineForm = $state<HTMLFormElement>();
  let withdrawDialogOpen = $state(false);
  let withdrawForm = $state<HTMLFormElement>();
  let withdrawReasonInput = $state<HTMLInputElement>();
  let unknown = $state(false);

  const responseGuidance = $derived(
    offerResponseGuidance({
      companyName: application.companyName,
      postingTitle: application.postingTitle,
      response: pendingResponse
    })
  );

  const backHref = $derived(
    data.search.length > 0
      ? `/student/applications?search=${encodeURIComponent(data.search)}`
      : "/student/applications"
  );

  const askOffer = (response: "accept" | "decline") => {
    pendingResponse = response;
    offerDialogOpen = true;
  };

  const confirmOffer = () => {
    if (pendingResponse === "accept") {
      acceptForm?.requestSubmit();
    } else {
      declineForm?.requestSubmit();
    }
  };

  const confirmWithdraw = (reason: string) => {
    if (withdrawReasonInput) {
      withdrawReasonInput.value = reason;
    }
    withdrawForm?.requestSubmit();
  };

  /** Re-read the record after any answer, so a stale page shows the truth. */
  const enhanceAction: SubmitFunction = () => async ({ result, update }) => {
    unknown = result.type === "error";
    await update();
    await invalidateAll();
  };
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
      <Button href={backHref} size="lg" variant="outline">Back to the applications</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion
    message={form?.notice ?? form?.message ?? (unknown
      ? "The result is unknown. The page reloads the current state."
      : "")}
  />

  {#if unknown}
    <Banner
      description="The connection failed before the answer arrived. The page reloads the current state. Check the state before you answer again."
      title="The answer result is unknown"
      tone="warning"
    />
  {/if}

  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  {#if data.receipt}
    <Banner
      description="Catalyst recorded the application. The receipt is not permission to start OJT."
      title="Application received"
      tone="success"
    />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Application receipt</CardTitle>
      <CardDescription>
        Catalyst recorded this application. The record is the receipt.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      <dl class="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt class="text-muted-foreground">Company</dt>
          <dd class="font-medium text-foreground">{application.companyName}</dd>
        </div>
        <div>
          <dt class="text-muted-foreground">Posting</dt>
          <dd class="font-medium text-foreground">{application.postingTitle}</dd>
        </div>
        <div>
          <dt class="text-muted-foreground">Sent</dt>
          <dd class="font-medium text-foreground">
            {formatManilaDateTime(application.submittedAt)}
          </dd>
        </div>
        <div>
          <dt class="text-muted-foreground">Files</dt>
          <dd class="font-medium text-foreground">
            Resume and adviser-signed endorsement letter
          </dd>
        </div>
      </dl>
      <Banner
        description={guidance.nextAction}
        title={`Next: ${guidance.nextActorLabel}`}
        tone={guidance.nextActor === "none" ? "warning" : "info"}
      />
    </CardContent>
  </Card>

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
            <Button onclick={() => askOffer("accept")} size="lg" type="button">
              Accept the offer
            </Button>
            <Button
              onclick={() => askOffer("decline")}
              size="lg"
              type="button"
              variant="outline"
            >
              Decline the offer
            </Button>
          </div>
          <form
            bind:this={acceptForm}
            action="?/respond"
            class="hidden"
            method="POST"
            use:enhance={enhanceAction}
          >
            <input name="offerId" type="hidden" value={data.offerId} />
            <input name="response" type="hidden" value="accept" />
          </form>
          <form
            bind:this={declineForm}
            action="?/respond"
            class="hidden"
            method="POST"
            use:enhance={enhanceAction}
          >
            <input name="offerId" type="hidden" value={data.offerId} />
            <input name="response" type="hidden" value="decline" />
          </form>
        {:else}
          <Banner
            description="Catalyst cannot find the offer record for this application. Ask the company to send the offer again."
            title="The offer record is missing"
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
            description="Your OJT Adviser checks the initial folder next. This acceptance is not clearance to start OJT."
            title="Offer accepted"
            tone="success"
          />
          <Button href="/student/placement" size="lg">Open the initial folder</Button>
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
          The company sees that you withdrew. The record stays for history.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        <p class="text-sm leading-6 text-foreground">
          Withdrawing closes this application. You cannot undo it. You can apply to another posting.
        </p>
        <Button
          onclick={() => (withdrawDialogOpen = true)}
          size="lg"
          type="button"
          variant="outline"
        >
          Withdraw the application
        </Button>
        <form
          bind:this={withdrawForm}
          action="?/withdraw"
          class="hidden"
          method="POST"
          use:enhance={enhanceAction}
        >
          <input bind:this={withdrawReasonInput} name="reason" type="hidden" />
        </form>
      </CardContent>
    </Card>
  {/if}
</div>

<ConfirmDialog
  bind:open={offerDialogOpen}
  confirmLabel={responseGuidance.confirmLabel}
  description={responseGuidance.detail}
  onConfirm={confirmOffer}
  title={responseGuidance.title}
/>

<ConfirmDialog
  bind:open={withdrawDialogOpen}
  confirmLabel="Withdraw the application"
  danger
  description={`Withdraw your application to ${application.postingTitle} at ${application.companyName}? The company sees that you withdrew. You cannot undo this.`}
  onConfirm={confirmWithdraw}
  reason="required"
  reasonLabel="Reason"
  reasonPlaceholder="Why do you withdraw the application?"
  title="Withdraw this application?"
/>
