<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { onMount, untrack } from "svelte";
  import InfoIcon from "@lucide/svelte/icons/info";
  import MapPinIcon from "@lucide/svelte/icons/map-pin";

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
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  let search = $state(untrack(() => data.search));
  const board = $derived({ ...data, search });

  const options = $derived(
    postingBoardOptions(
      data.scope,
      board,
      search === data.search ? data : undefined
    )
  );

  const query = createQuery(() => options);
  const confirmed = $derived(query.data ?? data);

  const postings = $derived(confirmed.postings.ok ? confirmed.postings.value : []);
  const student = $derived(confirmed.student.ok ? confirmed.student.value : null);
  const appliedIds = $derived(new Set(confirmed.appliedPostingIds));

  const hasActivePlacement = $derived(student?.placementState === "active");

  type WorkModeFilter = "all" | "hybrid" | "onsite" | "remote";

  const workModeOptions: { label: string; value: WorkModeFilter }[] = [
    { label: "All", value: "all" },
    { label: "Hybrid", value: "hybrid" },
    { label: "Onsite", value: "onsite" },
    { label: "Remote", value: "remote" },
  ];

  let workModeFilter = $state<WorkModeFilter>("all");

  const filteredPostings = $derived(
    workModeFilter === "all"
      ? postings
      : postings.filter((posting) => posting.workMode === workModeFilter)
  );

  let selectedId = $state<string | null>(null);

  const selectedPosting = $derived(
    filteredPostings.find((posting) => posting.id === selectedId) ??
      filteredPostings[0] ??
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

      const posting = filteredPostings.find((row) => row.id === postingId);

      previewAnnouncement = posting
        ? `Previewing ${posting.title}, ${posting.companyName}`
        : "";
    }
  };

  const noteFor = (posting: (typeof postings)[number]) =>
    postingEligibilityNote({
      alreadyApplied: appliedIds.has(posting.id),
      hasActivePlacement: student?.placementState === "active",
      ojtStartYear: posting.ojtStartYear,
      yearLevel: student?.yearLevel ?? null,
    });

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
    description="Published postings for your program in the active term."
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
          placeholder="Posting title"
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
    <div class="flex flex-wrap items-center gap-3">
      <div
        class="inline-flex flex-wrap items-center gap-1 rounded-full bg-muted p-1"
        role="group"
        aria-label="Filter by work mode"
      >
        {#each workModeOptions as option (option.value)}
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={workModeFilter === option.value}
            class={cn(
              "h-10 min-h-10 rounded-full px-3.5 text-sm",
              workModeFilter === option.value
                ? "bg-primary-soft font-semibold text-primary-ink hover:bg-primary-soft"
                : "font-normal text-muted-foreground hover:text-foreground"
            )}
            onclick={() => {
              workModeFilter = option.value;
            }}
          >{option.label}</Button>
        {/each}
      </div>
      {#if postings.length > 0 && confirmed.applicationsOk && confirmed.studentOk}
        <p class="text-sm font-normal text-muted-foreground tabular-nums">
          {#if workModeFilter === "all"}
            {postings.length} open posting{#if postings.length === 1}{:else}s{/if}
          {:else}
            {filteredPostings.length} shown
          {/if}
        </p>
      {/if}
    </div>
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
      description={`No published posting matches "${search}". Clear the search to see every open posting for your program.`}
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
      description="Your program has no published posting in the active term. You can also bring a company that you found outside Catalyst to your adviser."
      title="No open posting"
    />
  {:else if filteredPostings.length === 0}
    <EmptyState
      description="No open posting uses this work mode. Choose All to see every open posting."
      title="No posting matches this filter"
    >
      {#snippet action()}
        <Button
          size="lg"
          type="button"
          onclick={() => {
            workModeFilter = "all";
          }}
        >Show all work modes</Button>
      {/snippet}
    </EmptyState>
  {:else}
    <div class="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <ul class="space-y-3">
        {#each filteredPostings as posting (posting.id)}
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
                  class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-sm font-semibold text-wallet-deep"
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
                  {posting.programCode.toUpperCase()} · {posting.workMode} · {posting.location}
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
              <StatusBadge
                class="shrink-0"
                label={selectedNote.label}
                tone={eligibilityTone[selectedNote.state]}
              />
            </div>

            <div class="mt-4 flex flex-wrap items-center gap-2">
              <span
                class="rounded-md bg-primary-soft px-2 py-1 text-meta font-semibold text-primary-ink"
              >{selectedPosting.programCode.toUpperCase()}</span>
              <span
                class="rounded-md bg-muted px-2 py-1 text-meta font-semibold whitespace-nowrap text-muted-foreground capitalize"
              >{selectedPosting.workMode}</span>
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

            <div class="mt-5">
              <Button class="w-full font-semibold" href={postingHref(selectedPosting.id)} size="lg">
                Open full posting
              </Button>
            </div>
          </div>
        </aside>
      {/if}
    </div>
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The postings could not refresh. Reopen Find a company to check the list."
      tone="warning"
    />
  {/if}
</div>
