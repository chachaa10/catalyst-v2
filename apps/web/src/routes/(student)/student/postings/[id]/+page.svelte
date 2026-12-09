<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import InfoIcon from "@lucide/svelte/icons/info";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { tick } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    FileUpload,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { IconComponent, StatusTone } from "#lib/components/app/types.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { cn } from "#lib/utils.js";
  import { applicationGuidance } from "#lib/ojt/application-guidance.js";
  import {
    formatManilaDate,
    todayManilaDate,
    toManilaDateInput,
  } from "#lib/ojt/manila.js";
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

  const eligibilityIcon: Record<PostingEligibilityState, IconComponent> = {
    applied: CircleCheckIcon,
    blocked: TriangleAlertIcon,
    open: CircleCheckIcon,
    unknown: InfoIcon,
  };

  const guidance = $derived(
    myApplication
      ? applicationGuidance({
          offerStatus: myApplication.offerStatus,
          status: myApplication.status,
        })
      : null
  );

  const showsApplyForm = $derived(
    data.applicationsOk && myApplication === null && eligibility.state !== "blocked"
  );

  const today = todayManilaDate();

  const daysUntilDeadline = (deadline: string) => {
    const deadlineDate = toManilaDateInput(deadline);

    if (deadlineDate.length === 0) {
      return null;
    }

    const deadlineMs = Date.parse(`${deadlineDate}T00:00:00Z`);
    const todayMs = Date.parse(`${today}T00:00:00Z`);

    if (Number.isNaN(deadlineMs) || Number.isNaN(todayMs)) {
      return null;
    }

    return Math.round((deadlineMs - todayMs) / 86_400_000);
  };

  const daysLeft = $derived(daysUntilDeadline(posting.applicationDeadline));

  const slotsFree = $derived(posting.slots - posting.filledSlots);

  const slotsPercent = $derived(
    posting.slots > 0 ? Math.round((posting.filledSlots / posting.slots) * 100) : 0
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
  <StudentPageHeader
    backHref={backHref}
    backLabel="Back to the postings"
    description={`${posting.companyName} · ${posting.programCode.toUpperCase()} · ${posting.workMode}`}
    title={posting.title}
    titleClass="text-2xl text-wallet-deep sm:text-3xl"
  />

  <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
    <div
      class={cn(
        "order-first space-y-4 lg:order-2",
        !showsApplyForm && "lg:sticky lg:top-24"
      )}
    >
      <section aria-labelledby="slots-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="slots-heading" class="sr-only">Slots and deadline</h2>
        <p class="flex items-baseline justify-between gap-4">
          <span class="text-sm font-normal text-muted-foreground">Slots remaining</span>
          <span class="text-sm font-semibold tabular-nums text-foreground">
            {slotsFree} of {posting.slots} free
          </span>
        </p>
        <div
          class="mt-3 h-3 rounded-full bg-primary-soft"
          role="progressbar"
          aria-label={`Slots filled: ${posting.filledSlots} of ${posting.slots}`}
          aria-valuemin={0}
          aria-valuemax={posting.slots}
          aria-valuenow={posting.filledSlots}
          aria-valuetext={`${posting.filledSlots} of ${posting.slots} filled`}
        >
          <div class="h-full rounded-full bg-wallet-accent" style:width={`${slotsPercent}%`}></div>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-4 border-t border-border/70 pt-4">
          <div>
            <p class="text-meta font-normal text-muted-foreground">Apply by</p>
            <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
              {formatManilaDate(posting.applicationDeadline)}
            </p>
          </div>
          <div>
            <p class="text-meta font-normal text-muted-foreground">Time left</p>
            <p class="mt-1 text-sm font-semibold tabular-nums text-wallet-deep">
              {#if daysLeft === null}
                Not set
              {:else if daysLeft < 0}
                Closed
              {:else if daysLeft === 0}
                Closes today
              {:else if daysLeft === 1}
                1 day
              {:else}
                {daysLeft} days
              {/if}
            </p>
          </div>
        </div>
      </section>
      <section aria-labelledby="apply-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="apply-heading" class="text-lg font-semibold text-foreground">Apply</h2>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <StatusBadge
            icon={eligibilityIcon[eligibility.state]}
            label={eligibility.label}
            tone={eligibilityTone[eligibility.state]}
          />
        </div>
        <p class="mt-3 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
          {eligibility.detail}
        </p>
        {#if !data.student.ok}
          <Banner
            class="mt-4"
            description="The school cannot read your year level and placement state now. The list shows the posting rule only."
            title="Your eligibility is not available"
            tone="warning"
          />
        {/if}

        {#if !data.applicationsOk}
          <Banner
            class="mt-4"
            description="The school cannot read your applications, so this page does not offer an apply action. Reload the page before you apply."
            title="Your application state is not available"
            tone="warning"
          />
        {:else if myApplication}
          {#if guidance}
            <p class="mt-4 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
              Next: {guidance.nextActorLabel}. {guidance.nextAction}
            </p>
          {/if}
          <div class="mt-5">
            <Button class="font-semibold" href={applicationHref} size="lg">Open the application</Button>
          </div>
        {:else if eligibility.state === "blocked"}
          <p class="mt-4 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            You cannot send an application while this block applies.
          </p>
        {:else}
          <p class="mt-4 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            A Catalyst application sends your resume and your adviser-signed endorsement letter.
          </p>
          <div class="mt-4 space-y-4">
            {#if form?.message}
              <Banner description={form.message} tone="error" />
            {/if}
            {#if message}
              <Banner description={message} tone="error" />
            {/if}
            <div aria-atomic="true" class={status ? "text-sm font-normal text-foreground" : "sr-only"} role="status">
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
                    <div class="grid gap-1">
                      <Label class="text-sm font-normal" for="apply-consent">
                        I agree that this company may read my resume and endorsement letter.
                      </Label>
                      {#if errors.length}
                        <p class="text-sm font-normal text-destructive" role="alert">{errors[0]}</p>
                      {/if}
                    </div>
                  </div>
                {/snippet}
              </applyForm.Field>

              <div class="flex justify-end">
                <Button
                  class="font-semibold"
                  disabled={pending || isSubmitting.current}
                  size="lg"
                  type="submit"
                >
                  {pending ? "Sending…" : "Send the application"}
                </Button>
              </div>
            </form>

            <p class="max-w-[65ch] text-sm leading-6 font-normal text-foreground">
              A Catalyst offer is not clearance to start. The adviser checks the initial folder.
            </p>
          </div>
        {/if}
      </section>
    </div>
    <div class="order-2 space-y-6 lg:order-1">
      <section aria-labelledby="work-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="work-heading" class="text-lg font-semibold text-foreground">About the internship</h2>
        <div class="mt-3 max-w-[65ch] space-y-3">
          <p class="text-sm leading-6 font-normal text-foreground">{posting.description}</p>
          {#if posting.conditions}
            <p class="text-sm leading-6 font-normal text-muted-foreground">
              Conditions: {posting.conditions}
            </p>
          {/if}
        </div>
      </section>
      <section aria-labelledby="facts-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="facts-heading" class="text-lg font-semibold text-foreground">Posting facts</h2>
        <dl class="mt-4 grid gap-3 text-sm">
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Location</dt>
            <dd class="font-semibold text-foreground tabular-nums">{posting.location}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Apply by</dt>
            <dd class="font-semibold text-foreground tabular-nums">
              {formatManilaDate(posting.applicationDeadline)}
            </dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Slots</dt>
            <dd class="font-semibold text-foreground tabular-nums">
              {posting.filledSlots} of {posting.slots} filled
            </dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Program</dt>
            <dd class="font-semibold text-foreground tabular-nums">
              {posting.programCode.toUpperCase()}
            </dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Term</dt>
            <dd class="font-semibold text-foreground tabular-nums">{posting.termCode}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Work period</dt>
            <dd class="font-semibold text-foreground tabular-nums">
              {formatManilaDate(posting.startsAt)} to {formatManilaDate(posting.endsAt)}
            </dd>
          </div>
          {#if posting.publishedAt}
            <div class="flex items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Published</dt>
              <dd class="font-semibold text-foreground tabular-nums">
                {formatManilaDate(posting.publishedAt)}
              </dd>
            </div>
          {/if}
          {#if posting.closeReason}
            <div class="flex items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Close reason</dt>
              <dd class="font-semibold text-foreground tabular-nums">{posting.closeReason}</dd>
            </div>
          {/if}
        </dl>
      </section>
    </div>
  </div>
</div>
