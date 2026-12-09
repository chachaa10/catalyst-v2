<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    ConfirmDialog,
    LiveRegion,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    applicationGuidance,
    offerResponseGuidance,
  } from "#lib/ojt/application-guidance.js";
  import { applicationTone, offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import {
    applicationOptions,
    writeApplication,
  } from "./application-query.js";
  import type { ApplicationAction } from "./application-query.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const queryClient = useQueryClient();

  const initialRecord = untrack(() => ({
    application: data.application,
    offerId: data.offerId,
  }));

  const options = $derived(
    applicationOptions(data.scope, data.application.applicationId, initialRecord)
  );

  const query = createQuery(() => options);
  const record = $derived(query.data ?? initialRecord);
  const application = $derived(record.application);

  const openOffer = $derived(
    application.status === "offered" && application.offerStatus === "open"
  );

  const canWithdraw = $derived(
    !["accepted", "withdrawn", "rejected"].includes(application.status)
  );

  const guidance = $derived(
    applicationGuidance({
      offerStatus: application.offerStatus,
      status: application.status,
    })
  );

  let offerDialogOpen = $state(false);
  let pendingResponse = $state<"accept" | "decline">("accept");
  let acceptForm = $state<HTMLFormElement>();
  let declineForm = $state<HTMLFormElement>();
  let withdrawDialogOpen = $state(false);
  let withdrawForm = $state<HTMLFormElement>();
  let status = $state("");
  let message = $state("");
  let unknown = $state(false);

  const rememberAccept = (element: HTMLFormElement) => {
    acceptForm = element;

    return () => {
      acceptForm = undefined;
    };
  };

  const rememberDecline = (element: HTMLFormElement) => {
    declineForm = element;

    return () => {
      declineForm = undefined;
    };
  };

  const rememberWithdraw = (element: HTMLFormElement) => {
    withdrawForm = element;

    return () => {
      withdrawForm = undefined;
    };
  };

  const responseGuidance = $derived(
    offerResponseGuidance({
      companyName: application.companyName,
      postingTitle: application.postingTitle,
      response: pendingResponse,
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

  const submitAnswer = async (
    action: ApplicationAction,
    response: "accept" | "decline"
  ) => {
    const element = response === "accept" ? acceptForm : declineForm;

    if (!element) {
      unknown = true;

      return;
    }

    status = `Saving the ${response}…`;
    message = "";
    unknown = false;

    const result = await writeApplication(
      queryClient,
      options,
      element,
      action,
      response
    );

    if (!result.ok) {

      const text =
        result.message ?? "The answer did not reach the server. Try again.";

      status = "";
      message = text;
      unknown = text.startsWith("The result is unknown");

      return;
    }

    status = result.notice ?? "Application changed.";
    offerDialogOpen = false;
  };

  const confirmOffer = async () => {
    await submitAnswer("respond", pendingResponse);
  };

  const confirmWithdraw = async (reason: string) => {
    withdrawFormApi.setFieldValue("reason", reason);
    await tick();
    await withdrawFormApi.handleSubmit();
  };

  const submitWithdraw = async ({ value }: { value: { reason: string } }) => {
    if (!withdrawForm) {
      unknown = true;

      return;
    }

    const reasonField = withdrawForm.elements.namedItem("reason");

    if (reasonField instanceof HTMLInputElement) {
      reasonField.value = value.reason;
    }

    status = "Withdrawing the application…";
    message = "";

    const result = await writeApplication(
      queryClient,
      options,
      withdrawForm,
      "withdraw",
      "accept"
    );

    if (!result.ok) {
      status = "";
      message =
        result.message ?? "The answer did not reach the server. Try again.";

      return;
    }

    status = result.notice ?? "Application changed.";
    withdrawDialogOpen = false;
  };

  const withdrawFormSchema = z.object({
    reason: z.string().trim().min(5, "State the reason in 5 characters or more."),
  });

  const acceptFormApi = createForm(() => ({
    defaultValues: { offerId: data.offerId ?? "", response: "accept" },
    onSubmit: () => submitAnswer("respond", "accept"),
  }));

  const declineFormApi = createForm(() => ({
    defaultValues: { offerId: data.offerId ?? "", response: "decline" },
    onSubmit: () => submitAnswer("respond", "decline"),
  }));

  const withdrawFormApi = createForm(() => ({
    defaultValues: { reason: "" },
    validators: { onSubmit: withdrawFormSchema },
    onSubmit: submitWithdraw,
  }));

  const withdrawValues = withdrawFormApi.useSelector((state) => state.values);
  const isSubmitting = acceptFormApi.useSelector((state) => state.isSubmitting);
</script>

<svelte:head>
  <title>{application.postingTitle} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    backHref={backHref}
    backLabel="Back to the applications"
    description={`${application.companyName} · sent ${formatManilaDateTime(application.submittedAt)}`}
    title={application.postingTitle}
  />

  <LiveRegion
    message={status ||
      form?.notice ||
      form?.message ||
      (unknown ? "The result is unknown. The page reloads the current state." : "")}
  />

  {#if unknown}
    <Banner
      description="The connection failed before the answer arrived. The page reloads the current state. Check the state before you answer again."
      title="The answer result is unknown"
      tone="warning"
    />
  {/if}

  {#if message}
    <Banner description={message} tone="error" />
  {:else if form?.notice}
    <Banner description={form.notice} tone="success" />
  {/if}
  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}
  {#if status && !message}
    <Banner description={status} tone="success" />
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The application could not refresh. Reopen it to check the current state."
      tone="warning"
    />
  {/if}

  {#if data.receipt}
    <Banner
      description="Catalyst recorded the application. The receipt is not permission to start OJT."
      title="Application received"
      tone="success"
    />
  {/if}

  <section aria-labelledby="next-step-heading" class="rounded-2xl bg-card p-5 sm:p-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <h2 id="next-step-heading" class="text-lg font-semibold text-foreground">
        Next: {guidance.nextActorLabel}
      </h2>
      <StatusBadge
        label={statusLabel(application.status)}
        tone={applicationTone[application.status]}
      />
    </div>
    <p class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
      {guidance.nextAction}
    </p>
  </section>

  <section aria-labelledby="answer-heading" class="rounded-2xl bg-card p-5 sm:p-6">
    <h2 id="answer-heading" class="text-lg font-semibold text-foreground">The answer</h2>
    <p class="mt-1 max-w-[65ch] text-sm font-normal text-muted-foreground">
      A company offer is not clearance to start. The adviser checks the initial folder.
    </p>
    <div class="mt-4 space-y-4">
      {#if openOffer}
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge label="Offer open" tone="warning" />
          {#if application.offerDeadline}
            <span class="text-sm font-normal text-muted-foreground">
              Answer by {formatManilaDate(application.offerDeadline)}
            </span>
          {/if}
        </div>
        {#if record.offerId}
          <div class="flex flex-wrap items-center gap-2">
            <Button
              onclick={() => askOffer("accept")}
              size="lg"
              type="button"
              variant="outline"
            >
              Accept the offer
            </Button>
            <Button
              onclick={() => askOffer("decline")}
              size="lg"
              type="button"
              variant="ghost"
            >
              Decline the offer
            </Button>
          </div>
          <form
            {@attach rememberAccept}
            action="?/respond"
            class="hidden"
            method="POST"
            onsubmit={(event) => {
              event.preventDefault();
              if (!isSubmitting.current) {
                void acceptFormApi.handleSubmit();
              }
            }}
          >
            <input name="offerId" type="hidden" value={record.offerId} />
            <input name="response" type="hidden" value="accept" />
          </form>
          <form
            {@attach rememberDecline}
            action="?/respond"
            class="hidden"
            method="POST"
            onsubmit={(event) => {
              event.preventDefault();
              void declineFormApi.handleSubmit();
            }}
          >
            <input name="offerId" type="hidden" value={record.offerId} />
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
        <p class="text-sm font-normal text-muted-foreground">
          The company has not sent an offer yet. The company answers first.
        </p>
      {/if}

      {#if application.interview}
        <div class="space-y-1">
          <p class="text-sm font-semibold text-foreground">Interview</p>
          <p class="text-sm font-normal text-muted-foreground">
            {formatManilaDateTime(application.interview.scheduledAt)} ·
            {application.interview.mode}
          </p>
          {#if application.interview.notes}
            <p class="text-sm font-normal text-muted-foreground">
              {application.interview.notes}
            </p>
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
    </div>
  </section>

  <section aria-labelledby="receipt-heading" class="rounded-2xl bg-card p-5 sm:p-6">
    <h2 id="receipt-heading" class="text-lg font-semibold text-foreground">
      Application receipt
    </h2>
    <p class="mt-1 max-w-[65ch] text-sm font-normal text-muted-foreground">
      Catalyst recorded this application. The record is the receipt.
    </p>
    <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
      <div>
        <dt class="font-normal text-muted-foreground">Company</dt>
        <dd class="font-semibold text-foreground">{application.companyName}</dd>
      </div>
      <div>
        <dt class="font-normal text-muted-foreground">Posting</dt>
        <dd class="font-semibold text-foreground">{application.postingTitle}</dd>
      </div>
      <div>
        <dt class="font-normal text-muted-foreground">Sent</dt>
        <dd class="font-semibold text-foreground">
          {formatManilaDateTime(application.submittedAt)}
        </dd>
      </div>
      <div>
        <dt class="font-normal text-muted-foreground">Files</dt>
        <dd class="font-semibold text-foreground">
          Resume and adviser-signed endorsement letter
        </dd>
      </div>
    </dl>
  </section>

  <section aria-labelledby="files-heading" class="rounded-2xl bg-card p-5 sm:p-6">
    <h2 id="files-heading" class="text-lg font-semibold text-foreground">Your files</h2>
    <p class="mt-1 max-w-[65ch] text-sm font-normal text-muted-foreground">
      The company reads the resume and the endorsement letter. It never reads your folder or
      your journal.
    </p>
    <div class="mt-4 grid gap-2 text-sm">
      <p class="font-normal text-foreground">Resume attached</p>
      {#if application.endorsementDocumentId}
        <p class="font-normal text-foreground">Endorsement letter attached</p>
      {/if}
      <p class="max-w-[65ch] text-sm font-normal text-muted-foreground">
        Consent recorded {formatManilaDateTime(application.consentAt)}. A download needs the
        audited private file route, so this screen shows no file link.
      </p>
    </div>
  </section>

  {#if canWithdraw}
    <section
      aria-labelledby="withdraw-heading"
      class="rounded-2xl bg-card p-5 sm:p-6"
    >
      <h2 id="withdraw-heading" class="text-lg font-semibold text-foreground">
        Withdraw the application
      </h2>
      <p class="mt-1 max-w-[65ch] text-sm font-normal text-muted-foreground">
        The company sees that you withdrew. The record stays for history.
      </p>
      <div class="mt-4 space-y-3">
        <p class="max-w-[65ch] text-sm leading-6 font-normal text-foreground">
          Withdrawing closes this application. You cannot undo it. You can apply to another
          posting.
        </p>
        <Button
          onclick={() => (withdrawDialogOpen = true)}
          size="lg"
          type="button"
          variant="ghost"
        >
          Withdraw the application
        </Button>
        <form
          {@attach rememberWithdraw}
          action="?/withdraw"
          class="hidden"
          method="POST"
          onsubmit={(event) => {
            event.preventDefault();
            void withdrawFormApi.handleSubmit();
          }}
        >
          <input name="reason" type="hidden" value={withdrawValues.current.reason} />
        </form>
      </div>
    </section>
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
