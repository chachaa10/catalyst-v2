<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const formatDate = (value: Date | string): string =>
		new Date(value).toLocaleDateString('en-PH', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h1 class="text-2xl font-bold text-lcc-ink">Terms</h1>
			<p class="mt-1 text-sm text-lcc-stone">One term stays active at a time.</p>
		</div>
		<a
			href="/admin/terms/new"
			class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Create term
		</a>
	</div>

	<form
		method="get"
		class="flex flex-col gap-3 rounded-2xl border border-lcc-line bg-lcc-paper p-4 sm:flex-row sm:items-end"
	>
		<div class="flex-1">
			<label for="search" class="mb-2 block text-sm font-semibold text-lcc-ink">Search</label>
			<input
				id="search"
				name="search"
				type="search"
				value={data.search}
				placeholder="Code or name"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		<div>
			<label for="state" class="mb-2 block text-sm font-semibold text-lcc-ink">State</label>
			<select
				id="state"
				name="state"
				class="h-12 rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				<option value="all" selected={data.state === 'all'}>All</option>
				<option value="planned" selected={data.state === 'planned'}>Planned</option>
				<option value="active" selected={data.state === 'active'}>Active</option>
				<option value="closed" selected={data.state === 'closed'}>Closed</option>
			</select>
		</div>
		<button
			type="submit"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Filter
		</button>
	</form>

	{#if data.terms.length === 0}
		<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
			No terms found. Create the first term.
		</p>
	{:else}
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper max-md:hidden">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">Code</th>
						<th class="px-4 py-3" scope="col">Name</th>
						<th class="px-4 py-3" scope="col">Start</th>
						<th class="px-4 py-3" scope="col">End</th>
						<th class="px-4 py-3" scope="col">State</th>
						<th class="px-4 py-3" scope="col">Sections</th>
						<th class="px-4 py-3" scope="col">Students</th>
						<th class="px-4 py-3" scope="col"><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.terms as term (term.id)}
						<tr class="border-b border-lcc-line last:border-0">
							<td class="px-4 py-3 font-semibold text-lcc-ink">{term.code}</td>
							<td class="px-4 py-3 text-lcc-ink">{term.name}</td>
							<td class="px-4 py-3 text-lcc-stone">{formatDate(term.startsAt)}</td>
							<td class="px-4 py-3 text-lcc-stone">{formatDate(term.endsAt)}</td>
							<td class="px-4 py-3 text-lcc-ink">{term.state}</td>
							<td class="px-4 py-3 text-lcc-ink">{term.sectionCount}</td>
							<td class="px-4 py-3 text-lcc-ink">{term.studentCount}</td>
							<td class="px-4 py-3">
								<a
									href={`/admin/terms/${term.id}`}
									class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4 hover:decoration-lcc-cobalt"
								>
									View
								</a>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<ul class="space-y-3 md:hidden">
			{#each data.terms as term (term.id)}
				<li class="rounded-2xl border border-lcc-line bg-lcc-paper p-4">
					<div class="flex items-center justify-between gap-3">
						<p class="font-bold text-lcc-ink">{term.code}</p>
						<a
							href={`/admin/terms/${term.id}`}
							class="font-semibold text-lcc-cobalt-deep underline decoration-lcc-cobalt/30 underline-offset-4"
						>
							View
						</a>
					</div>
					<p class="mt-1 text-sm text-lcc-ink">{term.name}</p>
					<p class="mt-1 text-sm text-lcc-stone">
						{formatDate(term.startsAt)} to {formatDate(term.endsAt)}
					</p>
					<p class="mt-1 text-sm text-lcc-stone">
						{term.state} — {term.sectionCount} sections, {term.studentCount} students
					</p>
				</li>
			{/each}
		</ul>
	{/if}
</div>
