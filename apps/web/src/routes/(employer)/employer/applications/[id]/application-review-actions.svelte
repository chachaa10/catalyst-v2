<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { QueryKey } from "@tanstack/svelte-query";
  import { z } from "zod";

  import { ConfirmDialog, StatusBadge } from "#lib/components/app/index.js";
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
  import { employerActionConfirm } from "#lib/ojt/employer-application-guidance.js";

  import type { PageProps } from "./$types";
  import { reviewDraftSchema } from "./schemas.js";
  import type { EmployerScope } from "@/routes/(employer)/employer/employer-scope.js";
  import { employerBody, employerWrite } from "@/routes/(employer)/employer/employer-query.js";
  import type {
    EmployerFailure,
    EmployerOutcome,
    EmployerResult,
  } from "@/routes/(employer)/employer/employer-query.js";

  interface Props {
    alsoInvalidate: QueryKey[];
    application: PageProps["data"]["application"];
    onResult: (result: EmployerResult) => void;
    queryKey: QueryKey;
    scope: EmployerScope;
  }

  let { alsoInvalidate, application, onResult, queryKey, scope }: Props =
    $props();

  const client = useQueryClient();
  let rejectDialogOpen = $state(false);

  interface CacheData {
    application: PageProps["data"]["application"];
    offerId: string | null;
  }

  type ReviewStatus = "under_review" | "shortlisted" | "interview" | "rejected";

  interface ReviewValues {
    applicationId: string;
    note: string;
    status: ReviewStatus;
  }

  const reviewDefaults: () => ReviewValues = () => ({
    applicationId: application.applicationId,
    note: application.nextStepNote ?? "",
    status: "under_review",
  });

  const employerResultSchema = z.union([
    z.object({
      ok: z.literal(true),
      outcome: z.custom<EmployerOutcome>(),
    }),
    z.object({
      ok: z.literal(false),
      failure: z.custom<EmployerFailure>(),
    }),
    z.object({
      ok: z.literal(false),
      transport: z.literal(true),
    }),
  ]);

  const savedApplicationSchema = z.looseObject({ applicationId: z.string() });

  const reviewForm = createForm(() => ({
    defaultValues: reviewDefaults(),
    onSubmit: async ({ value }) => {
      const written: unknown = await employerWrite<CacheData>({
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
        queryKey,
        reconcile: (snapshot, raw) => {
          const saved = savedApplicationSchema.safeParse(raw.data);

          return saved.success
            ? {
                ...snapshot,
                application: { ...snapshot.application, ...saved.data },
              }
            : snapshot;
        },
      });

      const parsedResult = employerResultSchema.safeParse(written);

      onResult(
        parsedResult.success
          ? parsedResult.data
          : { ok: false, transport: true }
      );
    },
    validators: { onSubmit: reviewDraftSchema },
  }));

  const reviewSubmitting = reviewForm.useSelector((state) => state.isSubmitting);

  const rejectConfirm = $derived(
    employerActionConfirm({
      companyName: application.companyName,
      deadline: null,
      effect: "reject_application",
      postingTitle: application.postingTitle,
      studentName: application.studentName,
    })
  );

  const confirmReject = (reason: string) => {
    reviewForm.setFieldValue("status", "rejected");
    reviewForm.setFieldValue("note", reason);
    void reviewForm.handleSubmit();

    return Promise.resolve();
  };
</script>

<Card>
  <CardHeader>
    <CardTitle class="text-lg font-semibold">The answer</CardTitle>
    <CardDescription>
      The first useful response stops the delay flag. The state decides what the
      student sees. A rejection needs the record and the reason first.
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
                onchange={(event) =>
                  field.handleChange(
                    event.currentTarget.value as
                      | "under_review"
                      | "shortlisted"
                      | "interview"
                      | "rejected"
                  )}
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
