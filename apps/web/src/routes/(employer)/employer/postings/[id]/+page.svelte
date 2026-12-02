<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import {
    Banner,
    FormActions,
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
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import { closePostingDraftSchema, postingDraftSchema } from "../schemas.js";
  import { employerKey } from "../../employer-scope.js";
  import { employerBody, employerOptions, employerWrite } from "../../employer-query.js";

  let { data, form }: PageProps = $props();

  const client = useQueryClient();
  const scope = $derived(data.scope);
  const options = $derived(
    employerOptions({
      client,
      initialData: {
        canEdit: data.canEdit,
        lock: data.lock,
        posting: data.posting,
        programLabel: data.programLabel,
        publishBlock: data.publishBlock,
        recruitmentBlock: data.recruitmentBlock,
        values: data.values,
      },
      params: { posting: data.posting.id },
      parts: ["posting", data.posting.id],
      scope,
      url: `/employer/data/postings/${data.posting.id}`,
    })
  );
  const query = createQuery(() => options);
  const confirmed: {
    canEdit: boolean;
    lock: PageProps["data"]["lock"];
    posting: PageProps["data"]["posting"];
    programLabel: string;
    publishBlock: PageProps["data"]["publishBlock"];
    recruitmentBlock: string | null;
    values: PageProps["data"]["values"];
  } = $derived(
    query.data ?? {
      canEdit: data.canEdit,
      lock: data.lock,
      posting: data.posting,
      programLabel: data.programLabel,
      publishBlock: data.publishBlock,
      recruitmentBlock: data.recruitmentBlock,
      values: data.values,
    }
  );
  const posting = $derived(confirmed.posting);
  const listKey = $derived(employerKey(scope, "postings", ""));
  const alsoInvalidate = $derived([listKey]);
  const primary = $derived.by(() => {
    if (posting.status === "draft") {
      return "publish";
    }
    if (posting.status === "published") {
      return "close";
    }
    return "reopen";
  });
  const blocked = $derived(
    confirmed.publishBlock !== null || confirmed.recruitmentBlock !== null
  );
  const actionForm: Record<string, unknown> = $derived(
    (form ?? {}) as Record<string, unknown>
  );
  const kept = $derived(
    "values" in actionForm
      ? (actionForm.values as Record<string, string> | undefined)
      : undefined
  );
  const failure = $derived(
    "error" in actionForm ? String(actionForm.error) : ""
  );
  const keptDraft = $derived("kept" in actionForm && actionForm.kept === true);

  let publishProblem = $state("");
  let publishFailed = $state(false);
  let actionProblem = $state("");
  let updateProblem = $state("");
  let updateMessage = $state("");

  type Detail = PageProps["data"]["posting"];
  type CacheData = Omit<PageProps["data"], "actor" | "scope" | "user">;

  const statusWrite = async (
    action: string,
    status: "published" | "closed",
    reason = ""
  ) => {
    actionProblem = "";
    const result = await employerWrite<CacheData>({
      action,
      alsoInvalidate,
      body: employerBody(scope, { postingId: posting.id, reason }),
      client,
      optimistic: (current) => ({ ...current, posting: { ...current.posting, status } }),
      queryKey: options.queryKey,
      reconcile: (snapshot, raw) => {
        const saved = raw.data as Detail | undefined;
        return saved ? { ...snapshot, posting: { ...snapshot.posting, ...saved } } : snapshot;
      },
    });
    if (result.ok) {
      actionProblem = "";
      return;
    }
    actionProblem = "transport" in result
      ? "The result is unknown. Reopen the posting before you act again."
      : result.failure.error;
  };

  const publishForm = createForm(() => ({
    defaultValues: { postingId: posting.id },
    onSubmit: async () => {
      publishProblem = "";
      publishFailed = false;
      const result = await employerWrite<CacheData>({
        action: "publish",
        alsoInvalidate,
        body: employerBody(scope, { postingId: posting.id }),
        client,
        optimistic: (current) => ({
          ...current,
          posting: { ...current.posting, status: "published" as const },
        }),
        queryKey: options.queryKey,
        reconcile: (snapshot, raw) => {
          const saved = raw.data as Detail | undefined;
          return saved ? { ...snapshot, posting: { ...snapshot.posting, ...saved } } : snapshot;
        },
      });
      if (result.ok) {
        return;
      }
      publishFailed = true;
      publishProblem = "transport" in result
        ? "The result is unknown. Reopen the posting before you act again."
        : result.failure.error;
    },
  }));

  const closeForm = createForm(() => ({
    defaultValues: { postingId: posting.id, reason: "" },
    onSubmit: ({ value }) => statusWrite("close", "closed", value.reason.trim()),
    validators: { onSubmit: closePostingDraftSchema },
  }));

  const reopenForm = createForm(() => ({
    defaultValues: { postingId: posting.id },
    onSubmit: () => statusWrite("reopen", "published"),
  }));

  const updateForm = createForm(() => ({
    defaultValues: {
      applicationDeadline: kept?.applicationDeadline ?? data.values.applicationDeadline,
      conditions: kept?.conditions ?? data.values.conditions,
      description: kept?.description ?? data.values.description,
      endsAt: kept?.endsAt ?? data.values.endsAt,
      location: kept?.location ?? data.values.location,
      programId: posting.programId,
      slots: String(kept?.slots ?? data.values.slots),
      startsAt: kept?.startsAt ?? data.values.startsAt,
      title: kept?.title ?? data.values.title,
      workMode: posting.workMode,
    },
    onSubmit: async ({ value }) => {
      updateProblem = "";
      updateMessage = "";
      const result = await employerWrite<CacheData>({
        action: "update",
        alsoInvalidate,
        body: employerBody(scope, {
          ...value,
          applicationDeadline: value.applicationDeadline,
          endsAt: value.endsAt,
          startsAt: value.startsAt,
        }),
        client,
        optimistic: (current) => ({
          ...current,
          posting: {
            ...current.posting,
            conditions: value.conditions.length > 0 ? value.conditions : null,
            description: value.description,
            location: value.location,
            slots: Number(value.slots),
            title: value.title,
            workMode: value.workMode,
          },
        }),
        queryKey: options.queryKey,
      });
      if (result.ok) {
        updateMessage =
          result.outcome.status === "unchanged"
            ? "The posting is already saved. No changes made."
            : (result.outcome.message ?? "The posting is saved.");
        return;
      }
      updateProblem = "transport" in result
        ? "The result is unknown. Reopen the posting before you act again."
        : result.failure.error;
    },
    validators: { onBlur: postingDraftSchema, onSubmit: postingDraftSchema },
  }));
</script>

<svelte:head>
  <title>{posting.title} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${posting.companyName} · ${posting.location} · ${posting.programCode.toUpperCase()} · ${posting.termCode}`}
    title={posting.title}
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(posting.status)} tone={postingTone[posting.status]} />
      <Button href="/employer/postings" variant="outline">Back to the postings</Button>
    {/snippet}
  </PageHeader>

  {#if failure}
    <Banner
      description={failure}
      title={keptDraft || kept ? "The draft stays unpublished" : undefined}
      tone="error"
    />
  {/if}
  {#if publishFailed}
    <Banner description={publishProblem} title="The draft stays unpublished" tone="error" />
  {:else if publishProblem}
    <Banner description={publishProblem} tone="error" />
  {/if}
  {#if actionProblem}
    <Banner description={actionProblem} tone="error" />
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The posting could not refresh. Reopen the posting to check its state."
      title="The refresh failed"
      tone="warning"
    />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The posting</CardTitle>
      <CardDescription>
        {formatManilaDate(posting.startsAt)} to {formatManilaDate(posting.endsAt)} · apply by
        {formatManilaDate(posting.applicationDeadline)}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm text-muted-foreground">
      <p class="leading-6">{posting.description}</p>
      {#if posting.conditions}
        <p class="leading-6">Conditions: {posting.conditions}</p>
      {/if}
      <p>
        {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} · {posting.filledSlots} filled ·
        {posting.applicationCount} application{#if posting.applicationCount === 1}{:else}s{/if}
      </p>
      {#if posting.publishedAt}
        <p>Published {formatManilaDateTime(posting.publishedAt)}</p>
      {/if}
      {#if posting.closeReason}
        <Banner description={posting.closeReason} title="Close reason" tone="info" />
      {/if}
    </CardContent>
  </Card>

  <section aria-label="Next action" class="rounded-xl border border-border bg-card">
    <div class="space-y-4 p-4 sm:p-6">
      <div class="space-y-1">
        <p class="text-[13px] font-medium text-muted-foreground">Next action</p>
        <p class="text-base font-semibold text-foreground">
          {#if primary === "publish" && !blocked}
            Publish the posting to your program
          {:else if primary === "publish"}
            Publishing is blocked
          {:else if primary === "close"}
            The posting takes applications
          {:else}
            The posting is closed
          {/if}
        </p>
      </div>

      {#if primary === "publish"}
        {#if blocked}
          <Banner
            description={confirmed.publishBlock
              ? confirmed.publishBlock.message
              : (confirmed.recruitmentBlock ?? "")}
            title="The exact block"
            tone="warning"
          />
          <div class="space-y-1 text-sm text-foreground">
            <p class="font-medium">What clears the block</p>
            <p class="text-muted-foreground">
              {confirmed.publishBlock
                ? confirmed.publishBlock.fix
                : "Send the evidence that the Company Auditor asks for on the company screen."}
            </p>
          </div>
          <p class="text-[13px] text-muted-foreground">
            The draft stays in your list. Students see nothing until the posting is published.
          </p>
          <Button disabled type="button">Publish the posting</Button>
        {:else}
          <p class="text-sm text-foreground">
            A student in your program sees this posting after the publish. The deadline and the
            free slot both pass the school rule.
          </p>
          <form
            action="?/publish"
            method="POST"
            onsubmit={(event) => {
              event.preventDefault();
              void publishForm.handleSubmit();
            }}
          >
            <input name="assignment" type="hidden" value={scope.assignmentId} />
            <input name="company" type="hidden" value={scope.companyId} />
            <input name="postingId" type="hidden" value={posting.id} />
            <Button disabled={publishForm.state.isSubmitting} size="lg" type="submit">
              Publish the posting
            </Button>
          </form>
        {/if}
      {:else if primary === "close"}
        <p class="text-sm text-foreground">
          An edit after the first application is blocked. Close the posting with a reason when you
          take no more applications.
        </p>
        <form
          action="?/close"
          class="flex flex-wrap items-end gap-3"
          method="POST"
          novalidate
          onsubmit={(event) => {
            event.preventDefault();
            void closeForm.handleSubmit();
          }}
        >
          <input name="assignment" type="hidden" value={scope.assignmentId} />
          <input name="company" type="hidden" value={scope.companyId} />
          <closeForm.Field name="reason">
            {#snippet children(field)}
              <div class="grid gap-1.5">
                <Field.Label for="close-reason">Close reason</Field.Label>
                <Input
                  id="close-reason"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                />
              </div>
            {/snippet}
          </closeForm.Field>
          <input name="postingId" type="hidden" value={posting.id} />
          <Button disabled={closeForm.state.isSubmitting} type="submit" variant="outline">
            Close the posting
          </Button>
        </form>
      {:else}
        <p class="text-sm text-foreground">
          A closed posting reopens before its deadline while the term is active.
        </p>
        <form
          action="?/reopen"
          method="POST"
          onsubmit={(event) => {
            event.preventDefault();
            void reopenForm.handleSubmit();
          }}
        >
          <input name="assignment" type="hidden" value={scope.assignmentId} />
          <input name="company" type="hidden" value={scope.companyId} />
          <input name="postingId" type="hidden" value={posting.id} />
          <Button disabled={reopenForm.state.isSubmitting} type="submit">Reopen the posting</Button>
        </form>
      {/if}
    </div>
  </section>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">
        {confirmed.lock.locked ? "What you can still do" : "Edit the posting"}
      </CardTitle>
      <CardDescription>
        {#if confirmed.canEdit}
          The program stays fixed. The dates use Philippine time.
        {:else}
          {confirmed.lock.reason}
        {/if}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-4">
      {#if confirmed.lock.locked}
        <ul class="grid gap-1.5 text-sm text-foreground">
          {#each confirmed.lock.stillAllowed as step (step)}
            <li class="flex gap-2">
              <span aria-hidden="true" class="text-muted-foreground">•</span>
              <span>{step}</span>
            </li>
          {/each}
        </ul>
      {/if}
      <form
        action="?/update"
        class="grid gap-4"
        method="POST"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          if (updateForm.state.isSubmitting) {
            return;
          }
          void updateForm.handleSubmit();
        }}
      >
        <input name="assignment" type="hidden" value={scope.assignmentId} />
        <input name="company" type="hidden" value={scope.companyId} />
        <input name="programId" type="hidden" value={posting.programId} />

        <div class="grid gap-3 sm:grid-cols-2">
          <updateForm.Field name="title">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="edit-title">Title</Field.Label>
                <Input
                  disabled={!confirmed.canEdit}
                  id="edit-title"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                />
              </Field.Field>
            {/snippet}
          </updateForm.Field>
          <updateForm.Field name="location">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="edit-location">Place</Field.Label>
                <Input
                  disabled={!confirmed.canEdit}
                  id="edit-location"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                />
              </Field.Field>
            {/snippet}
          </updateForm.Field>
        </div>

        <updateForm.Field name="description">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-description">Description</Field.Label>
              <Textarea
                disabled={!confirmed.canEdit}
                id="edit-description"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                rows={3}
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>

        <updateForm.Field name="conditions">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-conditions">Conditions</Field.Label>
              <Input
                disabled={!confirmed.canEdit}
                id="edit-conditions"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <updateForm.Field name="workMode">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="edit-mode">Work mode</Field.Label>
                <NativeSelect
                  class="w-full"
                  disabled={!confirmed.canEdit}
                  id="edit-mode"
                  name={field.name}
                  onchange={(event) => field.handleChange(event.currentTarget.value as "onsite" | "remote" | "hybrid")}
                  value={field.state.value}
                >
                  <NativeSelectOption value="onsite">Onsite</NativeSelectOption>
                  <NativeSelectOption value="remote">Remote</NativeSelectOption>
                  <NativeSelectOption value="hybrid">Hybrid</NativeSelectOption>
                </NativeSelect>
              </Field.Field>
            {/snippet}
          </updateForm.Field>
          <updateForm.Field name="slots">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="edit-slots">Slots</Field.Label>
                <Input
                  disabled={!confirmed.canEdit}
                  id="edit-slots"
                  min={1}
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="number"
                  value={field.state.value}
                />
              </Field.Field>
            {/snippet}
          </updateForm.Field>
          <updateForm.Field name="startsAt">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="edit-start">Starts</Field.Label>
                <Input
                  disabled={!confirmed.canEdit}
                  id="edit-start"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="date"
                  value={field.state.value}
                />
              </Field.Field>
            {/snippet}
          </updateForm.Field>
          <updateForm.Field name="endsAt">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="edit-end">Ends</Field.Label>
                <Input
                  disabled={!confirmed.canEdit}
                  id="edit-end"
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="date"
                  value={field.state.value}
                />
              </Field.Field>
            {/snippet}
          </updateForm.Field>
        </div>

        <updateForm.Field name="applicationDeadline">
          {#snippet children(field)}
            <Field.Field>
              <Field.Label for="edit-deadline">Application deadline</Field.Label>
              <Input
                class="sm:max-w-56"
                disabled={!confirmed.canEdit}
                id="edit-deadline"
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                type="date"
                value={field.state.value}
              />
            </Field.Field>
          {/snippet}
        </updateForm.Field>

        <FormActions>
          <Button disabled={!confirmed.canEdit || updateForm.state.isSubmitting} type="submit" variant="outline">
            Save the change
          </Button>
        </FormActions>
        {#if updateMessage}
          <p class="text-[13px] font-medium text-success" role="status">{updateMessage}</p>
        {/if}
        {#if updateProblem}
          <p class="text-[13px] font-medium text-destructive" role="alert">{updateProblem}</p>
        {/if}
      </form>
    </CardContent>
  </Card>

  {#if confirmed.programLabel}
    <p class="text-[13px] text-muted-foreground">
      Program: {posting.programCode.toUpperCase()} · {confirmed.programLabel}
    </p>
  {/if}
</div>
