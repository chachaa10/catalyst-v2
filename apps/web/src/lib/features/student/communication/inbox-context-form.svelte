<script lang="ts">
	import { enhance } from "$app/forms";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";

	import type { InboxFilterState } from "./helpers.ts";
	import type { InboxContextData } from "./types.ts";

	interface Props {
		basePath?: string;
		context: InboxContextData;
		filters: InboxFilterState;
	}

	let { basePath = "/student/inbox", context, filters }: Props = $props();

	let busy = $state(false);
	const resuming = $derived(context.existingThreadSlug !== null);

	const idleLabel = $derived(
		resuming ? "Resume conversation" : "Start conversation"
	);
</script>

<form
	method="POST"
	action={`${basePath}?/start`}
	novalidate
	use:enhance={() => {
		busy = true;
		return ({ update }) => {
			busy = false;
			return update();
		};
	}}
>
	<input type="hidden" name="subjectType" value={context.subjectType} />
	<input type="hidden" name="subjectSlug" value={context.subjectSlug} />
	<input type="hidden" name="returnView" value={filters.view} />
	<input type="hidden" name="returnCategory" value={filters.category} />
	<input type="hidden" name="returnQuery" value={filters.q} />
	<Button
		type="submit"
		variant="outline"
		class="min-h-11 shrink-0"
		disabled={busy}
		aria-busy={busy}
	>
		{#if busy}
			<Spinner data-icon="inline-start" aria-label="Opening conversation" />
			{resuming ? "Opening…" : "Starting…"}
		{:else}
			<HugeiconsIcon
				icon={Message01Icon}
				data-icon="inline-start"
				aria-hidden="true"
			/>
			{idleLabel}
		{/if}
	</Button>
</form>
