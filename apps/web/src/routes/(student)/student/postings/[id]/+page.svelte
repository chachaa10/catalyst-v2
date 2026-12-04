<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import CalendarClockIcon from "@lucide/svelte/icons/calendar-clock";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";
  import { tick } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    FileUpload,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/types.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { applicationGuidance } from "#lib/ojt/application-guidance.js";
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";
  import { postingEligibilityNote } from "#lib/ojt/posting-eligibility.js";
  import type { PostingEligibilityState } from "#lib/ojt/posting-eligibility.js";

  import { postFormAction } from "@/routes/(student)/student/action-client.js";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const failureSchema = z.object({ message: z.string().optional() });

  const posting = $derived(data.posting);
  const student = $derived(data.student.ok ? data.student.value : null);
  const myApplication = $derived(data.myApplication);

  const eligibility = $derived(
    postingEligibilityNote({
      alreadyApplied: myApplication !== null,
      hasActivePlacement: student?.placementState === "active",
      ojtStartYear: posting.ojtStartYear,
      yearLevel: student?.yearLevel ?? null,
    })
  );

  const eligibilityTone: Record<PostingEligibilityState, StatusTone> = {
    applied: "active",
    blocked: "warning",
    open: "success",
    unknown: "neutral",
  };

  const guidance = $derived(
    myApplication
      ? applicationGuidance({
          offerStatus: myApplication.offerStatus,
          status: myApplication.status,
        })
      : null
  );

  const backHref = $derived(
    data.search.length > 0
      ? `/student/postings?search=${encodeURIComponent(data.search)}`
      : "/student/postings"
  );

  const applicationHref = $derived.by(() => {
    if (!myApplication) {
      return "/student/applications";
    }

    const base = `/student/applications/${myApplication.applicationId}`;

    return data.search.length > 0
      ? `${base}?search=${encodeURIComponent(data.search)}`
      : base;
  });

  const pdfFile = z.custom<File | null>(
    (value) =>
      typeof File !== "undefined" &&
      value instanceof File &&
      value.size > 0 &&
      value.size <= 10 * 1024 * 1024 &&
      (value.type === "application/pdf" ||
        value.name.toLowerCase().endsWith(".pdf")),
    { message: "Choose one PDF file, up to 10 MB." }
  );

  const applySchema = z.object({
    search: z.string(),
    consent: z.boolean().refine((value) => value, {
      message: "Record the consent to share your resume and endorsement letter with this company.",
    }),
    endorsement: pdfFile,
    resume: pdfFile,
  });

  type ApplyValues = z.infer<typeof applySchema>;

  let pending = $state(false);
  let status = $state("");
  let message = $state("");
  let formElement = $state<HTMLFormElement>();

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const applyDefaults = (search: string) => {
    const values: ApplyValues = {
      consent: false,
      endorsement: null,
      resume: null,
      search,
    };

    return values;
  };

  const applyForm = createForm(() => ({
    defaultValues: applyDefaults(data.search),
    validators: { onBlur: applySchema, onSubmit: applySchema },
    onSubmit: async () => {
      if (pending || !formElement) {
        return;
      }

      pending = true;
      message = "";
      status = "Sending the application…";
      const result = await postFormAction(formElement, "?/apply");
      pending = false;

      if (!result.ok) {
        status = "";
        message = "The application did not reach the server. Try again.";

        return;
      }

      if (result.value.type === "failure") {
        status = "";
        const messageText = failureSchema.safeParse(result.value.data).data?.message;

        message =
          messageText ?? "The application was not sent. Check the files.";

        return;
      }

      if (result.value.type === "error") {
        status = "";
        message = "The application did not reach the server. Try again.";

        return;
      }

      status = "Application sent.";
    },
    onSubmitInvalid: async () => {
      await tick();
      formElement?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    },
  }));

  const isSubmitting = applyForm.useSelector((state) => state.isSubmitting);
  const applyValues = applyForm.useSelector((state) => state.values);

  const errorOf = (errors: unknown[]) =>
    errors
      .values()
      .map(String)
      .filter((text) => text.length > 0)
      .toArray();
</script>

<svelte:head>
  <title>{posting.title} · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description={`${posting.companyName} · ${posting.location} · ${posting.programCode.toUpperCase()}`}
    title={posting.title}
  >
    {#snippet actions()}
      <StatusBadge label={statusLabel(posting.status)} tone={postingTone[posting.status]} />
      <Button href={backHref} size="lg" variant="outline">Back to the postings</Button>
    {/snippet}
  </PageHeader>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">The work</CardTitle>
      <CardDescription>
        {posting.workMode} · {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} ·
        {posting.filledSlots} filled · {posting.termCode}
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3 text-sm text-muted-foreground">
      <p class="leading-6">{posting.description}</p>
      {#if posting.conditions}
        <p class="leading-6">Conditions: {posting.conditions}</p>
      {/if}
      <div class="grid gap-2 sm:grid-cols-2">
        <p class="flex items-center gap-2">
          <MapPinIcon class="size-4 shrink-0" aria-hidden="true" />
          {posting.location}
        </p>
        <p class="flex items-center gap-2">
          <CalendarClockIcon class="size-4 shrink-0" aria-hidden="true" />
          Apply by {formatManilaDate(posting.applicationDeadline)}
        </p>
      </div>
      <p>
        {formatManilaDate(posting.startsAt)} to {formatManilaDate(posting.endsAt)}
      </p>
      {#if posting.publishedAt}
        <p>Published {formatManilaDate(posting.publishedAt)}</p>
      {/if}
      {#if posting.closeReason}
        <p>Close reason: {posting.closeReason}</p>
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Eligibility</CardTitle>
      <CardDescription>
        The school checks the rule when you apply. The posting does not clear you to start OJT.
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-3">
      <StatusBadge label={eligibility.label} tone={eligibilityTone[eligibility.state]} />
      <p class="text-sm leading-6 text-foreground">{eligibility.detail}</p>
      {#if !data.student.ok}
        <Banner
          description="The school cannot read your year level and placement state now. The list shows the posting rule only."
          title="Your eligibility is not available"
          tone="warning"
        />
      {/if}
    </CardContent>
  </Card>

  {#if !data.applicationsOk}
    <Banner
      description="The school cannot read your applications, so this page does not offer an apply action. Reload the page before you apply."
      title="Your application state is not available"
      tone="warning"
    />
  {:else if myApplication}
    <Banner
      description="You already hold an application for this posting. One posting and one student hold one active application."
      title="Application sent"
      tone="info"
    />
    {#if guidance}
      <p class="text-sm leading-6 text-foreground">
        Next: {guidance.nextActorLabel}. {guidance.nextAction}
      </p>
    {/if}
    <Button href={applicationHref} size="lg">Open the application</Button>
  {:else}
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Apply</CardTitle>
        <CardDescription>
          A Catalyst application sends your resume and your adviser-signed endorsement letter.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if form?.message}
          <Banner description={form.message} tone="error" />
        {/if}
        {#if message}
          <Banner description={message} tone="error" />
        {/if}
        <div aria-atomic="true" class={status ? "text-sm text-muted-foreground" : "sr-only"} role="status">
          {status}
        </div>

        <form
          action="?/apply"
          {@attach rememberForm}
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          novalidate
          onsubmit={(event) => {
            event.preventDefault();
            if (!pending && !applyForm.state.isSubmitting) {
              message = "";
              void applyForm.handleSubmit();
            }
          }}
        >
          <input name="search" type="hidden" value={applyValues.current.search} />

          <applyForm.Field name="resume">
            {#snippet children(field)}
              {@const errors = errorOf(field.state.meta.errors)}
              <FileUpload
                description="One PDF, up to 10 MB."
                error={errors[0] ??
                  (form?.field === "resume" && form?.message ? form.message : "")}
                id="apply-resume"
                label="Resume"
                name={field.name}
                value={field.state.value}
                onSelect={(file) => field.handleChange(file)}
              />
            {/snippet}
          </applyForm.Field>

          <applyForm.Field name="endorsement">
            {#snippet children(field)}
              {@const errors = errorOf(field.state.meta.errors)}
              <FileUpload
                description="Signed by your adviser. One PDF, up to 10 MB."
                error={errors[0] ??
                  (form?.field === "endorsement" && form?.message ? form.message : "")}
                id="apply-endorsement"
                label="Endorsement letter"
                name={field.name}
                value={field.state.value}
                onSelect={(file) => field.handleChange(file)}
              />
            {/snippet}
          </applyForm.Field>

          <applyForm.Field name="consent">
            {#snippet children(field)}
              {@const errors = errorOf(field.state.meta.errors)}
              <div class="flex items-start gap-2">
                <Checkbox
                  aria-invalid={errors.length ? "true" : undefined}
                  checked={field.state.value}
                  id="apply-consent"
                  name={field.name}
                  onCheckedChange={(checked) => field.handleChange(checked === true)}
                />
                <Label class="text-[13px] font-normal" for="apply-consent">
                  I agree that this company may read my resume and endorsement letter.
                </Label>
                {#if errors.length}
                  <p class="text-[13px] font-medium text-destructive" role="alert">{errors[0]}</p>
                {/if}
              </div>
            {/snippet}
          </applyForm.Field>

          <div class="flex justify-end">
            <Button
              disabled={pending || isSubmitting.current}
              size="lg"
              type="submit"
            >
              {pending ? "Sending…" : "Send the application"}
            </Button>
          </div>
        </form>

        <p class="text-[13px] leading-5 text-muted-foreground">
          A Catalyst offer is not clearance to start. The adviser checks the initial folder.
        </p>
      </CardContent>
    </Card>
  {/if}

  <Banner
    description="A company acceptance form and the adviser folder check come next. An accepted offer does not clear you to start."
    tone="info"
  />
</div>
