<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import TemplateRow from "#lib/features/student/templates/template-row.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(
		loaded.result.kind === "ready" ? loaded.result.value : null
	);
</script>

<svelte:head>
	<title>Forms and templates · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Forms and templates"
		description="OJT templates assigned to your section course. Download the latest version or check a locked prerequisite."
	>
		<Button href="/student/requirements" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={FileCheckIcon} class="size-4" aria-hidden="true" />
			Open requirements
		</Button>
	</PageHeader>

	{#if loaded.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load forms and templates"
			description={loaded.result.message}
			href={loaded.retryHref}
			actionLabel="Try again"
		/>
	{:else if view}
		{#if view.templates.length === 0}
			<FeedbackState
				kind="empty"
				title="No templates available yet"
				description="Your section course does not have published OJT templates yet. Check your placement or explore internships while you wait."
			/>
			<div class="flex flex-wrap gap-2">
				<Button href="/student/placement" class="min-h-11">My placement</Button>
				<Button href="/student" variant="outline" class="min-h-11">Home</Button>
				<Button href="/student/requirements" variant="outline" class="min-h-11">
					Requirements
				</Button>
			</div>
		{:else}
			<section
				class="rounded-xl border border-border bg-card"
				aria-labelledby="ojt-templates-heading"
			>
				<div class="flex flex-wrap items-start justify-between gap-2 px-4 py-4 sm:px-5">
					<div>
						<h2
							id="ojt-templates-heading"
							class="text-lg font-semibold text-foreground"
						>
							OJT templates
						</h2>
						<p class="mt-0.5 text-sm text-muted-foreground">
							Current published version for each applicable OJT form.
						</p>
					</div>
					<span class="shrink-0 font-mono text-xs text-muted-foreground">
						{view.templates.length} templates
					</span>
				</div>
				<Separator />
				<ul class="divide-y divide-border">
					{#each view.templates as template (template.kind + ":" + (template.variant ?? "default"))}
						<TemplateRow {template} />
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</div>
