<script lang="ts">
import StaffBroadcasts from "#lib/features/staff-broadcasts.svelte"
	import { Button } from "#lib/components/ui/button/index.js";
	import { enhance } from "$app/forms";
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

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);
	let busy = $state(false);

	const shownWar = $derived(
		loaded.summary.kind === "ready" ? loaded.summary.value.war.slice(0, 5) : []
	);

	const shownNarratives = $derived(
		loaded.summary.kind === "ready"
			? loaded.summary.value.narratives.slice(0, 5)
			: []
	);
</script>

<svelte:head>
	<title>Adviser home · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={InboxIcon}>
<StaffBroadcasts posts={loaded.notices}/>
<Button href="/adviser/questions" variant="outline">Student questions</Button>
<Button href="/adviser/announcements" variant="outline">Announcements</Button>
	{#if form?.message}
		<p role="alert">{form.message}</p>
	{/if}
	{#if form?.approved}
		<p role="status">{form.approved} approved. The student can now confirm the placement.</p>
	{/if}
	{#if loaded.reviews === null}
		<p role="alert">External requests could not be loaded.</p>
	{:else if loaded.reviews.length}
		<section class="flex flex-col gap-3">
			<h2 class="text-lg font-semibold">External placement reviews</h2>
			{#each loaded.reviews as review (review.slug)}
				<Card>
					<CardContent class="flex flex-col gap-2 text-sm">
						<h3 class="font-medium">{review.student} · {review.positionTitle} at {review.company}</h3>
						<p>{review.location} · {review.schedule}</p>
						<p>Supervisor · {review.supervisor} · {review.contact}</p>
						<Button variant="link" class="self-start px-0" href={`/adviser/external/${review.slug}/proof`}>
							Download acceptance evidence · {review.proof}
						</Button>
						<form method="POST" action="?/approveExternal" use:enhance={() => {
							busy = true;
							return async ({ update }) => {
								busy = false;
								await update();
							};
						}}>
							<input type="hidden" name="requestId" value={review.slug} />
							<Button type="submit" disabled={busy} aria-busy={busy}>
								{busy ? "Approving…" : "Approve evidence and supervision"}
							</Button>
						</form>
					</CardContent>
				</Card>
			{/each}
		</section>
	{/if}
	{#if loaded.summary.kind === "error"}
		<HomeError message={loaded.summary.message} />
	{:else if loaded.summary.kind === "empty"}
		<HomeEmpty
			icon={ClipboardCheckIcon}
			title="No reports waiting for review"
			text="No weekly reports or narrative reports are waiting for your decision. New submissions will appear here. Contact the student or the school office if you expected a report."
		/>
	{:else}
		{@const queue = loaded.summary.value}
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
