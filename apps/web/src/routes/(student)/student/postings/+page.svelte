<script lang="ts">
  import { createQuery } from "@tanstack/svelte-query";
  import { onMount, untrack } from "svelte";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";

  import { Banner, EmptyState, StatusBadge } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/types.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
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
  />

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
    {#if postings.length > 0 && confirmed.applicationsOk && confirmed.studentOk}
      <p class="text-sm font-normal text-muted-foreground tabular-nums">
        {postings.length} open posting{#if postings.length === 1}{:else}s{/if}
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
  {:else}
    <div class="overflow-hidden rounded-2xl bg-card">
      <ul class="divide-y divide-border/70">
        {#each postings as posting (posting.id)}
          {@const note = noteFor(posting)}
          {@const days = daysUntilDeadline(posting.applicationDeadline)}
          <li>
            <a
              href={postingHref(posting.id)}
              class="flex items-start gap-4 px-5 py-4 transition-colors hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none sm:px-6 sm:py-5"
            >
              <div class="min-w-0 flex-1">
                <span
                  class="block text-base font-semibold text-balance text-foreground"
                >{posting.title}</span>
                <p class="mt-1 text-sm font-normal break-words text-muted-foreground">
                  {posting.companyName} · {posting.programCode.toUpperCase()} · {posting.workMode}
                </p>
                <p
                  class="mt-2 text-sm font-normal tabular-nums text-muted-foreground"
                >
                  {posting.location} · Apply by {formatManilaDate(posting.applicationDeadline)} · {posting.slots - posting.filledSlots} of {posting.slots} slot{#if posting.slots === 1}{:else}s{/if} free
                </p>
                {#if note.detail}
                  <p class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground">{note.detail}</p>
                {/if}
              </div>
              <div class="flex shrink-0 items-start gap-3">
                <div class="flex flex-col items-end gap-2">
                  {#if days === null}
                    <span class="text-sm font-normal text-muted-foreground">Not set</span>
                  {:else if days < 0}
                    <span class="text-base font-semibold text-wallet-deep">Closed</span>
                  {:else}
                    <span class="flex flex-col items-end">
                      <span
                        class="text-2xl leading-none font-semibold tabular-nums text-wallet-deep"
                      >{days}</span>
                      <span class="mt-1 text-meta font-normal text-muted-foreground">
                        {days === 0 ? "closes today" : days === 1 ? "day left" : "days left"}
                      </span>
                    </span>
                  {/if}
                  <StatusBadge
                    class="shrink-0"
                    label={note.label}
                    tone={eligibilityTone[note.state]}
                  />
                </div>
                <ArrowRightIcon
                  class="mt-2 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
  {#if query.isRefetchError}
    <Banner
      description="The postings could not refresh. Reopen Find a company to check the list."
      tone="warning"
    />
  {/if}
</div>
