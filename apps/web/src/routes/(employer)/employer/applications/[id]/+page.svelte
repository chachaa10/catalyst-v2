<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import { invalidateAll } from "$app/navigation";

  import {
    Banner,
    ConfirmDialog,
    LiveRegion,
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
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import {
    employerActionConfirm,
    employerNextAction
  } from "#lib/ojt/employer-application-guidance.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const application = $derived(data.application);
  const closed = $derived(
    application.status === "rejected" || application.status === "withdrawn"
  );
  const openOffer = $derived(
    application.status === "offered" && application.offerStatus === "open"
  );
  const next = $derived(
    employerNextAction({
      offerDeadline: application.offerDeadline
        ? formatManilaDate(application.offerDeadline)
        : null,
      offerStatus: application.offerStatus,
      status: application.status
    })
  );

  let unknown = $state(false);
  let offerDialogOpen = $state(false);
  let offerForm = $state<HTMLFormElement>();
  let offerDeadlineValue = $state("");
  let offerProblem = $state("");
  let rejectDialogOpen = $state(false);
  let rejectForm = $state<HTMLFormElement>();
  let rejectNoteInput = $state<HTMLInputElement>();
  let withdrawDialogOpen = $state(false);
  let withdrawForm = $state<HTMLFormElement>();
  let withdrawReasonInput = $state<HTMLInputElement>();

  const record = $derived({
    companyName: application.companyName,
    postingTitle: application.postingTitle,
    studentName: application.studentName
  });

  const offerConfirm = $derived(
    employerActionConfirm({
      ...record,
      deadline:
        offerDeadlineValue.length > 0 ? formatManilaDate(offerDeadlineValue) : null,
      effect: "send_offer"
    })
  );

  const rejectConfirm = $derived(
    employerActionConfirm({ ...record, deadline: null, effect: "reject_application" })
  );

  const withdrawConfirm = $derived(
    employerActionConfirm({ ...record, deadline: null, effect: "withdraw_offer" })
  );

  /** A sent offer needs the answer deadline first, so no empty offer leaves. */
  const askOffer = () => {
    if (offerDeadlineValue.length === 0) {
      offerProblem = "Pick the answer deadline before you send the offer.";
      return;
    }
    offerProblem = "";
    offerDialogOpen = true;
  };

  const confirmOffer = () => {
    offerForm?.requestSubmit();
  };

  const confirmReject = (reason: string) => {
    if (rejectNoteInput) {
      rejectNoteInput.value = reason;
    }
    rejectForm?.requestSubmit();
  };

  const confirmWithdraw = (reason: string) => {
    if (withdrawReasonInput) {
      withdrawReasonInput.value = reason;
    }
    withdrawForm?.requestSubmit();
  };

  /**
   * A lost reply keeps the screen as it stands, so the employer checks the
   * record before a second send. Every other result reloads the record.
   */
  const enhanceAction: SubmitFunction = () => async ({ result, update }) => {
    if (result.type === "error") {
      unknown = true;
      return;
    }
    await update();
    await invalidateAll();
  };

  const checkState = async () => {
    unknown = false;
    await invalidateAll();
  };
</script>

<svelte:head>
  <title>{application.studentName} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${application.postingTitle} · ${application.programCode.toUpperCase()} · year ${application.yearLevel}`}
    title={application.studentName}
  >
    {#snippet actions()}
      <StatusBadge
        label={statusLabel(application.status)}
        tone={applicationTone[application.status]}
      />
      <Button href="/employer/applications" variant="outline">Back to the queue</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion
    message={form?.message ??
      (unknown ? "The result is unknown. The page reloads the current state." : "")}
  />

  {#if unknown}
    <Banner
      description="The connection failed before the answer arrived. Check the state before you act again."
      title="The answer result is unknown"
      tone="warning"
    >
      {#snippet action()}
        <Button onclick={checkState} size="sm" variant="outline">
          Check the state
        </Button>
      {/snippet}
    </Banner>
  {/if}

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  <section aria-label="Next action" class="rounded-xl border border-border bg-card">
    <div class="space-y-2 p-4 sm:p-6">
      <div class="flex flex-wrap items-center gap-2">
        <p class="text-[13px] font-medium text-muted-foreground">Next action</p>
        <StatusBadge label={next.label} tone="active" />
      </div>
      <p class="text-base font-semibold text-foreground">{next.action}</p>
      <p class="text-sm leading-6 text-muted-foreground">{next.detail}</p>
    </div>
  </section>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The applicant files</CardTitle>
      <CardDescription>
        You read the resume and the endorsement letter only. The student folder stays with the school.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm">
      <div class="grid gap-2">
        <a
          class="text-sm font-medium text-primary-ink underline underline-offset-2"
          href={`/employer/files/${application.resumeDocumentId}`}
        >
          Download the resume
        </a>
        {#if application.endorsementDocumentId}
          <a
            class="text-sm font-medium text-primary-ink underline underline-offset-2"
            href={`/employer/files/${application.endorsementDocumentId}`}
          >
            Download the endorsement letter
          </a>
        {/if}
      </div>
      <p class="text-[13px] text-muted-foreground">
        The student consents to this share when the application is sent. Every read is
        recorded. Your company reads no other student file.
      </p>
      <p class="text-[13px] text-muted-foreground">
        Sent {formatManilaDateTime(application.submittedAt)}
        {#if application.nextStepAt}
          · next step {formatManilaDateTime(application.nextStepAt)}
        {/if}
      </p>
      {#if application.nextStepNote}
        <p class="text-[13px] leading-5 text-foreground">{application.nextStepNote}</p>
      {/if}
      {#if application.rejectionReason}
        <Banner
          description={application.rejectionReason}
          title="Reason on record"
          tone="info"
        />
      {/if}
    </CardContent>
  </Card>

  {#if !closed}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The answer</CardTitle>
        <CardDescription>
          The first useful response stops the delay flag. The state decides what the student sees.
          A rejection needs the record and the reason first.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <form action="?/review" class="grid gap-3" method="POST" use:enhance={enhanceAction}>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="grid gap-1.5">
              <Label for="review-status">State</Label>
              <NativeSelect class="w-full" id="review-status" name="status">
                <NativeSelectOption value="under_review">Under review</NativeSelectOption>
                <NativeSelectOption value="shortlisted">Shortlisted</NativeSelectOption>
                <NativeSelectOption value="interview">Interview</NativeSelectOption>
              </NativeSelect>
            </div>
            <div class="grid gap-1.5">
              <Label for="review-note">Note for the student</Label>
              <Input id="review-note" name="note" />
            </div>
          </div>
          <div class="flex justify-end">
            <Button type="submit">Save the state</Button>
          </div>
        </form>

        <div class="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button
            onclick={() => (rejectDialogOpen = true)}
            size="lg"
            type="button"
            variant="outline"
          >
            Reject the application
          </Button>
          <span class="text-[13px] text-muted-foreground">
            The student reads the reason. This closes the application.
          </span>
        </div>
        <form
          bind:this={rejectForm}
          action="?/review"
          class="hidden"
          method="POST"
          use:enhance={enhanceAction}
        >
          <input name="status" type="hidden" value="rejected" />
          <input bind:this={rejectNoteInput} name="note" type="hidden" />
        </form>
      </CardContent>
    </Card>

    <div class="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Interview</CardTitle>
          <CardDescription>
            {application.interview
              ? `Set for ${formatManilaDateTime(application.interview.scheduledAt)} · ${application.interview.mode}`
              : "Record or reschedule the interview."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action="?/interview" class="grid gap-3" method="POST" use:enhance={enhanceAction}>
            <div class="grid gap-1.5">
              <Label for="interview-at">Date and time</Label>
              <Input id="interview-at" name="scheduledAt" type="datetime-local" />
              <p class="text-[13px] text-muted-foreground">Philippine time.</p>
            </div>
            <div class="grid gap-1.5">
              <Label for="interview-mode">Mode</Label>
              <NativeSelect class="w-full" id="interview-mode" name="mode">
                <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
                <NativeSelectOption value="phone">Phone</NativeSelectOption>
                <NativeSelectOption value="video">Video</NativeSelectOption>
              </NativeSelect>
            </div>
            <div class="grid gap-1.5">
              <Label for="interview-notes">Notes</Label>
              <Textarea
                id="interview-notes"
                rows={2}
                value={application.interview?.notes ?? ""}
                name="notes"
              />
            </div>
            <div class="flex justify-end">
              <Button class="w-full sm:w-auto" type="submit" variant="outline">
                Save the interview
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Offer</CardTitle>
          <CardDescription>
            {application.offerStatus
              ? `Offer ${statusLabel(application.offerStatus)}`
              : "Send one open offer with a deadline."}
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          {#if application.offerStatus}
            <StatusBadge
              label={`Offer ${statusLabel(application.offerStatus)}`}
              tone={offerTone[application.offerStatus]}
            />
            {#if application.offerDeadline}
              <p class="text-[13px] text-muted-foreground">
                Answer by {formatManilaDate(application.offerDeadline)}
              </p>
            {/if}
            {#if openOffer}
              {#if data.offerId}
                <div class="flex flex-wrap gap-2">
                  <Button
                    onclick={() => (withdrawDialogOpen = true)}
                    size="lg"
                    type="button"
                    variant="outline"
                  >
                    Withdraw the offer
                  </Button>
                </div>
                <form
                  bind:this={withdrawForm}
                  action="?/withdrawOffer"
                  class="hidden"
                  method="POST"
                  use:enhance={enhanceAction}
                >
                  <input name="offerId" type="hidden" value={data.offerId} />
                  <input bind:this={withdrawReasonInput} name="reason" type="hidden" />
                </form>
              {:else}
                <Banner
                  description="Catalyst cannot find the offer record for this application. Reload the page before you withdraw."
                  title="The offer record is missing"
                  tone="warning"
                />
              {/if}
            {:else}
              <p class="text-[13px] text-muted-foreground">
                The answer is on record. Record the next state above.
              </p>
            {/if}
          {:else}
            <form
              bind:this={offerForm}
              action="?/offer"
              class="grid gap-3 sm:flex sm:flex-wrap sm:items-end"
              method="POST"
              use:enhance={enhanceAction}
            >
              <div class="grid gap-1.5">
                <Label for="offer-deadline">Answer deadline</Label>
                <Input
                  bind:value={offerDeadlineValue}
                  id="offer-deadline"
                  name="responseDeadline"
                  required
                  type="date"
                />
                <p class="text-[13px] text-muted-foreground">Philippine date.</p>
              </div>
              <Button
                class="w-full sm:w-auto"
                onclick={askOffer}
                size="lg"
                type="button"
              >
                Send the offer
              </Button>
            </form>
            {#if offerProblem}
              <p class="text-[13px] text-danger-ink" role="status">{offerProblem}</p>
            {/if}
            <p class="text-[13px] text-muted-foreground">
              Acceptance does not clear the student to start. The adviser checks the folder.
            </p>
          {/if}
        </CardContent>
      </Card>
    </div>
  {/if}
</div>

<ConfirmDialog
  bind:open={offerDialogOpen}
  confirmLabel={offerConfirm.confirmLabel}
  description={offerConfirm.detail}
  onConfirm={confirmOffer}
  title={offerConfirm.title}
/>

<ConfirmDialog
  bind:open={rejectDialogOpen}
  confirmLabel={rejectConfirm.confirmLabel}
  danger
  description={rejectConfirm.detail}
  onConfirm={confirmReject}
  reason="required"
  reasonLabel="Reason for the student"
  reasonPlaceholder="Why does this application stop here?"
  title={rejectConfirm.title}
/>

<ConfirmDialog
  bind:open={withdrawDialogOpen}
  confirmLabel={withdrawConfirm.confirmLabel}
  danger
  description={withdrawConfirm.detail}
  onConfirm={confirmWithdraw}
  reason="required"
  reasonLabel="Withdraw reason"
  reasonPlaceholder="Why do you withdraw the offer?"
  title={withdrawConfirm.title}
/>
