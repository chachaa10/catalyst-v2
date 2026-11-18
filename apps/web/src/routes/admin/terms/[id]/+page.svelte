<script lang="ts">
  import { updateTermSchema } from "@catalyst-v2/core/academics/contract";
  import { tick, untrack } from "svelte";
  import { superForm } from "sveltekit-superforms";
  import { zod4Client } from "sveltekit-superforms/adapters";
  import { enhance } from "$app/forms";

  import {
    formatCount,
    formatDate,
    formatDateTime,
    formatStatus,
  } from "#lib/admin/format.ts";
  import {
    Banner,
    ConfirmDialog,
    EmptyState,
    FormActions,
    LiveRegion,
    LoadingButton,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/index.js";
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
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { feedback } from "#lib/feedback/register.ts";
  import { fieldErrors } from "#lib/form-errors.ts";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const superform = untrack(() =>
    superForm(data.updateForm, { validators: zod4Client(updateTermSchema) })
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
  let archiveReason = $state("");
  let restoreReason = $state("");
  let closeNote = $state("");
  let archiveOpen = $state(false);
  let restoreOpen = $state(false);
  let closeOpen = $state(false);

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
    if (data.notice === "saved") {
      return feedback.saveTerm.success;
    }
    return null;
  });

  const announcement = $derived(
    noticeText ?? $updateMessage ?? form?.message ?? ""
  );

  const confirmArchive = async (reason: string) => {
    archiveReason = reason;
    await tick();
    archiveForm?.requestSubmit();
  };

  const confirmRestore = async (reason: string) => {
    restoreReason = reason;
    await tick();
    restoreForm?.requestSubmit();
  };

  const confirmClose = async (note: string) => {
    closeNote = note;
    await tick();
    closeForm?.requestSubmit();
  };
</script>

<div class="space-y-6">
  <PageHeader
    description={`${term.code.toUpperCase()} / ${formatDate(term.startsAt)} to ${formatDate(term.endsAt)}`}
    title={term.name}
  >
    {#snippet actions()}
      <StatusBadge label={formatStatus(term.state)} tone="active" />
      <Button href="/admin/terms" variant="outline">Back to terms</Button>
    {/snippet}
  </PageHeader>

  <LiveRegion message={announcement} />

  {#if noticeText}
    <Banner description={noticeText} tone="success" />
  {/if}

  {#if form?.message}
    <Banner description={form.message} tone="error" />
  {/if}

  {#if $updateMessage}
    <Banner description={$updateMessage} tone="error" />
  {/if}

  {#if term.archivedAt}
    <Banner
      description="This term sits in the archive. Restore it before you change its details or state."
      tone="warning"
    />
  {/if}

  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <SummaryCard label="Audit events" value={formatCount(audit.length, "event")} />
    <SummaryCard label="Sections" value={formatCount(term.sectionCount, "section")} />
    <SummaryCard label="Students" value={formatCount(term.studentCount, "student")} />
    <SummaryCard label="Courses" value={formatCount(term.courseCount, "course")} />
  </div>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      {#if !term.archivedAt}
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">Edit term</CardTitle>
            <CardDescription class="leading-6">
              Update the code, name, or dates. The audit log records the change.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              class="grid gap-4 sm:grid-cols-2"
              method="post"
              action="?/update"
              novalidate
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
                <Input
                  aria-invalid={$errors.startsAt ? true : undefined}
                  bind:value={$updateData.startsAt}
                  id="startsAt"
                  name="startsAt"
                  type="date"
                />
                <Field.Error errors={fieldErrors($errors.startsAt)} />
              </Field.Field>

              <Field.Field data-invalid={$errors.endsAt ? true : undefined}>
                <Field.Label for="endsAt">End date</Field.Label>
                <Input
                  aria-invalid={$errors.endsAt ? true : undefined}
                  bind:value={$updateData.endsAt}
                  id="endsAt"
                  name="endsAt"
                  type="date"
                />
                <Field.Error errors={fieldErrors($errors.endsAt)} />
              </Field.Field>

              <div class="sm:col-span-2">
                <FormActions>
                  <LoadingButton
                    loading={$submitting}
                    loadingLabel="Saving changes"
                    type="submit"
                    variant="secondary"
                  >
                    Save changes
                  </LoadingButton>
                </FormActions>
              </div>
            </form>
          </CardContent>
        </Card>
      {/if}

      {#if !term.archivedAt}
        <Card>
          <CardHeader>
            <CardTitle class="text-lg font-semibold">Term state</CardTitle>
            <CardDescription class="leading-6">
              Only one term can be active. A closed term stays closed.
            </CardDescription>
          </CardHeader>

          <CardContent class="grid gap-4">
            {#if data.canActivate || data.canClose}
              <form
                bind:this={closeForm}
                method="post"
                action="?/close"
                novalidate
                use:enhance
              >
                <input type="hidden" name="note" bind:value={closeNote} />
              </form>

              <div class="flex flex-wrap gap-2">
                {#if data.canActivate}
                  <form method="post" action="?/activate" novalidate use:enhance>
                    <Button type="submit">Set active</Button>
                  </form>
                {/if}
                {#if data.canClose}
                  <Button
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
          </CardContent>
        </Card>
      {/if}

      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Audit</CardTitle>
          <CardDescription>Term state changes are recorded here.</CardDescription>
        </CardHeader>

        <CardContent>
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
                    {row.actorId ? `/ ${row.actorId}` : ""}
                  </p>
                </li>
              {/each}
            </ul>
          {/if}
        </CardContent>
      </Card>
    </div>

    <aside class="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Record</CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>

      <Card>
        {#if term.archivedAt}
          <CardHeader>
            <CardTitle class="text-lg font-semibold">Restore term</CardTitle>
            <CardDescription class="leading-6">
              Restored terms keep their previous state. Review the state when the
              records are ready.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              bind:this={restoreForm}
              method="post"
              action="?/restore"
              novalidate
              use:enhance
            >
              <input type="hidden" name="reason" bind:value={restoreReason} />
            </form>
            <Button onclick={() => (restoreOpen = true)} variant="secondary">
              Restore term
            </Button>
          </CardContent>
        {:else}
          <CardHeader>
            <CardTitle class="text-lg font-semibold">Archive term</CardTitle>
            <CardDescription class="leading-6">
              Archiving hides the term from active lists. The term must not be
              active and must have no active sections.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              bind:this={archiveForm}
              method="post"
              action="?/archive"
              novalidate
              use:enhance
            >
              <input type="hidden" name="reason" bind:value={archiveReason} />
            </form>
            <Button onclick={() => (archiveOpen = true)} variant="destructive">
              Archive term
            </Button>
          </CardContent>
        {/if}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle class="text-lg font-semibold">Related records</CardTitle>
        </CardHeader>
        <CardContent>
          <ul class="divide-y divide-border">
            <li>
              <a
                class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-primary"
                href={`/admin/sections?term=${encodeURIComponent(term.code)}`}
              >
                Sections
                <span class="text-muted-foreground">Open list</span>
              </a>
            </li>
            <li>
              <a
                class="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-primary"
                href="/admin/catalog"
              >
                Course catalog
                <span class="text-muted-foreground">Open</span>
              </a>
            </li>
          </ul>
        </CardContent>
      </Card>
    </aside>
  </div>
</div>

<ConfirmDialog
  bind:open={archiveOpen}
  confirmLabel="Archive term"
  danger
  description="The term leaves the active lists. The reason stays on the audit row."
  onConfirm={confirmArchive}
  reason="required"
  reasonPlaceholder="Why is this term archived?"
  title="Archive this term?"
/>

<ConfirmDialog
  bind:open={restoreOpen}
  confirmLabel="Restore term"
  description="Restored terms keep their previous state."
  onConfirm={confirmRestore}
  reason="optional"
  reasonPlaceholder="Why is this term restored?"
  title="Restore this term?"
/>

<ConfirmDialog
  bind:open={closeOpen}
  confirmLabel="Close term"
  description="A closed term stays closed. Write a note for the audit row."
  onConfirm={confirmClose}
  reason="optional"
  reasonLabel="Note"
  reasonPlaceholder="Add context for the state change."
  title="Close this term?"
/>
