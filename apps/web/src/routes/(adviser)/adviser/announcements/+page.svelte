<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";

  import {
    Banner,
    EmptyState,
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
    formatManilaDate,
    formatManilaDateTime,
  } from "#lib/ojt/manila.js";

  import { postAdviserAction } from "@/routes/(adviser)/adviser/adviser-action.js";
  import { announcementPostSchema } from "@/routes/(adviser)/adviser/adviser-schemas.js";

  import NoticeForms from "./notice-forms.svelte";

  import { z } from "zod";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const actionFeedbackSchema = z.object({
    fieldErrors: z.record(z.string(), z.string()).optional(),
    message: z.string().optional(),
    notice: z.string().optional(),
  });

  const fieldErrorSchema = z.object({ message: z.string().optional() });
  const fieldErrorsSchema = z.array(fieldErrorSchema);
  const fieldMetaSchema = z.record(z.string(), z.unknown());
  const messageFailureSchema = z.object({ message: z.string() });

  const feedback = $derived(actionFeedbackSchema.safeParse(form).data ?? null);
  const notices = $derived(data.announcements.ok ? data.announcements.value : []);

  const failureMessage = (
    value: { ok: boolean; failure?: unknown },
    fallback: string
  ) => {
    if (value.ok) {
      return "";
    }

    const { failure } = value;
    const parsed = messageFailureSchema.safeParse(failure);

    return parsed.success ? parsed.data.message : fallback;
  };

  
  const stateOf = (notice: (typeof notices)[number]) => {
    if (notice.status === "removed") {
      return { label: "Removed", tone: "neutral" as const };
    }

    if (notice.status === "expired") {
      return { label: "Ended", tone: "neutral" as const };
    }

    const ended =
      notice.endsAt !== null && new Date(notice.endsAt).getTime() <= Date.now();

    return ended
      ? { label: "Ended", tone: "neutral" as const }
      : { label: "Posted", tone: "success" as const };
  };

  let failure = $state("");

  const postForm = createForm(() => ({
    defaultValues: {
      assignment: data.scope.assignmentId,
      body: "",
      endsAt: "",
      sectionCourseId: "",
      title: "",
    },
    onSubmit: async ({ value, formApi }) => {
      const parsed = announcementPostSchema.safeParse(value);

      if (!parsed.success) {
        return;
      }

      const answer = await postAdviserAction("post", value, data.scope.assignmentId);

      if (!answer.ok) {
        failure = answer.message ?? "";

        return;
      }

      failure = "";
      formApi.reset({
        assignment: data.scope.assignmentId,
        body: "",
        endsAt: "",
        sectionCourseId: "",
        title: "",
      });
    },
    validators: {
      onChange: announcementPostSchema,
      onSubmit: announcementPostSchema,
    },
  }));

  const postMeta = postForm.useSelector((state) => state.fieldMeta);
  const postBusy = postForm.useSelector((state) => state.isSubmitting);

  const errorOf = (field: string)=> {
    const parsedMeta = fieldMetaSchema.safeParse(postMeta.current);

    const entries = parsedMeta.success
      ? fieldErrorsSchema.safeParse(parsedMeta.data[field])
      : null;

    const local = (entries?.success ? entries.data : [])
      .map((entry) => entry.message ?? "")
      .find((message) => message.length > 0);

    return local ?? feedback?.fieldErrors?.[field] ?? "";
  };
</script>

<svelte:head>
  <title>Announcements · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Post the orientation and the hours-check notice to one section course. Students read it on their own screen."
    title="Announcements"
  />

  {#if feedback?.message || failure}
    <Banner description={failure || feedback?.message || ""} tone="error" />
  {/if}
  {#if feedback?.notice}
    <Banner description={feedback.notice} tone="success" />
  {/if}

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Post a notice</CardTitle>
      <CardDescription>
        Title {data.limits.titleMin} to {data.limits.titleMax} characters. Notice {data.limits.bodyMin} to {data.limits.bodyMax} characters.
        The end time
        must follow now. Keep personal documents out of the message.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {#if data.sections.length === 0}
        <Banner
          description="Your account holds no section course yet. The Admin assigns it first."
          tone="warning"
        />
      {/if}

      <form
        action="?/post"
        class="grid gap-4"
        method="POST"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          if (!postBusy.current) {
            void postForm.handleSubmit();
          }
        }}
      >
        <postForm.Field name="assignment">
          {#snippet children(field)}
            <input name={field.name} type="hidden" value={field.state.value} />
          {/snippet}
        </postForm.Field>
        <div class="grid gap-3 sm:grid-cols-2">
          <postForm.Field name="sectionCourseId">
            {#snippet children(field)}
              {@const error = errorOf("sectionCourseId")}
              <Field.Field data-invalid={error ? true : undefined}>
                <Field.Label for="notice-section">Section course</Field.Label>
                <input name={field.name} type="hidden" value={field.state.value} />
                <NativeSelect
                  class="w-full"
                  id="notice-section"
                  onchange={(event) => field.handleChange(event.currentTarget.value)}
                  value={field.state.value}
                >
                  <NativeSelectOption value="">Select the section course</NativeSelectOption>
                  {#each data.sections as section (section.id)}
                    <NativeSelectOption value={section.id}>
                      {section.code} · {section.programCode}
                    </NativeSelectOption>
                  {/each}
                </NativeSelect>
                {#if error}
                  <Field.Error errors={[{ message: error }]} />
                {/if}
              </Field.Field>
            {/snippet}
          </postForm.Field>
          <postForm.Field name="endsAt">
            {#snippet children(field)}
              <Field.Field>
                <Field.Label for="notice-ends">Ends on</Field.Label>
                <Input
                  id="notice-ends"
                  min={data.today}
                  name={field.name}
                  onblur={field.handleBlur}
                  oninput={(event) => field.handleChange(event.currentTarget.value)}
                  type="datetime-local"
                  value={field.state.value}
                />
                <p class="text-[13px] text-muted-foreground">
                  Philippine time. Leave it empty to keep the notice posted.
                </p>
              </Field.Field>
            {/snippet}
          </postForm.Field>
        </div>

        <postForm.Field name="title">
          {#snippet children(field)}
            {@const error = errorOf("title")}
            <Field.Field data-invalid={error ? true : undefined}>
              <Field.Label for="notice-title">Title</Field.Label>
              <Input
                aria-describedby={error ? "notice-title-error" : undefined}
                aria-invalid={error ? "true" : undefined}
                id="notice-title"
                maxlength={data.limits.titleMax}
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                value={field.state.value}
              />
              {#if error}
                <Field.Error id="notice-title-error" errors={[{ message: error }]} />
              {/if}
            </Field.Field>
          {/snippet}
        </postForm.Field>

        <postForm.Field name="body">
          {#snippet children(field)}
            {@const error = errorOf("body")}
            <Field.Field data-invalid={error ? true : undefined}>
              <Field.Label for="notice-body">Notice</Field.Label>
              <Textarea
                aria-describedby={error ? "notice-body-error" : undefined}
                aria-invalid={error ? "true" : undefined}
                id="notice-body"
                maxlength={data.limits.bodyMax}
                name={field.name}
                onblur={field.handleBlur}
                oninput={(event) => field.handleChange(event.currentTarget.value)}
                placeholder="Bring the signed weekly reports on Friday, 2 pm."
                value={field.state.value}
              />
              {#if error}
                <Field.Error id="notice-body-error" errors={[{ message: error }]} />
              {/if}
            </Field.Field>
          {/snippet}
        </postForm.Field>

        <div class="flex justify-end">
          <Button disabled={data.sections.length === 0 || postBusy.current} type="submit">
            Post the notice
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if !data.announcements.ok}
    <Banner
      description={failureMessage(
        data.announcements,
        "The notices are not available."
      )}
      title="The notices are not available"
      tone="warning"
    />
  {:else if notices.length === 0}
    <EmptyState description="A posted notice shows here." title="No notice yet" />
  {:else}
    <div class="grid gap-3">
      {#each notices as notice (notice.id)}
        {@const state = stateOf(notice)}
        <Card>
          <CardHeader class="gap-1">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <CardTitle class="text-base font-semibold">{notice.title}</CardTitle>
                <CardDescription>
                  {notice.sectionCourseCode} · posted {formatManilaDateTime(notice.postedAt)}
                  {#if notice.endsAt}
                    · ends {formatManilaDateTime(notice.endsAt)}
                  {/if}
                </CardDescription>
              </div>
              <StatusBadge label={state.label} tone={state.tone} />
            </div>
          </CardHeader>
          <CardContent class="space-y-4">
            <p class="text-sm leading-6 text-muted-foreground">{notice.body}</p>

            <NoticeForms {notice} scope={data.scope} />

            {#if notice.status === "removed"}
              <p class="text-[13px] text-muted-foreground">
                Removed {formatManilaDate(notice.removedAt)}. Students no longer see it.
              </p>
            {/if}
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</div>
