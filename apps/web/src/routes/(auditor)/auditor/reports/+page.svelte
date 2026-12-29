<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();
	const statuses = ["pending_verification", "needs_revision", "verified", "rejected", "suspended", "inactive", "archived"];

	const choices = [
		{ name: "status", label: "Verification status", items: statuses.map(value => ({ value, label: value.replaceAll("_", " ") })) },
		{ name: "presence", label: "Representative", items: [{ value: "with", label: "With representative" }, { value: "without", label: "Without representative" }] },
	] as const;

	const fields = [["search", "Company name"], ["industry", "Industry"], ["location", "Location"]] as const;
</script>

<svelte:head><title>Company reports · Catalyst</title></svelte:head>
<div class="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-2xl font-semibold">Company reports</h1>
		<Button variant="outline" href="/auditor">Auditor home</Button>
	</div>
	<nav aria-label="Reports" class="flex flex-wrap gap-2">
		{#each data.views as [view, title] (view)}
			<Button href={"?" + new URLSearchParams({ ...data.filters, view })} variant={data.filters.view === view ? "default" : "outline"} aria-current={data.filters.view === view ? "page" : undefined}>{title}</Button>
		{/each}
	</nav>
	{#key data.query}
		<form method="GET" class="grid items-end gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-3">
			<Input type="hidden" name="view" value={data.filters.view} />
			{#each fields as [name, label] (name)}
				<Field>
					<FieldLabel for={name}>{label} (optional)</FieldLabel>
					<Input id={name} {name} value={data.filters[name]} />
				</Field>
			{/each}
			{#each choices as choice (choice.name)}
				{@const items = [{ value: "all", label: "All" }, ...choice.items]}
				<Field>
					<FieldLabel for={choice.name}>{choice.label} (optional)</FieldLabel>
					<Select.Root type="single" name={choice.name} {items} value={data.filters[choice.name] || "all"}>
						<Select.Trigger id={choice.name} class="w-full" />
						<Select.Content>
							{#each items as item (item.value)}
								<Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</Field>
			{/each}
			<div class="flex gap-2">
				<Button type="submit">Apply filters</Button>
				<Button variant="ghost" href={"?view=" + data.filters.view}>Clear</Button>
			</div>
		</form>
	{/key}
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-lg font-semibold">{data.title} · {data.total} companies</h2>
		<Button download href={"/auditor/reports/export?" + data.query}>Download CSV</Button>
	</div>
	<Table.Root>
		<Table.Header><Table.Row>
			{#each data.columns as column (column)}<Table.Head>{column}</Table.Head>{/each}
		</Table.Row></Table.Header>
		<Table.Body>
			{#each data.rows as row, i (i)}
				<Table.Row>{#each row as cell, j (j)}<Table.Cell>{cell}</Table.Cell>{/each}</Table.Row>
			{:else}
				<Table.Row><Table.Cell colspan={data.columns.length}>No companies match these filters.</Table.Cell></Table.Row>
			{/each}
		</Table.Body>
	</Table.Root>
	<div class="flex items-center gap-3 text-sm">
		{#if data.page > 1}<Button variant="outline" href={"?" + data.query + "&page=" + (data.page - 1)}>Previous</Button>{/if}
		Page {data.page} of {data.pageCount}
		{#if data.page < data.pageCount}<Button variant="outline" href={"?" + data.query + "&page=" + (data.page + 1)}>Next</Button>{/if}
	</div>
</div>
