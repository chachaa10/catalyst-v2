<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { onMount, untrack } from "svelte";
  import InfoIcon from "@lucide/svelte/icons/info";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";
  import ArrowUpRightIcon from "@lucide/svelte/icons/arrow-up-right";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";

  import { Banner, EmptyState, StatusBadge } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/types.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import { cn } from "#lib/utils.js";
  import {
    formatManilaDate,
    todayManilaDate,
    toManilaDateInput,
  } from "#lib/ojt/manila.js";
  import { postingEligibilityNote } from "#lib/ojt/posting-eligibility.js";
  import type { PostingEligibilityState } from "#lib/ojt/posting-eligibility.js";
  import SearchForm from "@/routes/(student)/student/search-form.svelte";

  import { postingBoardOptions } from "./posting-query.js";
  import type { PostingProgramScope } from "./postings.server.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let search = $state(untrack(() => data.search));

  let programScope = $state<PostingProgramScope>(
    untrack(() => data.programScope)
  );

  const board = $derived({ ...data, programScope, search });

  const options = $derived(
    postingBoardOptions(
      data.scope,
      board,
      search === data.search && programScope === data.programScope
        ? data
        : undefined
    )
  );

  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? data);

  const postings = $derived(confirmed.postings.ok ? confirmed.postings.value : []);
  const student = $derived(confirmed.student.ok ? confirmed.student.value : null);
  const appliedIds = $derived(new Set(confirmed.appliedPostingIds));

  const hasActivePlacement = $derived(student?.placementState === "active");

  const setProgramScope = (scope: PostingProgramScope) => {
    programScope = scope;
    selectedId = null;

    const url = new URL(window.location.href);

    if (scope === "all") {
      url.searchParams.set("scope", "all");
    } else {
      url.searchParams.delete("scope");
    }

    window.history.replaceState(window.history.state, "", url.href);
  };

  let selectedId = $state<string | null>(null);

  const selectedPosting = $derived(
    postings.find((posting) => posting.id === selectedId) ??
      postings[0] ??
      null
  );

  const monogramFor = (companyName: string) =>
    companyName
      .split(/\s+/u)
      .filter((word) => word.length > 0)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join("")
      .toUpperCase();

  let previewAnnouncement = $state("");

  const onPostingActivate = (event: MouseEvent, postingId: string) => {
    if (
      event.detail === 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }

    if (window.matchMedia("(min-width: 1024px)").matches) {
      event.preventDefault();
      selectedId = postingId;

      const posting = postings.find((row) => row.id === postingId);

      previewAnnouncement = posting
        ? `Previewing ${posting.title}, ${posting.companyName}`
        : "";
    }
  };

  const isOtherProgram = (posting: (typeof postings)[number]) =>
    student !== null &&
    posting.programCode.toLowerCase() !== student.programCode.toLowerCase();

  const noteFor = (posting: (typeof postings)[number]) => {
    const note = postingEligibilityNote({
      alreadyApplied: appliedIds.has(posting.id),
      hasActivePlacement: student?.placementState === "active",
      ojtStartYear: posting.ojtStartYear,
      yearLevel: student?.yearLevel ?? null,
    });

    if (note.state !== "applied" && isOtherProgram(posting)) {
      const otherNote: ReturnType<typeof postingEligibilityNote> = {
        detail: `This posting is for ${posting.programName} students. Switch to My program to see postings for your program.`,
        label: "Other program",
        state: "unknown",
      };

      return otherNote;
    }

    return note;
  };

  const eligibilityTone: Record<PostingEligibilityState, StatusTone> = {
    applied: "active",
    blocked: "warning",
    open: "success",
    unknown: "neutral",
  };

  const postingHref = (postingId: string) =>
    search.length > 0
      ? `/student/postings/${postingId}?search=${encodeURIComponent(search)}`
      : `/student/postings/${postingId}`;

  const hoursLabel = (minutes: number | null) => {
    if (minutes === null) {
      return null;
    }

    const hours = minutes / 60;

    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hours`;
  };

  let today = $state(todayManilaDate());

  const refreshToday = () => {
    today = todayManilaDate();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      refreshToday();
    }
  };

  onMount(() => {
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", refreshToday);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", refreshToday);
    };
  });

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
</script>

<svelte:head>
  <title>Postings · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="Browse published OJT postings by program, compare slots, and inspect requirements."
    title="Find a company"
    titleClass="text-wallet-deep"
  >
    {#snippet actions()}
      {#if hasActivePlacement}
        <span
          class="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-warning-soft px-3 text-sm font-semibold text-warning-ink"
        >
          <InfoIcon class="size-4 shrink-0" aria-hidden="true" />
          Active placement on file
        </span>
      {/if}
      <div
        class="inline-flex flex-wrap items-center gap-1 rounded-full bg-muted p-1"
        role="group"
        aria-label="Filter postings by program"
      >
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={programScope === "mine"}
          class={cn(
            "h-10 min-h-10 rounded-full px-3.5 text-sm",
            programScope === "mine"
              ? "bg-primary-soft font-semibold text-primary-ink hover:bg-primary-soft"
              : "font-normal text-muted-foreground hover:text-foreground"
          )}
          onclick={() => setProgramScope("mine")}
        >
          {`My program (${student?.programCode.toUpperCase() ?? "…"})${confirmed.mineCount !== null ? ` ${confirmed.mineCount}` : ""}`}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={programScope === "all"}
          class={cn(
            "h-10 min-h-10 rounded-full px-3.5 text-sm",
            programScope === "all"
              ? "bg-primary-soft font-semibold text-primary-ink hover:bg-primary-soft"
              : "font-normal text-muted-foreground hover:text-foreground"
          )}
          onclick={() => setProgramScope("all")}
        >
          {`All programs${confirmed.allCount !== null ? ` ${confirmed.allCount}` : ""}`}
        </Button>
      </div>
    {/snippet}
  </StudentPageHeader>

  <div
    class="flex flex-col gap-3 rounded-2xl bg-card p-4 sm:p-5 lg:flex-row lg:items-end lg:justify-between"
  >
    <div class="flex flex-wrap items-end gap-3">
      <div class="max-w-[30rem]">
        <SearchForm
          id="posting-search"
          onSearch={(term) => {
            search = term;
          }}
          placeholder="Search role, company, or city..."
          value={data.search}
        />
      </div>
      {#if search.length > 0}
        <Button
          href="/student/postings"
          size="lg"
          variant="ghost"
          onclick={() => {
            search = "";
          }}
        >Clear the search</Button>
      {/if}
    </div>
    {#if postings.length > 0 && confirmed.applicationsOk && confirmed.studentOk}
      <p class="text-sm font-normal text-muted-foreground tabular-nums">
        {postings.length} posting{#if postings.length === 1}{:else}s{/if} shown
      </p>
    {/if}
  </div>

  {#if query.isFetching && search.length > 0}
    <p class="text-sm text-muted-foreground" role="status">Refreshing the postings…</p>
  {/if}

  {#if !confirmed.postings.ok}
    <Banner
      description={confirmed.postings.failure.message}
      title="Postings are not available"
      tone="warning"
    />
  {:else if !confirmed.applicationsOk}
    <Banner
      description="The list cannot read your applications, so an applied posting may look open. Reload the page before you apply."
      title="Your application state is not available"
      tone="warning"
    />
  {:else if !confirmed.studentOk}
    <Banner
      description="The list cannot read your year level and placement state, so each row shows the posting rule only. The school checks your record when you apply."
      title="Your eligibility is not available"
      tone="warning"
    />
  {:else if postings.length === 0 && search.length > 0}
    <EmptyState
      description={`No published posting matches "${search}". Clear the search to see every open posting.`}
      title="No posting matches your search"
    >
      {#snippet action()}
        <Button
          href="/student/postings"
          size="lg"
          onclick={() => {
            search = "";
          }}
        >Clear the search</Button>
      {/snippet}
    </EmptyState>
  {:else if postings.length === 0}
    <EmptyState
      description={programScope === "all"
        ? "No published posting is open in the active term. You can also bring a company that you found outside Catalyst to your adviser."
        : "Your program has no published posting in the active term. Switch to All programs, or bring a company that you found outside Catalyst to your adviser."}
      title="No open posting"
    />
  {:else}
    <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <ul class="space-y-3">
        {#each postings as posting (posting.id)}
          {@const note = noteFor(posting)}
          {@const days = daysUntilDeadline(posting.applicationDeadline)}
          {@const isSelected = selectedId === posting.id}
          <li>
            <a
              href={postingHref(posting.id)}
              aria-current={isSelected ? "true" : undefined}
              class={cn(
                "block rounded-2xl bg-card p-4 transition-colors hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isSelected && "lg:bg-primary-soft/50 lg:ring-2 lg:ring-primary"
              )}
              onclick={(event) => onPostingActivate(event, posting.id)}
            >
              <div class="flex items-start gap-3">
                <span
                  class={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-sm font-semibold text-wallet-deep",
                    isSelected && "lg:bg-wallet-accent lg:text-white"
                  )}
                  aria-hidden="true"
                >{monogramFor(posting.companyName)}</span>
                <div class="min-w-0 flex-1">
                  <span
                    class="block text-base font-semibold text-balance text-foreground"
                  >{posting.title}</span>
                  <p class="mt-1 text-sm font-normal break-words text-muted-foreground">
                    {posting.companyName}
                  </p>
                </div>
                {#if days === null}
                  <span class="shrink-0 text-sm font-normal whitespace-nowrap text-muted-foreground">Not set</span>
                {:else if days < 0}
                  <span class="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums text-wallet-deep">Closed</span>
                {:else if days === 0}
                  <span class="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums text-wallet-deep">Closes today</span>
                {:else}
                  <span class="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums text-wallet-deep">{days}d left</span>
                {/if}
              </div>
              <div class="mt-3 flex items-end justify-between gap-3">
                <p class="min-w-0 text-sm font-normal tabular-nums text-muted-foreground">
                  {posting.programCode.toUpperCase()} · Onsite · {posting.location}
                </p>
                <StatusBadge
                  class="shrink-0"
                  label={note.label}
                  tone={eligibilityTone[note.state]}
                />
              </div>
            </a>
          </li>
        {/each}
      </ul>

      <p class="sr-only" role="status" aria-live="polite">{previewAnnouncement}</p>

      {#if selectedPosting}
        {@const selectedNote = noteFor(selectedPosting)}
        {@const selectedDays = daysUntilDeadline(selectedPosting.applicationDeadline)}
        {@const selectedHours = hoursLabel(selectedPosting.ojtTargetMinutes)}
        <aside class="sticky top-24 hidden lg:block" aria-label="Posting preview">
          <div class="rounded-2xl bg-card p-5 sm:p-6">
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-start gap-4">
                <span
                  class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-base font-semibold text-wallet-deep"
                  aria-hidden="true"
                >{monogramFor(selectedPosting.companyName)}</span>
                <div class="min-w-0">
                  <h2 class="text-xl font-semibold text-balance text-wallet-deep">
                    {selectedPosting.title}
                  </h2>
                  <p class="mt-1 text-sm font-normal text-muted-foreground">
                    {selectedPosting.companyName}
                  </p>
                </div>
              </div>
              <div class="flex shrink-0 flex-col items-end gap-2">
                <StatusBadge
                  label={selectedNote.label}
                  tone={eligibilityTone[selectedNote.state]}
                />
                <Button href={postingHref(selectedPosting.id)} size="sm" variant="outline">
                  Open full posting
                  <ArrowUpRightIcon class="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div class="mt-4 flex flex-wrap items-center gap-2">
              <span
                class="rounded-md bg-primary-soft px-2 py-1 text-meta font-semibold text-primary-ink"
              >{selectedPosting.programCode.toUpperCase()}</span>
              <span
                class="rounded-md bg-muted px-2 py-1 text-meta font-semibold whitespace-nowrap text-muted-foreground"
              >Onsite</span>
              <span class="inline-flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
                <MapPinIcon class="size-4 shrink-0" aria-hidden="true" />
                {selectedPosting.location}
              </span>
            </div>

            <div class="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-muted p-4">
              <div>
                <p class="text-meta font-normal text-muted-foreground">Slots free</p>
                <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
                  {selectedPosting.slots - selectedPosting.filledSlots} of {selectedPosting.slots}
                </p>
              </div>
              <div>
                <p class="text-meta font-normal text-muted-foreground">Apply by</p>
                <p class="mt-1 text-sm font-semibold tabular-nums text-foreground">
                  {formatManilaDate(selectedPosting.applicationDeadline)}
                </p>
              </div>
              <div>
                <p class="text-meta font-normal text-muted-foreground">Time left</p>
                <p class="mt-1 text-sm font-semibold tabular-nums text-wallet-deep">
                  {#if selectedDays === null}
                    Not set
                  {:else if selectedDays < 0}
                    Closed
                  {:else if selectedDays === 0}
                    Closes today
                  {:else if selectedDays === 1}
                    1 day
                  {:else}
                    {selectedDays} days
                  {/if}
                </p>
              </div>
            </div>

            <h3 class="mt-5 text-base font-semibold text-foreground">Placement overview</h3>
            <p class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground line-clamp-3">
              {selectedPosting.description}
            </p>
            {#if selectedPosting.conditions}
              <p class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">
                Conditions: {selectedPosting.conditions}
              </p>
            {/if}

            <div class="mt-5 grid gap-3 sm:grid-cols-2">
              <div class="rounded-xl bg-muted p-4">
                <p class="text-sm font-semibold text-foreground">Required OJT hours</p>
                <p class="mt-1 text-sm font-normal text-muted-foreground">
                  {selectedHours
                    ? `${selectedHours} · ${selectedPosting.termCode}`
                    : "Not set for this program"}
                </p>
              </div>
              <div class="rounded-xl bg-muted p-4">
                <p class="text-sm font-semibold text-foreground">Work period</p>
                <p class="mt-1 text-sm font-normal tabular-nums text-muted-foreground">
                  {formatManilaDate(selectedPosting.startsAt)} to {formatManilaDate(
                    selectedPosting.endsAt
                  )}
                </p>
              </div>
            </div>

            {#if selectedNote.state === "blocked" && hasActivePlacement}
              <div class="mt-5 rounded-xl bg-warning-soft p-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-sm font-semibold text-warning-ink">Applications paused</p>
                    <p class="mt-1 max-w-[65ch] text-sm leading-6 font-normal text-warning-ink">
                      {selectedNote.detail}
                    </p>
                  </div>
                  <Button class="bg-card font-semibold" href="/student/placement" size="lg" variant="ghost">
                    View active OJT
                    <ArrowRightIcon class="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            {:else}
              <div
                class={cn(
                  "mt-5 rounded-xl p-4",
                  selectedNote.state === "blocked" && "bg-warning-soft",
                  selectedNote.state === "applied" && "bg-primary-soft",
                  selectedNote.state !== "blocked" &&
                    selectedNote.state !== "applied" &&
                    "bg-muted"
                )}
              >
                <p
                  class={cn(
                    "max-w-[65ch] text-sm leading-6 font-normal",
                    selectedNote.state === "blocked" ? "text-warning-ink" : "text-foreground"
                  )}
                >
                  {selectedNote.detail}
                </p>
              </div>
            {/if}
          </div>
        </aside>
      {/if}
    </div>
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The postings could not refresh. Reopen Find a company."
      tone="warning"
    />
  {/if}
</div>
