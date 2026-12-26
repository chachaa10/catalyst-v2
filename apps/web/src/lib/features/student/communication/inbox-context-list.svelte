<script lang="ts">
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Empty from "#lib/components/ui/empty/index.js";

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

<Card.Root class="min-w-0">
	<Card.Header>
		<Card.Title class="text-lg">Start from a record</Card.Title>
		<Card.Description>
			Conversations stay tied to an authorized record and its assigned staff
			reviewer. There is no open directory or unrestricted messaging.
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if contexts.length === 0}
			<Empty.Root class="border border-dashed">
				<Empty.Header>
					<Empty.Media variant="icon">
						<HugeiconsIcon icon={Message01Icon} aria-hidden="true" />
					</Empty.Media>
					<Empty.Title>No records are ready for a conversation</Empty.Title>
					<Empty.Description>
						A conversation starts when you have a record with an assigned
						adviser or staff reviewer. General OJT questions belong in Help and
						requests.
					</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{:else}
			<ul class="flex flex-col gap-3">
				{#each contexts as context (`${context.subjectType}:${context.subjectSlug}`)}
					<li
						class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
					>
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">{context.label}</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								{context.contextLabel}
							</p>
						</div>
						<InboxContextForm {basePath} {context} {filters} />
					</li>
				{/each}
			</ul>
			<Alert.Root>
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Record needed for every thread</Alert.Title>
				<Alert.Description>
					Each conversation rechecks record access on every read, send and
					download. Closed records stay read-only.
				</Alert.Description>
			</Alert.Root>
		{/if}
	</Card.Content>
</Card.Root>
