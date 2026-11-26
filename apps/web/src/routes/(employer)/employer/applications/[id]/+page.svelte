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
  import {
    NativeSelect,
    NativeSelectOption
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const application = $derived(data.application);
  const closed = $derived(
    application.status === "rejected" || application.status === "withdrawn"
  );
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

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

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
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action="?/review" class="grid gap-3" method="POST" use:enhance>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="grid gap-1.5">
              <Label for="review-status">State</Label>
              <NativeSelect class="w-full" id="review-status" name="status">
                <NativeSelectOption value="under_review">Under review</NativeSelectOption>
                <NativeSelectOption value="shortlisted">Shortlisted</NativeSelectOption>
                <NativeSelectOption value="interview">Interview</NativeSelectOption>
                <NativeSelectOption value="rejected">Rejected</NativeSelectOption>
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
          <form action="?/interview" class="grid gap-3" method="POST" use:enhance>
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
            {#if application.offerStatus === "open"}
              {#if data.offerId}
                <form action="?/withdrawOffer" class="grid gap-3 sm:flex sm:flex-wrap sm:items-end sm:gap-2" method="POST" use:enhance>
                  <input name="offerId" type="hidden" value={data.offerId} />
                  <div class="grid gap-1.5">
                    <Label for="offer-withdraw">Withdraw reason</Label>
                    <Input class="w-full sm:w-56" id="offer-withdraw" name="reason" />
                  </div>
                  <Button class="w-full sm:w-auto" type="submit" variant="outline">
                    Withdraw the offer
                  </Button>
                </form>
              {:else}
                <Banner
                  description="Catalyst cannot find the offer record for this application. Reload the page before you withdraw."
                  title="The offer record is missing"
                  tone="warning"
                />
              {/if}
            {/if}
          {:else}
            <form action="?/offer" class="grid gap-3 sm:flex sm:flex-wrap sm:items-end" method="POST" use:enhance>
              <div class="grid gap-1.5">
                <Label for="offer-deadline">Answer deadline</Label>
                <Input id="offer-deadline" name="responseDeadline" type="date" />
                <p class="text-[13px] text-muted-foreground">Philippine date.</p>
              </div>
              <Button class="w-full sm:w-auto" type="submit">Send the offer</Button>
            </form>
            <p class="text-[13px] text-muted-foreground">
              Acceptance does not clear the student to start. The adviser checks the folder.
            </p>
          {/if}
        </CardContent>
      </Card>
    </div>
  {/if}
</div>
