<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
  import { allowanceCategoryLabels } from "@catalyst-v2/core/internships-client";
	import BadgeCheckIcon from "@hugeicons/core-free-icons/BadgeCheckIcon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Badge } from "#lib/components/ui/badge/index.js";
	import { cn } from "#lib/utils.js";

	import type { DiscoveredPosting } from "@catalyst-v2/core/internships";

	import BookmarkButton from "./bookmark-button.svelte";
	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { allowanceSummary } from "#lib/features/student/recruitment/shared/format.ts";
	import { postingKeySkills } from "./view.ts";

	interface Props {
		bookmarkAction?: string;
		bookmarkMode?: "remove" | "toggle";
		href: string;
		onSelect?: (slug: string) => void;
		posting: DiscoveredPosting;
		returnTo?: string | null;
		selected?: boolean;
	}

	let {
		bookmarkAction = "?/toggleBookmark",
		bookmarkMode = "toggle",
		href,
		onSelect,
		posting,
		returnTo = null,
		selected = false
	}: Props = $props();

	const allowance = $derived(
		allowanceSummary(posting.allowanceCentavos, posting.allowanceContext)
	);

	const payLabel = $derived.by(() => {
    if (posting.allowanceCategory) {return allowanceCategoryLabels[posting.allowanceCategory];}

		if (posting.allowanceCentavos === null) {
			return "Allowance not stated";
		}

		if (posting.allowanceCentavos === 0) {
			return "Unpaid";
		}

		return `${allowance.label} · ${allowance.period}`;
	});

	const keySkills = $derived(
		postingKeySkills(posting.requiredSkills, posting.preferredSkills).slice(0, 3)
	);

	const handleClick = (event: MouseEvent) => {
		if (onSelect === undefined) {
			return;
		}

		if (
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey ||
			event.button !== 0
		) {
			return;
		}

		if (
			typeof window !== "undefined" &&
			window.matchMedia("(min-width: 1024px)").matches
		) {
			event.preventDefault();
			onSelect(posting.slug);
		}
	};
</script>

<article
	class={cn(
		"relative rounded-xl border transition-colors",
		selected
			? "border-primary bg-primary/5"
			: "border-border bg-card hover:bg-muted/40"
	)}>
	<a
		href={resolve(toAppPath(href))}
		onclick={handleClick}
		aria-current={selected ? "true" : undefined}
		class="block rounded-xl p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
	>
		<div class="flex items-start gap-3">
			<EmployerMark name={posting.company.name} />
			<div class="min-w-0 flex-1 pr-24">
				<h3 class="line-clamp-2 text-[17px] leading-snug font-semibold text-foreground">
					{posting.title}
					{#if selected}
						<span class="sr-only">Selected internship</span>
					{/if}
				</h3>
				<div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
					<span class="truncate text-sm font-medium text-foreground">
						{posting.company.name}
					</span>
					<span
						class="inline-flex items-center gap-1 text-xs font-medium text-state-info-ink"
					>
						<HugeiconsIcon icon={BadgeCheckIcon} class="size-3.5" aria-hidden="true" />
						Verified
					</span>
				</div>
			</div>
		</div>

		<p class="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
			<HugeiconsIcon icon={MapPinIcon} class="size-3.5 shrink-0" aria-hidden="true" />
			<span class="truncate">{posting.branches?.length ? posting.branches.filter((branch) => branch.accepting !== false).map((branch) => branch.address).join(", ") : posting.location} · Onsite</span>
		</p>

		<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
			<span class="text-sm font-semibold text-primary">
				{payLabel}
			</span>
			<span class="inline-flex items-center gap-1 text-xs text-muted-foreground">
				<HugeiconsIcon icon={UserGroupIcon} class="size-3.5" aria-hidden="true" />
				{posting.remainingSlots || 1}
				{(posting.remainingSlots || 1) === 1 ? "location" : "locations"} accepting
			</span>
		</div>

		{#if keySkills.length > 0}
			<div class="mt-2 flex flex-wrap gap-1.5">
				{#each keySkills as skill (skill)}
					<Badge variant="secondary">{skill}</Badge>
				{/each}
			</div>
		{/if}

		<p class="mt-2 text-xs text-muted-foreground">
			{#if posting.branches?.some((branch) => branch.accepting && branch.cutoff !== posting.cutoff)}
        {#each posting.branches as branch (branch.id)}
          {#if branch.accepting && branch.cutoff}
            <span class="block">{branch.address} · Apply by {formatStudentDate(branch.cutoff.slice(0, 10))}</span>
          {/if}
        {/each}
      {:else}
        Apply by {formatStudentDate(posting.deadline)}
      {/if}
		</p>
	</a>

	<div class="absolute top-3 right-3">
		<BookmarkButton
			action={bookmarkAction}
			mode={bookmarkMode}
			postingId={posting.slug}
			returnTo={returnTo}
			saved={posting.saved}
		/>
	</div>
</article>
