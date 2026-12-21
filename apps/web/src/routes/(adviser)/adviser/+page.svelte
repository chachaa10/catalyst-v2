<script lang="ts">
	import ClipboardCheckIcon from "@hugeicons/core-free-icons/ClipboardCheckIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import HomeEmpty from "#lib/features/role-home/components/home-empty.svelte";
	import HomeError from "#lib/features/role-home/components/home-error.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { formatHomeDate } from "#lib/features/role-home/role-home.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const shownWar = $derived(
		data.summary.kind === "ready" ? data.summary.value.war.slice(0, 5) : []
	);

	const shownNarratives = $derived(
		data.summary.kind === "ready"
			? data.summary.value.narratives.slice(0, 5)
			: []
	);
</script>

<svelte:head>
	<title>Adviser home · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={InboxIcon}>
	{#if data.summary.kind === "error"}
		<HomeError message={data.summary.message} />
	{:else if data.summary.kind === "empty"}
		<HomeEmpty
			icon={ClipboardCheckIcon}
			title="Nothing waiting for review"
			text="No weekly reports or narrative reports are waiting for your decision. New submissions will appear here. Contact the student or the school office if you expected a report."
		/>
	{:else}
		{@const queue = data.summary.value}
		<Card>
			<CardHeader>
				<h2 class="flex items-center gap-2 text-lg leading-6 font-semibold">
					<span
						class="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
						aria-hidden="true"
					>
						<HugeiconsIcon
							icon={ClipboardCheckIcon}
							class="size-4"
							aria-hidden="true"
						/>
					</span>
					Review queue
				</h2>
			</CardHeader>
			<CardContent>
				<div class="grid gap-4 sm:grid-cols-2">
					<div class="rounded-lg bg-muted/60 px-4 py-4">
						<p class="text-2xl leading-7 font-semibold tabular-nums">
							{queue.counts.war}
						</p>
						<p class="mt-1 text-sm text-muted-foreground">
							Weekly reports waiting
						</p>
					</div>
					<div class="rounded-lg bg-muted/60 px-4 py-4">
						<p class="text-2xl leading-7 font-semibold tabular-nums">
							{queue.counts.narratives}
						</p>
						<p class="mt-1 text-sm text-muted-foreground">
							Narrative reports waiting
						</p>
					</div>
				</div>

				{#if shownWar.length > 0}
					<h3 class="mt-6 text-sm font-semibold">Weekly reports</h3>
					<ul class="mt-2 flex flex-col divide-y divide-border">
						{#each shownWar as week, index (index)}
							<li class="flex flex-wrap items-baseline gap-x-2 py-2.5">
								<span class="font-medium">{week.studentName}</span>
								<span class="text-sm text-muted-foreground">
									Week {week.weekNumber} · {formatHomeDate(week.weekStart)}
								</span>
							</li>
						{/each}
					</ul>
					{#if queue.counts.war > shownWar.length}
						<p class="mt-1 text-sm text-muted-foreground">
							And {queue.counts.war - shownWar.length} more waiting.
						</p>
					{/if}
				{/if}

				{#if shownNarratives.length > 0}
					<h3 class="mt-6 text-sm font-semibold">Narrative reports</h3>
					<ul class="mt-2 flex flex-col divide-y divide-border">
						{#each shownNarratives as narrative, index (index)}
							<li class="flex flex-wrap items-baseline gap-x-2 py-2.5">
								<span class="font-medium">{narrative.studentName}</span>
								<span class="text-sm text-muted-foreground">
									{narrative.companyName} · {formatHomeDate(
										narrative.submittedAt,
									)}
								</span>
							</li>
						{/each}
					</ul>
					{#if queue.counts.narratives > shownNarratives.length}
						<p class="mt-1 text-sm text-muted-foreground">
							And {queue.counts.narratives - shownNarratives.length} more waiting.
						</p>
					{/if}
				{/if}

			</CardContent>
		</Card>
	{/if}
</RoleHomeShell>
