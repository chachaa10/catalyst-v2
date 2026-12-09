<script lang="ts">
  import { goto } from "$app/navigation";
  import { createForm } from "@tanstack/svelte-form";
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import ClockIcon from "@lucide/svelte/icons/clock";
  import InfoIcon from "@lucide/svelte/icons/info";
  import LinkIcon from "@lucide/svelte/icons/link";
  import LockIcon from "@lucide/svelte/icons/lock";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import { tick } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    FileUpload,
    StatusBadge,
  } from "#lib/components/app/index.js";
  import type { IconComponent, StatusTone } from "#lib/components/app/types.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    NativeSelect,
    NativeSelectOption,
  } from "#lib/components/ui/native-select/index.js";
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

  const otherProgram = $derived(
    student !== null &&
      posting.programCode.toLowerCase() !== student.programCode.toLowerCase()
  );

  const eligibility = $derived(
    postingEligibilityNote({
      alreadyApplied: myApplication !== null,
      hasActivePlacement: student?.placementState === "active",
      ojtStartYear: posting.ojtStartYear,
      yearLevel: student?.yearLevel ?? null,
    })
  );

  const displayNote: ReturnType<typeof postingEligibilityNote> = $derived(
    otherProgram && myApplication === null && student !== null
      ? {
          detail: `This posting is for ${posting.programName} students. Your program is ${student.programCode.toUpperCase()}. Open My program on Find a company to see postings for your program.`,
          label: "Other program",
          state: "unknown",
        }
      : eligibility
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
    data.applicationsOk &&
      myApplication === null &&
      !otherProgram &&
      eligibility.state !== "blocked"
  );

  const hasActivePlacement = $derived(student?.placementState === "active");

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

  const hoursLabel = $derived.by(() => {
    if (posting.ojtTargetMinutes === null) {
      return null;
    }

    const hours = posting.ojtTargetMinutes / 60;

    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
  });

  const descriptionParagraphs = $derived(
    posting.description
      .split(/\n{2,}/u)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph.length > 0)
  );

  const ordinal = (value: number) => {
    const lastTwo = value % 100;

    if (lastTwo >= 11 && lastTwo <= 13) {
      return `${value}th`;
    }

    return `${value}${["th", "st", "nd", "rd"][(value % 10) > 3 ? 0 : (value % 10)] ?? "th"}`;
  };

  const monogramFor = (companyName: string) =>
    companyName
      .split(/\s+/u)
      .filter((word) => word.length > 0)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase();

  let copyMessage = $state("");

  const copyLink = () => {
    const write = navigator.clipboard?.writeText(window.location.href);

    if (!write) {
      copyMessage = "Copy did not work. Copy the address from the browser bar.";

      return;
    }

    void write
      .then(() => {
        copyMessage = "Link copied.";

        return copyMessage;
      })
      .catch(() => {
        copyMessage = "Copy did not work. Copy the address from the browser bar.";
      });
  };

  const openPosting = (id: string) => {
    const query =
      data.search.length > 0
        ? `?search=${encodeURIComponent(data.search)}`
        : "";

    void goto(`/student/postings/${id}${query}`);
  };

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
  <div class="flex flex-wrap items-center justify-between gap-3">
    <a
      class="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      href={backHref}
    >
      <ArrowLeftIcon class="size-4 shrink-0" aria-hidden="true" />
      Back to Find a company
    </a>
    <div class="flex flex-wrap items-center gap-2">
      <Label class="text-sm font-normal text-muted-foreground" for="viewing-posting">
        Viewing posting:
      </Label>
      <NativeSelect
        class="h-11 max-w-full"
        id="viewing-posting"
        onchange={(event) => openPosting(event.currentTarget.value)}
        value={posting.id}
      >
        {#each data.openPostings as option (option.id)}
          <NativeSelectOption value={option.id}>
            {option.title} · {option.companyName}{#if student && option.programCode.toLowerCase() !== student.programCode.toLowerCase()}
              ({option.programCode.toUpperCase()}){/if}
          </NativeSelectOption>
        {/each}
      </NativeSelect>
      <Button size="sm" variant="outline" onclick={copyLink}>
        <LinkIcon class="size-4" aria-hidden="true" />
        Copy link
      </Button>
      {#if copyMessage}
        <span class="text-sm font-normal text-muted-foreground" role="status">{copyMessage}</span>
      {/if}
    </div>
  </div>

  <section aria-labelledby="posting-heading" class="rounded-2xl bg-card p-5 sm:p-6">
    <div class="flex items-start justify-between gap-4">
      <div class="flex items-start gap-4">
        <span
          class="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-lg font-semibold text-wallet-deep"
          aria-hidden="true"
        >{monogramFor(posting.companyName)}</span>
        <div class="min-w-0">
          <h1
            class="text-2xl font-semibold text-balance text-wallet-deep sm:text-3xl"
            id="posting-heading"
          >
            {posting.title}
          </h1>
          <p class="mt-1 text-sm font-normal text-muted-foreground">{posting.companyName}</p>
        </div>
      </div>
      <StatusBadge
        class="shrink-0"
        icon={eligibilityIcon[displayNote.state]}
        label={displayNote.label}
        tone={eligibilityTone[displayNote.state]}
      />
    </div>
    <div class="mt-5 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
      <span
        class="rounded-md bg-primary-soft px-2 py-1 text-meta font-semibold text-primary-ink"
      >{posting.programCode.toUpperCase()}</span>
      <span
        class="rounded-md bg-muted px-2 py-1 text-meta font-semibold text-muted-foreground"
      >Onsite</span>
      <span
        class="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-meta font-semibold text-muted-foreground"
      >
        <MapPinIcon class="size-3.5 shrink-0" aria-hidden="true" />
        {posting.location}
      </span>
      {#if hoursLabel}
        <span
          class="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-meta font-semibold text-muted-foreground"
        >
          <ClockIcon class="size-3.5 shrink-0" aria-hidden="true" />
          {hoursLabel} OJT
        </span>
      {/if}
      <span
        class="rounded-md bg-muted px-2 py-1 text-meta font-semibold text-muted-foreground"
      >{posting.termCode}</span>
    </div>
  </section>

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
            icon={eligibilityIcon[displayNote.state]}
            label={displayNote.label}
            tone={eligibilityTone[displayNote.state]}
          />
        </div>

        {#if !data.applicationsOk}
          <p class="mt-3 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            {displayNote.detail}
          </p>
          <Banner
            class="mt-4"
            description="The school cannot read your applications, so this page does not offer an apply action. Reload the page before you apply."
            title="Your application state is not available"
            tone="warning"
          />
        {:else if myApplication}
          <p class="mt-3 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            {eligibility.detail}
          </p>
          {#if guidance}
            <p class="mt-4 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
              Next: {guidance.nextActorLabel}. {guidance.nextAction}
            </p>
          {/if}
          <div class="mt-5">
            <Button class="font-semibold" href={applicationHref} size="lg">Open the application</Button>
          </div>
        {:else if otherProgram}
          <p class="mt-3 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            {displayNote.detail}
          </p>
          <div class="mt-5">
            <Button class="font-semibold" href="/student/postings" size="lg" variant="outline">
              See postings for your program
            </Button>
          </div>
        {:else if eligibility.state === "blocked" && hasActivePlacement}
          <div class="mt-4 rounded-xl bg-warning-soft p-4">
            <p class="text-sm font-semibold text-warning-ink">Applications paused</p>
            <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-warning-ink">
              {eligibility.detail}
            </p>
          </div>
          <div class="mt-4 space-y-3">
            <Button class="w-full" disabled size="lg" variant="outline">
              <LockIcon class="size-4" aria-hidden="true" />
              Application paused
            </Button>
            <Button class="w-full font-semibold" href="/student/placement" size="lg" variant="outline">
              View active OJT
              <ArrowRightIcon class="size-4" aria-hidden="true" />
            </Button>
          </div>
        {:else if eligibility.state === "blocked"}
          <p class="mt-3 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            {eligibility.detail}
          </p>
          <p class="mt-4 max-w-[65ch] text-sm leading-6 font-normal text-foreground">
            You cannot send an application while this block applies.
          </p>
        {:else}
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

      <section aria-labelledby="requirements-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="requirements-heading" class="text-lg font-semibold text-foreground">
          Application requirements
        </h2>
        <dl class="mt-4 grid gap-3 text-sm">
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Resume</dt>
            <dd class="text-right font-semibold text-foreground">PDF, up to 10 MB</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Endorsement letter</dt>
            <dd class="text-right font-semibold text-foreground">Adviser-signed PDF</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Consent</dt>
            <dd class="text-right font-semibold text-foreground">Shares both files with the company</dd>
          </div>
        </dl>
      </section>
    </div>

    <div class="order-2 space-y-6 lg:order-1">
      <section aria-labelledby="work-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="work-heading" class="text-lg font-semibold text-foreground">About the internship</h2>
        <div class="mt-3 max-w-[65ch] space-y-3">
          {#each descriptionParagraphs as paragraph (paragraph)}
            <p class="text-sm leading-6 font-normal text-foreground">{paragraph}</p>
          {/each}
        </div>
        {#if posting.conditions}
          <h3 class="mt-5 border-t border-border/70 pt-4 text-base font-semibold text-foreground">
            Conditions
          </h3>
          <p class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
            {posting.conditions}
          </p>
        {/if}
        <h3 class="mt-5 border-t border-border/70 pt-4 text-base font-semibold text-foreground">
          Preferred skills &amp; standing
        </h3>
        <div class="mt-3 flex flex-wrap gap-2">
          {#each posting.skills as skill (skill)}
            <span class="rounded-full bg-muted px-3 py-1 text-sm font-medium text-foreground">
              {skill}
            </span>
          {/each}
          <span class="rounded-full bg-muted px-3 py-1 text-sm font-medium text-foreground">
            {ordinal(posting.ojtStartYear)} Year Standing
          </span>
        </div>
        {#if posting.skills.length === 0}
          <p class="mt-2 text-sm font-normal text-muted-foreground">
            No preferred skills are listed for this posting.
          </p>
        {/if}
      </section>

      <section aria-labelledby="host-heading" class="rounded-2xl bg-card p-5 sm:p-6">
        <h2 id="host-heading" class="text-lg font-semibold text-foreground">Host organization</h2>
        <p class="mt-3 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
          {posting.companyDescription ??
            `${posting.companyName} (${posting.companyIndustry}) hosts this internship at ${posting.location}.`}
        </p>
        <div class="mt-4 grid gap-3 sm:grid-cols-3">
          <div class="rounded-xl bg-muted p-3">
            <p class="text-meta font-normal text-muted-foreground">MOA status</p>
            <p class="mt-1 text-sm font-semibold text-foreground">
              {#if posting.moaStatus === null}
                Not recorded
              {:else}
                {posting.moaStatus.charAt(0).toUpperCase()}{posting.moaStatus.slice(1)}{#if posting.moaEndsAt}
                  · ends {formatManilaDate(posting.moaEndsAt)}
                {/if}
              {/if}
            </p>
          </div>
          <div class="rounded-xl bg-muted p-3">
            <p class="text-meta font-normal text-muted-foreground">Supervisor</p>
            <p class="mt-1 text-sm font-semibold text-foreground">{posting.companyContactName}</p>
          </div>
          <div class="rounded-xl bg-muted p-3">
            <p class="text-meta font-normal text-muted-foreground">Work period</p>
            <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
              {formatManilaDate(posting.startsAt)} to {formatManilaDate(posting.endsAt)}
            </p>
          </div>
        </div>
        <dl class="mt-5 grid gap-3 border-t border-border/70 pt-4 text-sm">
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Industry</dt>
            <dd class="text-right font-semibold text-foreground">{posting.companyIndustry}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Company address</dt>
            <dd class="text-right font-semibold text-foreground">{posting.companyAddress}</dd>
          </div>
          {#if posting.companyWebsite}
            <div class="flex items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Website</dt>
              <dd class="text-right font-semibold break-all text-foreground">
                {posting.companyWebsite}
              </dd>
            </div>
          {/if}
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Program</dt>
            <dd class="text-right font-semibold text-foreground">
              {posting.programName} ({posting.programCode.toUpperCase()})
            </dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="font-normal text-muted-foreground">Term</dt>
            <dd class="text-right font-semibold text-foreground tabular-nums">
              {posting.termCode} · {posting.termState}
            </dd>
          </div>
          {#if posting.publishedAt}
            <div class="flex items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Published</dt>
              <dd class="text-right font-semibold tabular-nums text-foreground">
                {formatManilaDate(posting.publishedAt)}
              </dd>
            </div>
          {/if}
          {#if posting.closeReason}
            <div class="flex items-baseline justify-between gap-4">
              <dt class="font-normal text-muted-foreground">Close reason</dt>
              <dd class="text-right font-semibold text-foreground">{posting.closeReason}</dd>
            </div>
          {/if}
        </dl>
      </section>
    </div>
  </div>
</div>
