<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const cards = [
		{ count: data.counts.placements, label: 'Placements', slug: 'placements' },
		{ count: data.counts.companies, label: 'Companies', slug: 'companies' },
		{ count: data.counts.moas, label: 'MOAs', slug: 'moas' },
		{ count: data.counts.verification, label: 'Verification cases', slug: 'verification' },
		{ count: data.counts.sections, label: 'Sections', slug: 'sections' }
	];
</script>

<div class="space-y-6">
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Reports</h1>
		<p class="mt-1 text-sm text-lcc-stone">Filter each report and export rows as CSV.</p>
	</div>

	<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each cards as card (card.slug)}
			<li class="rounded-2xl border border-lcc-line bg-lcc-paper p-5">
				<p class="text-xs font-semibold uppercase tracking-[0.08em] text-lcc-stone">{card.label}</p>
				<p class="mt-2 text-3xl font-bold text-lcc-ink">{card.count}</p>
				<a
					href={`/admin/reports/${card.slug}`}
					class="mt-3 inline-block font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 hover:decoration-lcc-cobalt"
				>
					Open report
				</a>
			</li>
		{/each}
	</ul>

	<div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
		<a
			href="/admin/audit"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line bg-lcc-paper px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Audit console
		</a>
		<a
			href="/admin/archive"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line bg-lcc-paper px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Archive
		</a>
		<a
			href="/admin/data-requests"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line bg-lcc-paper px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Data requests
		</a>
	</div>
</div>
