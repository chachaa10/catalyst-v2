<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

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
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import {
    employerActionConfirm,
    employerNextAction
  } from "#lib/ojt/employer-application-guidance.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import {
    interviewDraftSchema,
    offerDraftSchema,
    reviewDraftSchema,
    withdrawDraftSchema,
  } from "./schemas.js";
  import { employerKey } from "../../employer-scope.js";
  import type { EmployerResult } from "../../employer-query.js";
  import { employerBody, employerOptions, employerWrite } from "../../employer-query.js";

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
  let offerProblem = $state("");
  let rejectDialogOpen = $state(false);
  let withdrawDialogOpen = $state(false);
  let feedback = $state("");
  let problem = $state("");
  const actionForm: Record<string, unknown> = $derived(
    (form ?? {}) as Record<string, unknown>
  );
  const serverMessage = $derived.by(() => {
    if ("message" in actionForm && actionForm.message) {
      return String(actionForm.message);
    }
    if ("outcome" in actionForm && actionForm.outcome) {
      const value = actionForm.outcome as Record<string, unknown>;
      return "message" in value ? String(value.message ?? "") : "";
    }
    return "";
  });
  const liveMessage = $derived(
    feedback ||
      serverMessage ||
      (unknown ? "The result is unknown. Check the state before you act again." : "")
  );

  type DetailType = PageProps["data"]["application"];
  type CacheData = Omit<PageProps["data"], "scope">;

  const record = $derived({
    companyName: application.companyName,
    postingTitle: application.postingTitle,
    studentName: application.studentName
  });
  const rejectConfirm = $derived(
    employerActionConfirm({ ...record, deadline: null, effect: "reject_application" })
  );
  const withdrawConfirm = $derived(
    employerActionConfirm({ ...record, deadline: null, effect: "withdraw_offer" })
  );

  const report = (result: EmployerResult) => {
    if (result.ok) {
      feedback =
        result.outcome.status === "unchanged"
          ? "The application state is already saved."
          : (result.outcome.message ?? "The change is saved.");
      problem = "";
      return true;
    }
    feedback = "";
    problem = "transport" in result
      ? "The result is unknown. Check the state before you act again."
      : result.failure.error;
    unknown = "transport" in result;
    return false;
  };

  const checkState = async () => {
    unknown = false;
    problem = "";
    await query.refetch();
  };

  const reviewForm = createForm(() => ({
    defaultValues: {
      applicationId: application.applicationId,
      note: application.nextStepNote ?? "",
      status: "under_review" as "under_review" | "shortlisted" | "interview" | "rejected",
    },
    onSubmit: async ({ value }) => {
      const result = await employerWrite<CacheData>({
        action: "review",
        alsoInvalidate,
        body: employerBody(scope, {
          applicationId: value.applicationId,
          note: value.note.trim(),
          status: value.status,
        }),
        client,
        optimistic: (current) => ({
          ...current,
          application: {
            ...current.application,
            nextStepNote: value.note.trim() || null,
            status: value.status,
          },
        }),
        queryKey: options.queryKey,
        reconcile: (snapshot, raw) => {
          const saved = raw.data as DetailType | undefined;
          return saved ? { ...snapshot, application: { ...snapshot.application, ...saved } } : snapshot;
        },
      });
      report(result);
    },
    validators: { onSubmit: reviewDraftSchema },
  }));
  const reviewSubmitting = reviewForm.useSelector((state) => state.isSubmitting);

  const interviewForm = createForm(() => ({
    defaultValues: {
      mode: application.interview?.mode ?? ("onsite" as "onsite" | "phone" | "video"),
      notes: application.interview?.notes ?? "",
      scheduledAt: "",
    },
    onSubmit: async ({ value }) => {
      const result = await employerWrite<CacheData>({
        action: "interview",
        alsoInvalidate,
        body: employerBody(scope, {
          applicationId: application.applicationId,
          mode: value.mode,
          notes: value.notes.trim(),
          scheduledAt: value.scheduledAt,
        }),
        client,
        optimistic: (current) => ({
          ...current,
          application: {
            ...current.application,
            interview: {
              id: "pending-interview",
              mode: value.mode,
              notes: value.notes.trim() || null,
              scheduledAt: value.scheduledAt,
            },
          },
        }),
        queryKey: options.queryKey,
        reconcile: (snapshot, raw) => {
          const saved = raw.data as DetailType | undefined;
          return saved ? { ...snapshot, application: { ...snapshot.application, ...saved } } : snapshot;
        },
      });
      report(result);
    },
    validators: { onBlur: interviewDraftSchema, onSubmit: interviewDraftSchema },
  }));
  const interviewSubmitting = interviewForm.useSelector((state) => state.isSubmitting);

  const offerForm = createForm(() => ({
    defaultValues: {
      applicationId: application.applicationId,
      responseDeadline: "",
    },
    onSubmit: async ({ value }) => {
      const result = await employerWrite<CacheData>({
        action: "offer",
        alsoInvalidate,
        body: employerBody(scope, {
          applicationId: value.applicationId,
          responseDeadline: value.responseDeadline,
        }),
        client,
        optimistic: (current) => ({
          ...current,
          application: {
            ...current.application,
            offerDeadline: value.responseDeadline,
            offerStatus: "open",
            status: "offered",
          },
        }),
        queryKey: options.queryKey,
        reconcile: (snapshot, raw) => {
          const saved = raw.data as
            | { offerDeadline: string; offerId: string }
            | undefined;
          if (!saved) {
            return snapshot;
          }
          return {
            ...snapshot,
            application: {
              ...snapshot.application,
              offerDeadline: saved.offerDeadline,
              offerId: saved.offerId,
              offerStatus: "open",
              status: "offered",
            },
            offerId: saved.offerId,
          };
        },
      });
      report(result);
    },
    validators: { onSubmit: offerDraftSchema },
  }));
  const offerSubmitting = offerForm.useSelector((state) => state.isSubmitting);
  const offerDeadline = offerForm.useSelector(
    (state) => state.values.responseDeadline
  );

  const offerConfirm = $derived(
    employerActionConfirm({
      ...record,
      deadline:
        offerDeadline.current.length > 0
          ? formatManilaDate(offerDeadline.current)
          : null,
      effect: "send_offer"
    })
  );

  const askOffer = () => {
    if (offerDeadline.current.length === 0) {
      offerProblem = "Pick the answer deadline before you send the offer.";
      return;
    }
    offerProblem = "";
    offerDialogOpen = true;
  };

  const withdrawForm = createForm(() => ({
    defaultValues: {
      offerId: confirmed.offerId ?? "",
      reason: "",
    },
    onSubmit: async ({ value }) => {
      const result = await employerWrite<CacheData>({
        action: "withdrawOffer",
        alsoInvalidate,
        body: employerBody(scope, { offerId: value.offerId, reason: value.reason.trim() }),
        client,
        optimistic: (current) => ({
          ...current,
          application: {
            ...current.application,
            offerId: null,
            offerStatus: "withdrawn",
            status: "shortlisted",
          },
          offerId: null,
        }),
        queryKey: options.queryKey,
      });
      report(result);
    },
    validators: { onSubmit: withdrawDraftSchema },
  }));
  const withdrawSubmitting = withdrawForm.useSelector(
    (state) => state.isSubmitting
  );

  const confirmOffer = () => {
    void offerForm.handleSubmit();
  };

  const confirmReject = (reason: string) => {
    reviewForm.setFieldValue("status", "rejected");
    reviewForm.setFieldValue("note", reason);
    void reviewForm.handleSubmit();
  };

  const confirmWithdraw = (reason: string) => {
    withdrawForm.setFieldValue("reason", reason);
    void withdrawForm.handleSubmit();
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
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">The answer</CardTitle>
        <CardDescription>
          The first useful response stops the delay flag. The state decides what the student sees.
          A rejection needs the record and the reason first.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <form
          action="?/review"
          class="grid gap-3"
          method="POST"
          novalidate
          onsubmit={(event) => {
            event.preventDefault();
            void reviewForm.handleSubmit();
          }}
        >
          <input name="assignment" type="hidden" value={scope.assignmentId} />
          <input name="company" type="hidden" value={scope.companyId} />
          <input name="applicationId" type="hidden" value={application.applicationId} />
          <div class="grid gap-3 sm:grid-cols-2">
            <reviewForm.Field name="status">
              {#snippet children(field)}
                <div class="grid gap-1.5">
                  <Field.Label for="review-status">State</Field.Label>
                  <NativeSelect
                    class="w-full"
                    id="review-status"
                    name={field.name}
                    onchange={(event) => field.handleChange(event.currentTarget.value as "under_review" | "shortlisted" | "interview" | "rejected")}
                    value={field.state.value}
                  >
                    <NativeSelectOption value="under_review">Under review</NativeSelectOption>
                    <NativeSelectOption value="shortlisted">Shortlisted</NativeSelectOption>
                    <NativeSelectOption value="interview">Interview</NativeSelectOption>
                  </NativeSelect>
                </div>
              {/snippet}
            </reviewForm.Field>
            <reviewForm.Field name="note">
              {#snippet children(field)}
                <div class="grid gap-1.5">
                  <Field.Label for="review-note">Note for the student</Field.Label>
                  <Input
                    id="review-note"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    value={field.state.value}
                  />
                </div>
              {/snippet}
            </reviewForm.Field>
          </div>
          <div class="flex justify-end">
            <Button disabled={reviewSubmitting.current} type="submit">Save the state</Button>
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
          <form
            action="?/interview"
            class="grid gap-3"
            method="POST"
            novalidate
            onsubmit={(event) => {
              event.preventDefault();
              void interviewForm.handleSubmit();
            }}
          >
            <input name="assignment" type="hidden" value={scope.assignmentId} />
            <input name="company" type="hidden" value={scope.companyId} />
            <input name="applicationId" type="hidden" value={application.applicationId} />
            <interviewForm.Field name="scheduledAt">
              {#snippet children(field)}
                {@const errors = field.state.meta.errors.map((entry) => entry?.message ?? "")}
                <div class="grid gap-1.5">
                  <Field.Label for="interview-at">Date and time</Field.Label>
                  <Input
                    aria-invalid={errors.length ? "true" : undefined}
                    id="interview-at"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    type="datetime-local"
                    value={field.state.value}
                  />
                  <p class="text-[13px] text-muted-foreground">Philippine time.</p>
                  {#if errors.length}
                    <Field.Error errors={errors.map((item) => ({ message: item }))} />
                  {/if}
                </div>
              {/snippet}
            </interviewForm.Field>
            <interviewForm.Field name="mode">
              {#snippet children(field)}
                <div class="grid gap-1.5">
                  <Field.Label for="interview-mode">Mode</Field.Label>
                  <NativeSelect
                    class="w-full"
                    id="interview-mode"
                    name={field.name}
                    onchange={(event) => field.handleChange(event.currentTarget.value as "onsite" | "phone" | "video")}
                    value={field.state.value}
                  >
                    <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
                    <NativeSelectOption value="phone">Phone</NativeSelectOption>
                    <NativeSelectOption value="video">Video</NativeSelectOption>
                  </NativeSelect>
                </div>
              {/snippet}
            </interviewForm.Field>
            <interviewForm.Field name="notes">
              {#snippet children(field)}
                <div class="grid gap-1.5">
                  <Field.Label for="interview-notes">Notes</Field.Label>
                  <Textarea
                    id="interview-notes"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    rows={2}
                    value={field.state.value}
                  />
                </div>
              {/snippet}
            </interviewForm.Field>
            <div class="flex justify-end">
              <Button
                class="w-full sm:w-auto"
                disabled={interviewSubmitting.current}
                type="submit"
                variant="outline"
              >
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
              {#if confirmed.offerId}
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
              action="?/offer"
              class="grid gap-3 sm:flex sm:flex-wrap sm:items-end"
              method="POST"
              novalidate
              onsubmit={(event) => {
                event.preventDefault();
                void offerForm.handleSubmit();
              }}
            >
              <input name="assignment" type="hidden" value={scope.assignmentId} />
              <input name="company" type="hidden" value={scope.companyId} />
              <input name="applicationId" type="hidden" value={application.applicationId} />
              <offerForm.Field name="responseDeadline">
                {#snippet children(field)}
                  <div class="grid gap-1.5">
                    <Field.Label for="offer-deadline">Answer deadline</Field.Label>
                    <Input
                      id="offer-deadline"
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      required
                      type="date"
                      value={field.state.value}
                    />
                    <p class="text-[13px] text-muted-foreground">Philippine date.</p>
                  </div>
                {/snippet}
              </offerForm.Field>
              <Button
                class="w-full sm:w-auto"
                disabled={offerSubmitting.current}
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
