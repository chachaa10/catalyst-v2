<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	interface QuickAction {
		description: string;
		label: string;
	}

	const quickActions: QuickAction[] = [
		{ description: 'Ships with the People lane.', label: 'Create student' },
		{ description: 'Ships with the People lane.', label: 'Import students' },
		{ description: 'Ships with the Academics lane.', label: 'Create term' },
		{ description: 'Ships with the Academics lane.', label: 'Create section' },
		{ description: 'Ships with the Academics lane.', label: 'Add section course' },
		{ description: 'Ships with the Decisions lane.', label: 'Review approvals' }
	];

	const laterCards: QuickAction[] = [
		{ description: 'Ships in Phase B.', label: 'Pending company accounts' },
		{ description: 'Ships in Phase B.', label: 'Suspended companies' },
		{ description: 'Ships in Phase B.', label: 'Pending memberships' },
		{ description: 'Ships in Phase B.', label: 'MOAs expiring in 30 days' },
		{ description: 'Ships in Phase B.', label: 'Rejected cases' },
		{ description: 'Ships in Phase C.', label: 'Pending data requests' },
		{ description: 'Ships in Phase B.', label: 'Placements ending in 14 days' },
		{ description: 'Ships in Phase C.', label: 'Recent audit events' }
	];
</script>

<svelte:head>
	<title>Dashboard · Admin · Catalyst</title>
	<meta
		name="description"
		content="Admin dashboard with the active term, account counts, and quick actions."
	/>
</svelte:head>

<div class="space-y-6">
	<section class="overflow-hidden rounded-xl border border-lcc-line bg-lcc-paper">
		<div class="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_280px] lg:items-center">
			<div>
				<p class="text-xs font-semibold uppercase tracking-[0.08em] text-lcc-stone">
					Admin dashboard
				</p>
				<h1 class="mt-2 text-3xl font-bold tracking-[-0.01em] text-lcc-ink">
					Welcome to the OJT record.
				</h1>
				<p class="mt-3 max-w-[52ch] text-base leading-7 text-lcc-stone">
					This workspace tracks every student, company, placement, and decision in one
					place. Phase A covers accounts and academics. Later phases add the remaining
					cards.
				</p>
			</div>
			<div
				class="overflow-hidden rounded-b-xl rounded-t-[140px] border-4 border-lcc-cobalt-soft bg-lcc-cobalt-soft"
			>
				<img
					src="/lcc-campus.jpg"
					alt="The La Concepcion College campus facade"
					class="aspect-[4/3] h-full w-full object-cover"
					width="455"
					height="356"
				/>
			</div>
		</div>
	</section>

	<section aria-labelledby="phase-a-cards">
		<h2 id="phase-a-cards" class="text-lg font-bold text-lcc-ink">Phase A cards</h2>
		<p class="mt-1 text-sm leading-6 text-lcc-stone">
			Account and academic counts. Live data arrives with the People and Academics lanes.
		</p>
		<div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
			{#each data.cards as card}
				<article class="rounded-xl border border-lcc-line bg-lcc-paper p-5">
					<div class="flex items-center gap-2">
						<span class="size-2.5 rounded-full bg-lcc-terracotta" aria-hidden="true"></span>
						<h3 class="text-sm font-semibold text-lcc-ink">{card.label}</h3>
					</div>
					<p class="mt-3 text-2xl font-bold tracking-tight text-lcc-ink">{card.value}</p>
					<p class="mt-2 text-sm leading-6 text-lcc-stone">{card.description}</p>
					<p class="mt-3 text-[11px] font-medium uppercase tracking-[0.06em] text-lcc-stone">
						Phase {card.phase}
					</p>
				</article>
			{/each}
		</div>
	</section>

	<section aria-labelledby="quick-actions">
		<h2 id="quick-actions" class="text-lg font-bold text-lcc-ink">Quick actions</h2>
		<p class="mt-1 text-sm leading-6 text-lcc-stone">
			Each action opens when its lane ships. No action is live yet.
		</p>
		<div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{#each quickActions as action}
				<article class="rounded-xl border border-lcc-line bg-lcc-paper p-5">
					<h3 class="text-sm font-semibold text-lcc-ink">{action.label}</h3>
					<p class="mt-1 text-sm leading-6 text-lcc-stone">{action.description}</p>
				</article>
			{/each}
		</div>
	</section>

	<section aria-labelledby="later-cards">
		<h2 id="later-cards" class="text-lg font-bold text-lcc-ink">Later phases</h2>
		<p class="mt-1 text-sm leading-6 text-lcc-stone">
			These cards ship in Phase B and Phase C. They stay visible so the plan stays clear.
		</p>
		<ul class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
			{#each laterCards as card}
				<li
					class="flex items-center justify-between gap-3 rounded-xl border border-dashed border-lcc-line bg-lcc-paper/60 px-4 py-3"
				>
					<span class="text-sm text-lcc-stone">{card.label}</span>
					<span class="shrink-0 text-[10px] font-medium uppercase tracking-[0.06em] text-lcc-stone">
						{card.description.replace('Ships in ', '')}
					</span>
				</li>
			{/each}
		</ul>
	</section>
</div>
