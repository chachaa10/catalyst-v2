<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import { z } from "zod";

  import {
    Banner,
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
    import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate, formatManilaDateTime } from "#lib/ojt/manila.js";

  import type { PageProps } from "./$types";
  import { closePostingDraftSchema } from "@/routes/(employer)/employer/postings/schemas.js";
  import { employerKey } from "@/routes/(employer)/employer/employer-scope.js";
  import { employerBody, employerOptions, employerWrite } from "@/routes/(employer)/employer/employer-query.js";
  import PostingEditForm from "./posting-edit-form.svelte";

  let { data, form }: PageProps = $props();

  const savedDetailSchema = z.looseObject({ id: z.string() });

  const isSavedDetail = (value: unknown): value is Detail =>
    savedDetailSchema.safeParse(value).success;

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

  const actionForm = $derived(
    z
      .looseObject({
        error: z.unknown().optional(),
        kept: z.boolean().optional(),
        values: z.unknown().optional(),
      })
      .catch({})
      .parse(form)
  );

  const keptValues = $derived(
    z.record(z.string(), z.string()).safeParse(actionForm.values)
  );

  const kept = $derived(keptValues.success ? keptValues.data : undefined);

  const failure = $derived(
    actionForm.error === undefined ? "" : String(actionForm.error)
  );

  const keptDraft = $derived(actionForm.kept === true);

  let publishProblem = $state("");
  let publishFailed = $state(false);
  let actionProblem = $state("");
  let updateProblem = $state("");
  let updateMessage = $state("");

  type Detail = PageProps["data"]["posting"];

  type CacheData = Omit<PageProps["data"], "actor" | "scope" | "user">;

  type WriteResult = Awaited<ReturnType<typeof employerWrite<CacheData>>>;

  const writeFailureSchema = z.object({
    failure: z.object({ error: z.string() }),
  });

  const writeProblem = (result: WriteResult) => {
    const parsed = writeFailureSchema.safeParse(result);

    return parsed.success
      ? parsed.data.failure.error
      : "The result is unknown. Reopen the posting before you act again.";
  };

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
        const saved = isSavedDetail(raw.data) ? raw.data : undefined;

        return saved ? { ...snapshot, posting: { ...snapshot.posting, ...saved } } : snapshot;
      },
    });

    if (result.ok) {
      actionProblem = "";

      return;
    }

    actionProblem = writeProblem(result);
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
          const saved = isSavedDetail(raw.data) ? raw.data : undefined;

          return saved ? { ...snapshot, posting: { ...snapshot.posting, ...saved } } : snapshot;
        },
      });

      if (result.ok) {
        return;
      }

      publishFailed = true;
      publishProblem = writeProblem(result);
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

  <PostingEditForm {data} {confirmed} {kept} />

  {#if confirmed.programLabel}
    <p class="text-[13px] text-muted-foreground">
      Program: {posting.programCode.toUpperCase()} · {confirmed.programLabel}
    </p>
  {/if}
</div>
