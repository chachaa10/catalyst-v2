<script lang="ts">
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();
	const query = $derived(new URLSearchParams({ search: data.search }).toString());
</script>

<svelte:head>
	<title>{data.title} · {data.term}</title>
</svelte:head>

<div class="grid min-w-0 gap-6">
	<PageHeader title={data.title} description={data.term}>
		{#each ["csv", "xlsx"] as format (format)}
			<Button variant="outline" download href={data.path + "/export?" + query + "&format=" + format}>
				Download {format.toUpperCase()}
			</Button>
		{/each}
	</PageHeader>

	<form method="GET" class="flex max-w-lg items-end gap-2">
		<FormField id="search" label="Search" optional>
			{#snippet children({ ariaInvalid, describedBy, id })}
				<Input
					{id}
					name="search"
					value={data.search}
					aria-invalid={ariaInvalid}
					aria-describedby={describedBy}
				/>
			{/snippet}
		</FormField>
		<Button type="submit">Search</Button>
		<Button variant="ghost" href={data.path}>Clear</Button>
	</form>

	<Table.Root>
		<Table.Header>
			<Table.Row>
				{#each data.columns as column (column)}
					<Table.Head>{column}</Table.Head>
				{/each}
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each data.rows as row, i (i)}
				<Table.Row>
					{#each row as cell, j (j)}
						<Table.Cell>{cell || "—"}</Table.Cell>
					{/each}
				</Table.Row>
			{:else}
				<Table.Row>
					<Table.Cell colspan={data.columns.length}>No matching records.</Table.Cell>
				</Table.Row>
			{/each}
		</Table.Body>
	</Table.Root>

	<div class="flex flex-wrap items-center gap-3 text-sm">
		<span>{data.total} records · Page {data.page} of {data.pageCount}</span>
		{#if data.page > 1}
			<Button variant="outline" href={data.path + "?" + query + "&page=" + (data.page - 1)}>Previous</Button>
		{/if}
		{#if data.page < data.pageCount}
			<Button variant="outline" href={data.path + "?" + query + "&page=" + (data.page + 1)}>Next</Button>
		{/if}
	</div>
</div>
