<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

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
        {#if record.offerId}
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
