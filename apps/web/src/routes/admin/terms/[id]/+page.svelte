<script lang="ts">
import { invalidate } from "$app/navigation";
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import {
    archiveRecordSchema,
    updateTermSchema,
  } from "@catalyst-v2/core/academics/contract";
  import { createForm } from "@tanstack/svelte-form";
  import { Schema } from "effect";
  import { tick, untrack } from "svelte";
  import { z } from "zod";

  import { formatCount, formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    EmptyState,
    FormActions,
    LoadingButton,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";
  import { feedback } from "#lib/feedback/register.ts";

  import * as Field from "#lib/components/ui/field/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";

  import { postAction } from "@/routes/admin/terms/form-action.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  type Values = typeof data.values;

  type FieldErrorsInput = readonly unknown[] | null | undefined;

  interface FormError<FormValues> {
    readonly error?: string | null;
    readonly errors?: Partial<Record<keyof FormValues, string[]>>;
    readonly message?: string;
    readonly values: FormValues;
  }

  const errorTextSchema = z.string();
  const errorObjectSchema = z.looseObject({ message: z.string() });

  const errorMessages = (errors: FieldErrorsInput) => {
    if (errors === null || errors === undefined) {
      return [];
    }

    const messages: string[] = [];

    for (const error of errors) {
      const text = errorTextSchema.safeParse(error);
      const object = errorObjectSchema.safeParse(error);

      if (text.success) {
        messages.push(text.data);
      } else if (object.success) {
        messages.push(object.data.message);
      }
    }

    return messages;
  };

  const isText = (value: unknown): value is string =>
    Schema.is(Schema.String)(value);

  const isFormWithValues = (value: unknown): value is FormError<Values> =>
    typeof value === "object" &&
    value !== null &&
    "values" in value &&
    value.values !== undefined &&
    value.values !== null;

  const initial = untrack(() => (isFormWithValues(form) ? form : null));
  let updateError = $state(initial?.error ?? "");
  let updateNotice = $state("");
  let updateElement: HTMLFormElement | undefined;

  const rememberUpdate = (element: HTMLFormElement) => {
    updateElement = element;

    return () => {
      updateElement = undefined;
    };
  };

  const updateForm = createForm(() => ({
    defaultValues: initial?.values ?? data.values,
    onSubmit: async ({ value, formApi }) => {
      updateError = "";
      updateNotice = "";
      const result = await postAction("?/update", value);

      if (result?.type === "success" && result.data) {
        const fields = new Map(Object.entries(result.data));
        const notice: unknown = fields.get("notice");
        updateNotice = isText(notice) ? notice : "";
        await invalidate(`app:term:${term.id}`);
        formApi.reset(data.values);

        return;
      }

      updateError =
        result?.type === "failure"
          ? failureText(result, "The term was not saved. Try again.")
          : "The term was not saved. Try again.";
    },
    onSubmitInvalid: async () => {
      await tick();
      updateElement
        ?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
        ?.focus();
    },
    validators: { onBlur: updateTermSchema, onSubmit: updateTermSchema },
  }));

  const isUpdating = updateForm.useSelector((state) => state.isSubmitting);
  const updateValues = updateForm.useSelector((state) => state.values);

  const hasChanges = $derived(
    updateValues.current.code.trim().toUpperCase() !== data.values.code.toUpperCase() ||
      updateValues.current.name.trim() !== data.values.name ||
      updateValues.current.startsAt !== data.values.startsAt ||
      updateValues.current.endsAt !== data.values.endsAt
  );

  const term = $derived(data.term);
  const audit = $derived(data.audit);

  let archivePanelOpen = $state(false);
  let restoreOpen = $state(false);
  let closeOpen = $state(false);
  let activateOpen = $state(false);
  let archiveError = $state("");
  let confirmPending = $state(false);

  const noticeText = $derived.by(() => {
    if (data.notice === "active") {
      return feedback.setTermActive.success;
    }

    if (data.notice === "closed") {
      return feedback.closeTerm.success;
    }

    if (data.notice === "saved") {
      return feedback.saveTerm.announce;
    }

    return null;
  });

  const outcomeTones = {
    denied: "danger",
    done: "success",
    failed: "danger",
  } satisfies Record<string, StatusTone>;

  const outcomeTone = (outcome: string) =>
    Object.entries(outcomeTones).find(([key]) => key === outcome)?.[1] ??
    "neutral";

  interface ConfirmOutcome {
    error?: string;
    ok: boolean;
  }

  const failureText = (result: Awaited<ReturnType<typeof postAction>>, fallback: string) => {
    if (!result || result.type !== "failure") {
      return fallback;
    }

    const payload = Schema.is(
      Schema.Record(Schema.String, Schema.Unknown)
    )(result.data)
      ? result.data
      : {};

    const message: unknown = new Map(Object.entries(payload)).get("message");

    return isText(message) && message.trim() !== ""
      ? withoutBracketHint(message)
      : fallback;
  };

  const confirm = async (
    action: "activate" | "close" | "restore",
    values: Record<string, string>
  ) => {
    if (confirmPending) {
      return {
        error: "Wait for the current change to finish.",
        ok: false,
      } satisfies ConfirmOutcome;
    }

    confirmPending = true;
    const result = await postAction(`?/${action}`, values);
    confirmPending = false;

    if (result?.type === "redirect") {
      return { ok: true } satisfies ConfirmOutcome;
    }

    if (!result || result.type === "failure" || result.type === "error") {
      return {
        error: failureText(result, "The action did not run. Try again."),
        ok: false,
      } satisfies ConfirmOutcome;
    }

    return { ok: true } satisfies ConfirmOutcome;
  };

  const archiveForm = createForm(() => ({
    defaultValues: { reason: "" },
    onSubmit: async ({ value }) => {
      const result = await postAction("?/archive", value);

      if (result?.type === "redirect") {
        archivePanelOpen = false;
        archiveError = "";

        return;
      }

      archiveError = failureText(result, "The term was not archived. Try again.");
    },
    validators: { onSubmit: archiveRecordSchema },
  }));

  const isArchiving = archiveForm.useSelector((state) => state.isSubmitting);
</script>

<svelte:head>
  <title>{term.name} · Catalyst</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
  <PageHeader
    description={`${term.code.toUpperCase()} / ${formatDate(term.startsAt)} to ${formatDate(term.endsAt)}`}
    title={term.name}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/terms" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" />
        Back to terms
      </Button>
    {/snippet}
    {#snippet actions()}
      <StatusBadge
        label={formatStatus(term.state)}
        tone={term.state === "active"
          ? "active"
          : term.state === "closed"
            ? "neutral"
            : "warning"}
      />
    {/snippet}
  </PageHeader>

  <ActionFeedback
    clearParam="notice"
    message={updateError || (form && "message" in form ? String(form.message ?? "") : null)}
    notice={updateNotice || noticeText}
  />

  {#if term.archivedAt}
    <Banner
      description="This term sits in the archive. Restore it before you change its details or state."
      tone="warning"
    />
  {/if}

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:grid-cols-4 sm:p-5">
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Audit events</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{formatCount(audit.length, "event")}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Sections</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{formatCount(term.sectionCount, "section")}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Students</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{formatCount(term.studentCount, "student")}</dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Courses</dt>
      <dd class="mt-1 font-semibold break-words tabular-nums">{formatCount(term.courseCount, "course")}</dd>
    </div>
  </dl>

  <div class="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
    <div class="space-y-6">
      {#if !term.archivedAt}
        <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Edit term</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Update the code, name, or dates. The audit log records the change.
            </p>
          </header>

          <form
            class="grid gap-4 sm:grid-cols-2"
            method="post"
            action="?/update"
            novalidate
            {@attach rememberUpdate}
            onsubmit={(event) => {
              event.preventDefault();
              if (!isUpdating.current) {
                void updateForm.handleSubmit();
              }
            }}
          >
            <updateForm.Field name="code">
              {#snippet children(field)}
                {@const errors =
                  initial?.errors?.code ??
                  errorMessages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label for="code">Term code</Field.Label>
                  <Input
                    aria-describedby={errors.length ? "code-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    autocomplete="off"
                    class="uppercase"
                    id="code"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    value={field.state.value}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="code-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </updateForm.Field>

            <updateForm.Field name="name">
              {#snippet children(field)}
                {@const errors =
                  initial?.errors?.name ??
                  errorMessages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label for="name">Term name</Field.Label>
                  <Input
                    aria-describedby={errors.length ? "name-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    autocomplete="off"
                    id="name"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    value={field.state.value}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="name-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </updateForm.Field>

            <updateForm.Field name="startsAt">
              {#snippet children(field)}
                {@const errors =
                  initial?.errors?.startsAt ??
                  errorMessages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label for="startsAt">Start date</Field.Label>
                  <Input
                    aria-describedby={errors.length ? "startsAt-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    class="h-12"
                    id="startsAt"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    type="date"
                    value={field.state.value}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="startsAt-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </updateForm.Field>

            <updateForm.Field name="endsAt">
              {#snippet children(field)}
                {@const errors =
                  initial?.errors?.endsAt ??
                  errorMessages(field.state.meta.errors)}
                <Field.Field data-invalid={errors.length ? true : undefined}>
                  <Field.Label for="endsAt">End date</Field.Label>
                  <Input
                    aria-describedby={errors.length ? "endsAt-error" : undefined}
                    aria-invalid={errors.length ? true : undefined}
                    class="h-12"
                    id="endsAt"
                    name={field.name}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                    type="date"
                    value={field.state.value}
                  />
                  {#if errors.length}
                    <Field.Error errors={errors.map((message) => ({ message }))} id="endsAt-error" />
                  {/if}
                </Field.Field>
              {/snippet}
            </updateForm.Field>

            <div class="sm:col-span-2">
              <FormActions>
                <LoadingButton
                  class="h-10"
                  disabled={!hasChanges || isUpdating.current}
                  loading={isUpdating.current}
                  loadingLabel="Saving changes"
                  type="submit"
                >
                  Save changes
                </LoadingButton>
              </FormActions>
            </div>
          </form>
        </section>
      {/if}

      {#if !term.archivedAt}
        <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Term state</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Only one term can be active. A closed term stays closed.
            </p>
          </header>

          <div class="grid gap-4">
            {#if data.canActivate || data.canClose}
              <div class="flex flex-wrap gap-2">
                {#if data.canActivate}
                  
                  <form action="?/activate" method="post">
                    <Button
                      class="h-10"
                      disabled={confirmPending}
                      onclick={(event) => {
                        event.preventDefault();
                        activateOpen = true;
                      }}
                      type="submit"
                    >
                      Set active
                    </Button>
                  </form>
                {/if}
                {#if data.canClose}
                  
                  <form action="?/close" method="post">
                    <input name="note" type="hidden" value="" />
                    <input name="state" type="hidden" value="closed" />
                    <Button
                      class="h-10"
                      disabled={confirmPending}
                      onclick={(event) => {
                        event.preventDefault();
                        closeOpen = true;
                      }}
                      type="submit"
                      variant="secondary"
                    >
                      Close term
                    </Button>
                  </form>
                {/if}
              </div>
            {:else}
              <Banner description="This term has no available state change." tone="info" />
            {/if}
          </div>
        </section>
      {/if}

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Audit</h2>
          <p class="max-w-prose leading-relaxed text-muted-foreground">Term state changes are recorded here.</p>
        </header>

        {#if audit.length === 0}
          <EmptyState
            description="State changes will appear after the first update."
            title="No audit entries."
          />
        {:else}
          <ul class="divide-y divide-border">
            {#each audit as row (row.id)}
              <li class="py-4 first:pt-0 last:pb-0">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <StatusBadge label={formatStatus(row.outcome)} tone={outcomeTone(row.outcome)} />
                    <span class="text-sm font-medium text-foreground">{formatStatus(row.action)}</span>
                  </div>
                  <time class="text-[13px] text-muted-foreground" datetime={new Date(row.createdAt).toISOString()}>
                    {formatDateTime(row.createdAt)}
                  </time>
                </div>
                {#if row.reason}
                  <p class="mt-2 text-sm leading-6 text-muted-foreground">{row.reason}</p>
                {/if}
                <p class="mt-2 text-[13px] text-muted-foreground">{row.actorRole ?? "System"}</p>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>

    <aside class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Record</h2></header>
        <dl class="divide-y divide-border text-sm">
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Code</dt>
            <dd class="text-right font-medium uppercase tabular-nums">{term.code}</dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Starts</dt>
            <dd class="text-right font-medium">{formatDate(term.startsAt)}</dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Ends</dt>
            <dd class="text-right font-medium">{formatDate(term.endsAt)}</dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Created</dt>
            <dd class="text-right font-medium">{formatDateTime(term.createdAt)}</dd>
          </div>
          <div class="flex items-start justify-between gap-4 py-3">
            <dt class="text-muted-foreground">Updated</dt>
            <dd class="text-right font-medium">{formatDateTime(term.updatedAt)}</dd>
          </div>
        </dl>
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        {#if term.archivedAt}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Restore term</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Restored terms keep their previous state. Review the state when the
              records are ready.
            </p>
          </header>
          
          <form action="?/restore" method="post">
            <Button
              class="h-10"
              disabled={confirmPending}
              onclick={(event) => {
                event.preventDefault();
                restoreOpen = true;
              }}
              type="submit"
              variant="secondary"
            >
              Restore term
            </Button>
          </form>
        {:else}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Archive term</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Archiving hides the term from active lists. The term must not be
              active and must have no active sections.
            </p>
          </header>
          {#if archivePanelOpen}
            <form
              class="grid gap-3"
              method="post"
              action="?/archive"
              novalidate
              onsubmit={(event) => {
                event.preventDefault();
                if (!isArchiving.current) {
                  void archiveForm.handleSubmit();
                }
              }}
            >
              <archiveForm.Field name="reason">
                {#snippet children(field)}
                  {@const errors =
                    errorMessages(field.state.meta.errors)}
                  <div class="grid gap-1.5">
                    <Label class="font-semibold text-foreground" for="archive-reason">Reason</Label>
                    <Textarea
                      aria-describedby={errors.length || archiveError ? "archive-reason-error" : undefined}
                      aria-invalid={errors.length || archiveError ? "true" : undefined}
                      id="archive-reason"
                      name={field.name}
                      onblur={field.handleBlur}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                      placeholder="Why is this term archived?"
                      value={field.state.value}
                    />
                    {#if errors.length}
                      <Field.Error errors={errors.map((message) => ({ message }))} id="archive-reason-error" />
                    {/if}
                  </div>
                {/snippet}
              </archiveForm.Field>

              {#if archiveError}
                <p class="flex items-start gap-2 text-sm font-medium text-danger-ink" id="archive-reason-error" role="alert">
                  <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {archiveError}
                </p>
              {/if}

              <div class="flex flex-wrap items-center gap-2">
                <LoadingButton
                  class="h-10"
                  disabled={isArchiving.current}
                  loading={isArchiving.current}
                  loadingLabel="Archiving term"
                  type="submit"
                  variant="destructive"
                >
                  Archive term
                </LoadingButton>
                <Button
                  class="h-10"
                  onclick={() => {
                    archivePanelOpen = false;
                    archiveError = "";
                  }}
                  type="button"
                  variant="secondary"
                >
                  Cancel
                </Button>
              </div>
            </form>
          {:else}
            <Button class="h-10" onclick={() => (archivePanelOpen = true)} variant="destructive">
              Archive term
            </Button>
          {/if}
        {/if}
      </section>

      <section class="grid min-w-0 content-start gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-5">
        <header class="grid gap-1"><h2 class="text-xl leading-snug font-semibold">Related records</h2></header>
        <ul class="divide-y divide-border">
          <li>
            <a class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-link" href={`/admin/sections?term=${encodeURIComponent(term.code)}`}>
              Sections <span class="text-muted-foreground">Open</span>
            </a>
          </li>
          <li>
            <a class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-link" href="/admin/courses">
              Course catalog <span class="text-muted-foreground">Open</span>
            </a>
          </li>
        </ul>
      </section>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore term"
  description="Restored terms keep their previous state. The audit row records the restore."
  onConfirm={(reason) => confirm("restore", { reason: reason || "Restored by an admin." })}
  title="Restore this term?"
/>

<ConfirmDialog
  bind:open={closeOpen}
  confirmLabel="Close term"
  danger
  description="A closed term stays closed. The audit row records the state change."
  onConfirm={() => confirm("close", { note: "", state: "closed" })}
  title="Close this term?"
/>

<ConfirmDialog
  bind:open={activateOpen}
  confirmLabel="Set term active"
  description="The term becomes the active term. Only one term can be active, and the audit row records the change."
  onConfirm={() => confirm("activate", {})}
  title="Set this term active?"
/>
