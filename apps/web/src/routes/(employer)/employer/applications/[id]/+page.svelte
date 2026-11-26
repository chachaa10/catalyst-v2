<script lang="ts">
  import { enhance } from "$app/forms";
  import DownloadIcon from "@lucide/svelte/icons/download";

  import {
    Banner,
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
  import {
    applicationTone,
    formatDate,
    offerTone,
    statusLabel
  } from "#lib/ojt/format.js";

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
    description={`${application.postingTitle} · ${application.programCode} · year ${application.yearLevel}`}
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
  {#if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The applicant files</CardTitle>
      <CardDescription>
        You read the resume and the endorsement letter only. The student folder stays with the school.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      <div class="rounded-lg border border-border bg-card p-3 text-sm">
        <p class="font-medium text-foreground">Resume</p>
        <p class="text-[13px] text-muted-foreground">
          {application.files.resume.fileName}
        </p>
        <Button class="mt-2" href={application.files.resume.href} size="sm" variant="outline">
          <DownloadIcon class="size-4" aria-hidden="true" />
          Download the resume
        </Button>
      </div>
      {#if application.files.endorsement}
        <div class="rounded-lg border border-border bg-card p-3 text-sm">
          <p class="font-medium text-foreground">Endorsement letter</p>
          <p class="text-[13px] text-muted-foreground">
            {application.files.endorsement.fileName}
          </p>
          <Button
            class="mt-2"
            href={application.files.endorsement.href}
            size="sm"
            variant="outline"
          >
            <DownloadIcon class="size-4" aria-hidden="true" />
            Download the endorsement
          </Button>
        </div>
      {/if}
      <p class="text-[13px] text-muted-foreground">
        Sent {formatDate(application.submittedAt)}
        {#if application.nextStepAt}
          · next step {formatDate(application.nextStepAt)}
        {/if}
      </p>
      {#if application.rejectionReason}
        <Banner description={application.rejectionReason} title="Reason on record" tone="info" />
      {/if}
    </CardContent>
  </Card>

  {#if !closed}
    <div class="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Interview</CardTitle>
          <CardDescription>
            {application.interview
              ? `Set for ${formatDate(application.interview.scheduledAt)} · ${application.interview.mode}`
              : "Record or reschedule the interview."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action="?/interview" class="grid gap-3" method="POST" use:enhance>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="grid gap-1.5">
                <Label for="interview-at">Time</Label>
                <Input id="interview-at" name="scheduledAt" type="datetime-local" />
              </div>
              <div class="grid gap-1.5">
                <Label for="interview-mode">Mode</Label>
                <NativeSelect class="w-full" id="interview-mode" name="mode">
                  <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
                  <NativeSelectOption value="phone">Phone</NativeSelectOption>
                  <NativeSelectOption value="video">Video</NativeSelectOption>
                </NativeSelect>
              </div>
            </div>
            <div class="grid gap-1.5">
              <Label for="interview-place">Place or link</Label>
              <Input id="interview-place" name="location" />
            </div>
            <div class="flex justify-end">
              <Button type="submit" variant="outline">Save the interview</Button>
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
                Answer by {formatDate(application.offerDeadline)}
              </p>
            {/if}
            {#if application.offerStatus === "open"}
              <form action="?/withdrawOffer" class="flex flex-wrap items-end gap-2" method="POST" use:enhance>
                <div class="grid gap-1.5">
                  <Label for="offer-withdraw">Withdraw reason</Label>
                  <Input class="w-56" id="offer-withdraw" name="reason" />
                </div>
                <Button type="submit" variant="outline">Withdraw the offer</Button>
              </form>
            {/if}
          {:else}
            <form action="?/offer" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
              <div class="grid gap-1.5">
                <Label for="offer-deadline">Answer deadline</Label>
                <Input id="offer-deadline" name="responseDeadline" type="date" />
              </div>
              <Button type="submit">Send the offer</Button>
            </form>
            <p class="text-[13px] text-muted-foreground">
              Acceptance does not clear the student to start. The adviser checks the folder.
            </p>
          {/if}
        </CardContent>
      </Card>
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Close the application</CardTitle>
        <CardDescription>
          The student reads the reason. A closed application takes no new answer.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action="?/reject" class="flex flex-wrap items-end gap-3" method="POST" use:enhance>
          <div class="grid gap-1.5">
            <Label for="reject-reason">Reason</Label>
            <Input class="w-72" id="reject-reason" name="reason" />
          </div>
          <Button type="submit" variant="outline">Do not continue</Button>
        </form>
      </CardContent>
    </Card>
  {/if}
</div>
