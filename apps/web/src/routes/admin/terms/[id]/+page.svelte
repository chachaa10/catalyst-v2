<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import { updateTermSchema } from "@catalyst-v2/core/academics/contract";
  import { untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";
  import type { ActionResult, SubmitFunction } from "$app/forms";
  import { enhance } from "$app/forms";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import {
    formatCount,
    formatDate,
    formatDateTime,
    formatStatus,
  } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    DatePicker,
    EmptyState,
    FormActions,
    LoadingButton,
    PageHeader,
    StatusBadge,

  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import ActionFeedback from "#lib/feedback/action-feedback.svelte";

  import * as Field from "#lib/components/ui/field/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts";
  import { feedback } from "#lib/feedback/register.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.updateForm, {
      validationMethod: "onblur",
      validators: zod4Client(updateTermSchema),
    })
  );
  const {
    form: updateData,
    enhance: updateEnhance,
    message: updateMessage,
    errors,
    submitting,
  } = superform;

  const term = $derived(data.term);
  const audit = $derived(data.audit);

  let archiveForm = $state<HTMLFormElement | null>(null);
  let restoreForm = $state<HTMLFormElement | null>(null);
  let closeForm = $state<HTMLFormElement | null>(null);
  let activateForm = $state<HTMLFormElement | null>(null);
  let archiveReason = $state("");
  let archiveError = $state("");
  let archiveSubmitting = $state(false);
  let archivePanelOpen = $state(false);
  let restoreOpen = $state(false);
  let closeOpen = $state(false);
  let activateOpen = $state(false);
  let saved = $state(false);

  const clearSaved = () => {
    saved = false;
  };

  /** The note clears after three seconds. An edit clears it sooner. */
  $effect(() => {
    if (!saved) {
      return;
    }
    const timer = setTimeout(() => {
      saved = false;
    }, 3000);
    return () => {
      clearTimeout(timer);
    };
  });

  /** The notice named the save. The page holds the value, so it answers here. */
  const clearNoticeParam = () => {
    const url = new URL(page.url.href);
    if (!url.searchParams.has("notice")) {
      return;
    }
    url.searchParams.delete("notice");
    void goto(url.href, {
      replace: true,
      reset: false,
      shallow: true,
      state: page.state,
    });
  };

  $effect(() => {
    if (data.notice !== "saved" || !page.url.searchParams.has("notice")) {
      return;
    }
    saved = true;
    clearNoticeParam();
  });

  const outcomeTones: Record<string, StatusTone> = {
    denied: "danger",
    done: "success",
    failed: "danger",
  };

  const outcomeTone = (outcome: string): StatusTone =>
    outcomeTones[outcome] ?? "neutral";

  const noticeText = $derived.by(() => {
    if (data.notice === "active") {
      return feedback.setTermActive.success;
    }
    if (data.notice === "closed") {
      return feedback.closeTerm.success;
    }
    return null;
  });

  interface ConfirmOutcome {
    error?: string;
    ok: boolean;
  }

  let settleConfirm: ((outcome: ConfirmOutcome) => void) | null = null;

  const failureText = (result: ActionResult, fallback: string) => {
    if (result.type !== "failure") {
      return fallback;
    }
    const payload = result.data as { message?: unknown } | undefined;
    return typeof payload?.message === "string" &&
      payload.message.trim() !== ""
      ? withoutBracketHint(payload.message)
      : fallback;
  };

  const dialogEnhance: SubmitFunction = () => async ({ result, update }) => {
    const settle = settleConfirm;
    settleConfirm = null;

    if (result.type === "success" || result.type === "redirect") {
      await update();
      settle?.({ ok: true });
      return;
    }

    settle?.({
      error: failureText(result, "The action did not run. Try again."),
      ok: false,
    });
  };

  const confirmForm = (
    element: HTMLFormElement | null
  ): Promise<ConfirmOutcome> => {
    if (!element) {
      return Promise.resolve({
        error: "The action did not run. Try again.",
        ok: false,
      });
    }
    const { promise, resolve } = Promise.withResolvers<ConfirmOutcome>();
    settleConfirm = resolve;
    element.requestSubmit();
    return promise;
  };

  const archiveEnhance: SubmitFunction = ({ cancel }) => {
    if (archiveReason.trim().length === 0) {
      archiveError = "Enter a reason before you archive the term.";
      cancel();
      return;
    }

    archiveSubmitting = true;
    archiveError = "";

    return async ({ result, update }) => {
      archiveSubmitting = false;

      if (result.type === "failure" || result.type === "error") {
        archiveError = failureText(
          result,
          "The term was not archived. Try again."
        );
        return;
      }

      archiveReason = "";
      await update();
    };
  };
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
    message={$updateMessage ?? form?.message}
    notice={noticeText}
  />

  {#if term.archivedAt}
    <Banner
      description="This term sits in the archive. Restore it before you change its details or state."
      tone="warning"
    />
  {/if}

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-border pb-6 sm:grid-cols-4">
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
        <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Edit term</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Update the code, name, or dates. The audit log records the change.
            </p>
          </header>

          <div>
            <form
              class="grid gap-4 sm:grid-cols-2"
              method="post"
              action="?/update"
              novalidate
              onchange={clearSaved}
              oninput={clearSaved}
              use:updateEnhance
            >
              <Field.Field data-invalid={$errors.code ? true : undefined}>
                <Field.Label for="code">Term code</Field.Label>
                <Input
                  aria-invalid={$errors.code ? true : undefined}
                  autocomplete="off"
                  bind:value={$updateData.code}
                  class="uppercase"
                  id="code"
                  name="code"
                />
                <Field.Error errors={fieldErrors($errors.code)} />
              </Field.Field>

              <Field.Field data-invalid={$errors.name ? true : undefined}>
                <Field.Label for="name">Term name</Field.Label>
                <Input
                  aria-invalid={$errors.name ? true : undefined}
                  autocomplete="off"
                  bind:value={$updateData.name}
                  id="name"
                  name="name"
                />
                <Field.Error errors={fieldErrors($errors.name)} />
              </Field.Field>

              <Field.Field data-invalid={$errors.startsAt ? true : undefined}>
                <Field.Label for="startsAt">Start date</Field.Label>
                <DatePicker
                  bind:value={$updateData.startsAt}
                  id="startsAt"
                  invalid={Boolean($errors.startsAt)}
                  name="startsAt"
                />
                <Field.Error errors={fieldErrors($errors.startsAt)} />
              </Field.Field>

              <Field.Field data-invalid={$errors.endsAt ? true : undefined}>
                <Field.Label for="endsAt">End date</Field.Label>
                <DatePicker
                  bind:value={$updateData.endsAt}
                  id="endsAt"
                  invalid={Boolean($errors.endsAt)}
                  name="endsAt"
                />
                <Field.Error errors={fieldErrors($errors.endsAt)} />
              </Field.Field>

              <div class="sm:col-span-2">
                <FormActions>
                  <LoadingButton
                    class="h-10"
                    loading={$submitting}
                    loadingLabel="Saving changes"
                    type="submit"
                  >
                    Save changes
                  </LoadingButton>
                  {#if saved}
                    <p class="text-sm font-medium text-success-ink" role="status">
                      Saved.
                    </p>
                  {/if}
                </FormActions>
              </div>
            </form>
          </div>
        </section>
      {/if}

      {#if !term.archivedAt}
        <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Term state</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Only one term can be active. A closed term stays closed.
            </p>
          </header>

          <div class="grid gap-4">
            {#if data.canActivate || data.canClose}
              <form
                bind:this={closeForm}
                method="post"
                action="?/close"
                novalidate
                use:enhance={dialogEnhance}
              ></form>

              <form
                bind:this={activateForm}
                method="post"
                action="?/activate"
                novalidate
                use:enhance={dialogEnhance}
              ></form>

              <div class="flex flex-wrap gap-2">
                {#if data.canActivate}
                  <Button
                    class="h-10"
                    onclick={() => (activateOpen = true)}
                    type="button"
                  >
                    Set active
                  </Button>
                {/if}
                {#if data.canClose}
                  <Button
                    class="h-10"
                    onclick={() => (closeOpen = true)}
                    type="button"
                    variant="secondary"
                  >
                    Close term
                  </Button>
                {/if}
              </div>
            {:else}
              <Banner
                description="This term has no available state change."
                tone="info"
              />
            {/if}
          </div>
        </section>
      {/if}

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Audit</h2>
          <p class="max-w-prose leading-relaxed text-muted-foreground">Term state changes are recorded here.</p>
        </header>

        <div>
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
                      <StatusBadge
                        label={formatStatus(row.outcome)}
                        tone={outcomeTone(row.outcome)}
                      />
                      <span class="text-sm font-medium text-foreground">
                        {formatStatus(row.action)}
                      </span>
                    </div>
                    <time
                      class="text-[13px] text-muted-foreground"
                      datetime={new Date(row.createdAt).toISOString()}
                    >
                      {formatDateTime(row.createdAt)}
                    </time>
                  </div>

                  {#if row.reason}
                    <p class="mt-2 text-sm leading-6 text-muted-foreground">
                      {row.reason}
                    </p>
                  {/if}

                  <p class="mt-2 text-[13px] text-muted-foreground">
                    {row.actorRole ?? "System"}
                  </p>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </section>
    </div>

    <aside class="space-y-6">
      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Record</h2>
        </header>
        <div>
          <dl class="divide-y divide-border text-sm">
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Code</dt>
              <dd class="text-right font-medium uppercase tabular-nums">
                {term.code}
              </dd>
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
              <dd class="text-right font-medium">
                {formatDateTime(term.createdAt)}
              </dd>
            </div>
            <div class="flex items-start justify-between gap-4 py-3">
              <dt class="text-muted-foreground">Updated</dt>
              <dd class="text-right font-medium">
                {formatDateTime(term.updatedAt)}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        {#if term.archivedAt}
          <header class="grid gap-1">
            <h2 class="text-xl leading-snug font-semibold">Restore term</h2>
            <p class="max-w-prose leading-relaxed text-muted-foreground">
              Restored terms keep their previous state. Review the state when the
              records are ready.
            </p>
          </header>
          <div>
            <form
              bind:this={restoreForm}
              method="post"
              action="?/restore"
              novalidate
              use:enhance={dialogEnhance}
            ></form>
            <Button class="h-10" onclick={() => (restoreOpen = true)} variant="secondary">
              Restore term
            </Button>
          </div>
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
              bind:this={archiveForm}
              class="grid gap-3"
              method="post"
              action="?/archive"
              novalidate
              use:enhance={archiveEnhance}
            >
              <div class="grid gap-1.5">
                <Label class="font-semibold text-foreground" for="archive-reason">
                  Reason
                </Label>
                <Textarea
                  aria-describedby={archiveError ? "archive-reason-error" : undefined}
                  aria-invalid={archiveError ? "true" : undefined}
                  bind:value={archiveReason}
                  id="archive-reason"
                  name="reason"
                  placeholder="Why is this term archived?"
                  required
                />
              </div>

              {#if archiveError}
                <p
                  class="flex items-start gap-2 text-sm font-medium text-danger-ink"
                  id="archive-reason-error"
                  role="alert"
                >
                  <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {archiveError}
                </p>
              {/if}

              <div class="flex flex-wrap items-center gap-2">
                <LoadingButton
                  class="h-10"
                  loading={archiveSubmitting}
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
            <div>
              <Button
                class="h-10"
                onclick={() => (archivePanelOpen = true)}
                variant="destructive"
              >
                Archive term
              </Button>
            </div>
          {/if}
        {/if}
      </section>

      <section class="grid min-w-0 content-start gap-4 first:border-t-0 border-t border-border pt-4">
        <header class="grid gap-1">
          <h2 class="text-xl leading-snug font-semibold">Related records</h2>
        </header>
        <div>
          <ul class="divide-y divide-border">
            <li>
              <a
                class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-link"
                href={`/admin/sections?term=${encodeURIComponent(term.code)}`}
              >
                Sections
                <span class="text-muted-foreground">Open</span>
              </a>
            </li>
            <li>
              <a
                class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-link"
                href="/admin/courses"
              >
                Course catalog
                <span class="text-muted-foreground">Open</span>
              </a>
            </li>
          </ul>
        </div>
      </section>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore term"
  description="Restored terms keep their previous state. The audit row records the restore."
  onConfirm={() => confirmForm(restoreForm)}
  title="Restore this term?"
/>

<ConfirmDialog
  bind:open={closeOpen}
  confirmLabel="Close term"
  danger
  description="A closed term stays closed. The audit row records the state change."
  onConfirm={() => confirmForm(closeForm)}
  title="Close this term?"
/>

<ConfirmDialog
  bind:open={activateOpen}
  confirmLabel="Set term active"
  description="The term becomes the active term. Only one term can be active, and the audit row records the change."
  onConfirm={() => confirmForm(activateForm)}
  title="Set this term active?"
/>
