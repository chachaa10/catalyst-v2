<script lang="ts">
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { z } from "zod";

  import {
    Banner,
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
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { employerNextAction } from "#lib/ojt/employer-application-guidance.js";
  import { applicationTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import { employerKey } from "@/routes/(employer)/employer/employer-scope.js";
  import type { EmployerResult } from "@/routes/(employer)/employer/employer-query.js";
  import { employerOptions } from "@/routes/(employer)/employer/employer-query.js";
  import ApplicationInterviewOfferActions from "./application-interview-offer-actions.svelte";
  import ApplicationReviewActions from "./application-review-actions.svelte";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const scope = $derived(data.scope);

  const options = $derived(
    employerOptions({
      client,
      initialData: { application: data.application, offerId: data.offerId },
      params: { application: data.application.applicationId },
      parts: ["application", data.application.applicationId],
      scope,
      url: `/employer/data/applications/${data.application.applicationId}`,
    })
  );

  const query = createQuery(() => options);

  const confirmed: {
    application: PageProps["data"]["application"];
    offerId: string | null;
  } = $derived(query.data ?? { application: data.application, offerId: data.offerId });

  const application = $derived(confirmed.application);
  const listKey = $derived(employerKey(scope, "applications", "", ""));
  const alsoInvalidate = $derived([listKey]);

  const closed = $derived(
    application.status === "rejected" || application.status === "withdrawn"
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

  const actionFeedbackSchema = z.object({
    message: z.string().optional(),
    outcome: z.object({ message: z.string().optional() }).optional(),
  });

  let unknown = $state(false);
  let offerDeadlineValue = $state("");
  let feedback = $state("");
  let problem = $state("");

  const parsedActionForm = $derived(actionFeedbackSchema.safeParse(form));

  const actionForm = $derived(
    parsedActionForm.success
      ? parsedActionForm.data
      : { message: undefined, outcome: undefined }
  );

  const serverMessage = $derived(
    actionForm.message || actionForm.outcome?.message || ""
  );

  const liveMessage = $derived(
    feedback ||
      serverMessage ||
      (unknown ? "The result is unknown. Check the state before you act again." : "")
  );

  const report = (result: EmployerResult) => {
    if (result.ok) {
      feedback =
        result.outcome.status === "unchanged"
          ? "The application state is already saved."
          : (result.outcome.message ?? "The change is saved.");
      problem = "";

      return;
    }

    feedback = "";
    problem =
      "transport" in result
        ? "The result is unknown. Check the state before you act again."
        : result.failure.error;
    unknown = "transport" in result;
  };

  const checkState = async () => {
    unknown = false;
    problem = "";
    await query.refetch();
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

  <LiveRegion message={liveMessage} />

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

  {#if serverMessage && !feedback}
    <Banner description={serverMessage} tone="success" />
  {/if}
  {#if problem}
    <Banner description={problem} tone="error" />
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The application could not refresh. Reopen the application to check the state."
      title="The refresh failed"
      tone="warning"
    />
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
    <ApplicationReviewActions
      {alsoInvalidate}
      {application}
      onResult={report}
      queryKey={options.queryKey}
      {scope}
    />
    <ApplicationInterviewOfferActions
      {alsoInvalidate}
      {application}
      offerDeadlineValue={offerDeadlineValue}
      offerId={confirmed.offerId}
      onDeadlineChange={(value) => (offerDeadlineValue = value)}
      onResult={report}
      queryKey={options.queryKey}
      {scope}
    />
  {/if}
</div>
