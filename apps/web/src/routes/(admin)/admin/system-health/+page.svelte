<script lang="ts">
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import * as Card from "#lib/components/ui/card/index.js";
	import type { PageProps } from "./$types";

	let { data }: PageProps = $props();
	const health = $derived(data.health);

	const timestamp = new Intl.DateTimeFormat("en-PH", {
		dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
	});

	const sections = $derived([
		{ title: "Email delivery", rows: [
			["Email service", health.email],
			["Daily bulk usage", health.used],
			["Daily bulk limit", health.limit],
			["Queued emails", health.queued],
			["Failed emails", health.failed],
		] },
		{ title: "Infrastructure", rows: [
			["Background processing", health.processing],
			["Database", health.database],
			["File storage usage", health.storageBytes === null ? null : `${BigInt(health.storageBytes).toLocaleString("en-PH")  } bytes`],
			["Last successful backup", health.backup === null ? null : timestamp.format(new Date(health.backup))],
		] },
	]);
</script>

<svelte:head><title>System Health · Catalyst</title></svelte:head>

<div class="grid gap-6">
	<PageHeader title="System Health" description={"Checked " + timestamp.format(new Date(health.checkedAt)) + " · Manila time"} />
	{#if health.alerts?.length}
<Card.Root>
<Card.Header><Card.Title>Active alerts</Card.Title></Card.Header>
<Card.Content><ul class="list-disc pl-5">{#each health.alerts as alert (alert)}<li>{alert}</li>{/each}</ul></Card.Content>
</Card.Root>
{/if}
	<div class="grid items-start gap-4 lg:grid-cols-2">
		{#each sections as section (section.title)}
			<Card.Root>
				<Card.Header><Card.Title>{section.title}</Card.Title></Card.Header>
				<Card.Content>
					<dl class="divide-y">
						{#each section.rows as [label, value] (label)}
							<div class="flex justify-between gap-4 py-3 text-sm">
								<dt class="text-muted-foreground">{label}</dt>
								<dd class="text-right font-medium tabular-nums">{value ?? "Unknown"}</dd>
							</div>
						{/each}
					</dl>
				</Card.Content>
			</Card.Root>
		{/each}
	</div>
	<p class="text-sm text-muted-foreground">Email status reflects the latest delivery attempt or an active quota pause. Storage counts registered files. Unknown means no reading is available.</p>
</div>
