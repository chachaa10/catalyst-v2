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
	<div>
		<h1 class="text-2xl font-bold text-lcc-ink">Audit console</h1>
		<p class="mt-1 text-sm text-lcc-stone">Read-only trail per record. Nothing here edits data.</p>
	</div>

	<form
		method="get"
		class="flex flex-col gap-3 rounded-2xl border border-lcc-line bg-lcc-paper p-4 sm:flex-row sm:items-end"
	>
		<div>
			<label for="target" class="mb-2 block text-sm font-semibold text-lcc-ink">Record type</label>
			<select
				id="target"
				name="target"
				class="h-12 rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
			>
				{#each data.targets as target (target)}
					<option value={target} selected={data.targetType === target}>{target}</option>
				{/each}
			</select>
		</div>
		<div class="flex-1">
			<label for="id" class="mb-2 block text-sm font-semibold text-lcc-ink">Record ID</label>
			<input
				id="id"
				name="id"
				type="text"
				value={data.targetId}
				placeholder="Paste the record ID"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		<button
			type="submit"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Load trail
		</button>
	</form>

	{#if data.rows.length === 0}
		<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
			No audit rows for this record yet. Pick a type and paste an ID.
		</p>
	{:else}
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						<th class="px-4 py-3" scope="col">When</th>
						<th class="px-4 py-3" scope="col">Action</th>
						<th class="px-4 py-3" scope="col">Actor</th>
						<th class="px-4 py-3" scope="col">Outcome</th>
						<th class="px-4 py-3" scope="col">Reason</th>
					</tr>
				</thead>
				<tbody>
					{#each data.rows as row (row.id)}
						<tr class="border-b border-lcc-line last:border-0">
							<td class="px-4 py-3 text-lcc-stone">{formatDate(row.createdAt)}</td>
							<td class="px-4 py-3 font-semibold text-lcc-ink">{row.action}</td>
							<td class="px-4 py-3 text-lcc-ink">{row.actorRole ?? '—'}</td>
							<td class="px-4 py-3 text-lcc-ink">{row.outcome}</td>
							<td class="px-4 py-3 text-lcc-stone">{row.reason ?? '—'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
