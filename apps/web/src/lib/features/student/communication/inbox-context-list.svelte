<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";

	import InboxContextForm from "./inbox-context-form.svelte";
	import type { InboxFilterState } from "./helpers.ts";
	import type { InboxContextData } from "./types.ts";

	interface Props {
		basePath?: string;
		contexts: InboxContextData[];
		filters: InboxFilterState;
	}

	let { basePath = "/student/inbox", contexts, filters }: Props = $props();
</script>

<section class="overflow-hidden rounded-xl border border-border bg-card">
	<div class="border-b border-border px-4 py-3">
		<h2 class="text-sm font-semibold text-foreground">Start a conversation</h2>
		<p class="mt-0.5 text-xs text-muted-foreground">
			Choose a record to message your adviser or school office.
		</p>
	</div>

	{#if contexts.length === 0}
		<div class="flex items-start gap-2.5 px-4 py-4 text-sm text-muted-foreground">
			<HugeiconsIcon icon={Message01Icon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>
				No records are ready for a conversation yet. General OJT questions belong in Help
				and requests.
			</span>
		</div>
	{:else}
		<ul class="flex flex-col divide-y divide-border">
			{#each contexts as context (`${context.subjectType}:${context.subjectSlug}`)}
				<li class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
					<div class="min-w-0">
						<p class="text-sm font-medium text-foreground">{context.label}</p>
						<p class="mt-0.5 text-xs text-muted-foreground">{context.contextLabel}</p>
					</div>
					<InboxContextForm {basePath} {context} {filters} />
				</li>
			{/each}
		</ul>
	{/if}
</section>