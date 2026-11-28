<script lang="ts">
  import { enhance } from "$app/forms";
  import CalendarClockIcon from "@lucide/svelte/icons/calendar-clock";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";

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
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { applicationGuidance } from "#lib/ojt/application-guidance.js";
  import { postingTone, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDate } from "#lib/ojt/manila.js";
  import { postingEligibilityNote } from "#lib/ojt/posting-eligibility.js";
  import type { PostingEligibilityState } from "#lib/ojt/posting-eligibility.js";

  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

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

        <form
          action="?/apply"
          class="grid gap-4"
          enctype="multipart/form-data"
          method="POST"
          use:enhance
        >
          <input name="search" type="hidden" value={data.search} />
          <FileUpload
            description="One PDF, up to 10 MB."
            error={form?.field === "resume" && form?.message ? form.message : ""}
            id="apply-resume"
            label="Resume"
            name="resume"
          />
          <FileUpload
            description="Signed by your adviser. One PDF, up to 10 MB."
            error={form?.field === "endorsement" && form?.message ? form.message : ""}
            id="apply-endorsement"
            label="Endorsement letter"
            name="endorsement"
          />
          <div class="flex items-start gap-2">
            <Checkbox id="apply-consent" name="consent" />
            <Label class="text-[13px] font-normal" for="apply-consent">
              I agree that this company may read my resume and endorsement letter.
            </Label>
          </div>
          <div class="flex justify-end">
            <Button size="lg" type="submit">Send the application</Button>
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
