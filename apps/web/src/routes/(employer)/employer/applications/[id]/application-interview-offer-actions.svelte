<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";

  import {
    Banner,
    ConfirmDialog,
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
  import { employerActionConfirm } from "#lib/ojt/employer-application-guidance.js";
  import { offerTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import {
    interviewDraftSchema,
    offerDraftSchema,
    withdrawDraftSchema,
  } from "./schemas.js";
  import type { EmployerScope } from "../../employer-scope.js";
  import { employerBody, employerWrite } from "../../employer-query.js";
  import type { EmployerResult } from "../../employer-query.js";

  interface Props {
    alsoInvalidate: QueryKey[];
    application: PageProps["data"]["application"];
    offerDeadlineValue: string;
    offerId: string | null;
    onDeadlineChange: (value: string) => void;
    onResult: (result: EmployerResult) => void;
    queryKey: QueryKey;
    scope: EmployerScope;
  }

  let {
    alsoInvalidate,
    application,
    offerDeadlineValue,
    offerId,
    onDeadlineChange,
    onResult,
    queryKey,
    scope,
  }: Props = $props();
  const client = useQueryClient();
  interface CacheData {
    application: PageProps["data"]["application"];
    offerId: string | null;
  }
  let offerDialogOpen = $state(false);
  let offerProblem = $state("");
  let withdrawDialogOpen = $state(false);
  const openOffer = $derived(
    application.status === "offered" && application.offerStatus === "open"
  );
  const record = $derived({
    companyName: application.companyName,
    postingTitle: application.postingTitle,
    studentName: application.studentName,
  });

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
        queryKey,
        reconcile: (snapshot, raw) => {
          const saved = raw.data as PageProps["data"]["application"] | undefined;
          return saved
            ? {
                ...snapshot,
                application: { ...snapshot.application, ...saved },
              }
            : snapshot;
        },
      });
      onResult(result);
    },
    validators: { onBlur: interviewDraftSchema, onSubmit: interviewDraftSchema },
  }));
  const interviewSubmitting = interviewForm.useSelector(
    (state) => state.isSubmitting
  );

  const offerForm = createForm(() => ({
    defaultValues: {
      applicationId: application.applicationId,
      responseDeadline: offerDeadlineValue,
    },
    onSubmit: async ({ value }) => {
      const responseDeadline = value.responseDeadline ?? offerDeadlineValue;
      const result = await employerWrite<CacheData>({
        action: "offer",
        alsoInvalidate,
        body: employerBody(scope, {
          applicationId: application.applicationId,
          responseDeadline,
        }),
        client,
        optimistic: (current) => ({
          ...current,
          application: {
            ...current.application,
            offerDeadline: responseDeadline,
            offerStatus: "open",
            status: "offered",
          },
        }),
        queryKey,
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
      onResult(result);
      if (result.ok) {
        offerDialogOpen = false;
      }
    },
    validators: { onSubmit: offerDraftSchema },
  }));
  const offerSubmitting = offerForm.useSelector((state) => state.isSubmitting);

  const withdrawForm = createForm(() => ({
    defaultValues: { offerId: offerId ?? "", reason: "" },
    onSubmit: async ({ value }) => {
      const result = await employerWrite<CacheData>({
        action: "withdrawOffer",
        alsoInvalidate,
        body: employerBody(scope, {
          offerId: value.offerId,
          reason: value.reason.trim(),
        }),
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
        queryKey,
      });
      onResult(result);
    },
    validators: { onSubmit: withdrawDraftSchema },
  }));

  const offerConfirm = $derived(
    employerActionConfirm({
      ...record,
      deadline: offerDeadlineValue ? formatManilaDate(offerDeadlineValue) : null,
      effect: "send_offer",
    })
  );
  const withdrawConfirm = $derived(
    employerActionConfirm({ ...record, deadline: null, effect: "withdraw_offer" })
  );

  const askOffer = () => {
    if (!offerDeadlineValue) {
      offerProblem = "Pick the answer deadline before you send the offer.";
      return;
    }
    offerProblem = "";
    offerDialogOpen = true;
  };

  const confirmOffer = () => {
    offerForm.setFieldValue("responseDeadline", offerDeadlineValue);
    void offerForm.handleSubmit();
  };

  const confirmWithdraw = (reason: string) => {
    withdrawForm.setFieldValue("reason", reason);
    void withdrawForm.handleSubmit();
  };
</script>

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
                onchange={(event) =>
                  field.handleChange(
                    event.currentTarget.value as "onsite" | "phone" | "video"
                  )}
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
          {#if offerId}
            <Button
              onclick={() => (withdrawDialogOpen = true)}
              size="lg"
              type="button"
              variant="outline"
            >
              Withdraw the offer
            </Button>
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
                  oninput={(event) => {
                    onDeadlineChange(event.currentTarget.value);
                    field.handleChange(event.currentTarget.value);
                  }}
                  required
                  type="date"
                  value={offerDeadlineValue}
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

<ConfirmDialog
  bind:open={offerDialogOpen}
  confirmLabel={offerConfirm.confirmLabel}
  description={offerConfirm.detail}
  onConfirm={confirmOffer}
  title={offerConfirm.title}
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
