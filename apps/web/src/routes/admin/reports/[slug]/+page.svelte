<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const cell = (row: object, key: string): string => {
		const record = row as Record<string, unknown>;
		const value = record[key];
		if (value === null || value === undefined) {
			return '—';
		}
		if (value instanceof Date) {
			return value.toLocaleDateString('en-PH', {
				day: 'numeric',
				month: 'short',
				year: 'numeric'
			});
		}
		return String(value);
	};

	const exportHref = $derived(`/admin/reports/${data.report.slug}/export?search=${encodeURIComponent(data.search)}&status=${data.status}`);
</script>

<div class="space-y-6">
	<div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<h1 class="text-2xl font-bold text-lcc-ink">{data.report.title}</h1>
			<p class="mt-1 text-sm text-lcc-stone">{data.rows.length} rows.</p>
		</div>
		<a
			href={exportHref}
			class="inline-flex h-12 items-center justify-center rounded-lg bg-lcc-cobalt px-5 text-sm font-semibold text-white hover:bg-lcc-cobalt-deep"
		>
			Export CSV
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
				placeholder="Search rows"
				class="h-12 w-full rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none placeholder:text-lcc-stone/55 focus:border-lcc-cobalt"
			/>
		</div>
		{#if data.report.statuses.length > 0}
			<div>
				<label for="status" class="mb-2 block text-sm font-semibold text-lcc-ink">Status</label>
				<select
					id="status"
					name="status"
					class="h-12 rounded-xl border border-lcc-line bg-lcc-paper px-4 text-[15px] text-lcc-ink outline-none focus:border-lcc-cobalt"
				>
					<option value="all" selected={data.status === 'all'}>All</option>
					{#each data.report.statuses as status (status)}
						<option value={status} selected={data.status === status}>{status}</option>
					{/each}
				</select>
			</div>
		{/if}
		<button
			type="submit"
			class="inline-flex h-12 items-center justify-center rounded-lg border border-lcc-line px-5 text-sm font-semibold text-lcc-ink hover:border-lcc-cobalt"
		>
			Filter
		</button>
	</form>

	{#if data.rows.length === 0}
		<p class="rounded-2xl border border-lcc-line bg-lcc-paper p-6 text-sm text-lcc-stone">
			No rows match the current filters.
		</p>
	{:else}
		<div class="overflow-x-auto rounded-2xl border border-lcc-line bg-lcc-paper">
			<table class="w-full text-left text-sm">
				<thead>
					<tr class="border-b border-lcc-line text-xs uppercase text-lcc-stone">
						{#each data.report.columns as column (column.key)}
							<th class="px-4 py-3" scope="col">{column.label}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each data.rows as row, index (`${index}`)}
						<tr class="border-b border-lcc-line last:border-0">
							{#each data.report.columns as column (column.key)}
								<td class="px-4 py-3 text-lcc-ink">{cell(row, column.key)}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
