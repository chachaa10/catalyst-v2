<script lang="ts">
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import FileTextIcon from "@hugeicons/core-free-icons/FileTextIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { DataRequestRow } from "@catalyst-v2/core/reporting";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Card from "#lib/components/ui/card/index.js";

	import RequestForm from "./request-form.svelte";
	import RequestList from "./request-list.svelte";
	import type { DataRequestActionData } from "./types.ts";

	interface Props {
		form: DataRequestActionData | undefined;
		requests: DataRequestRow[];
	}

	let { form, requests }: Props = $props();

	const saved = $derived(
		form?.intent === "submit" && form.error === undefined ? form.saved : undefined
	);
</script>

<div class="flex flex-col gap-6">
	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Privacy requests stay separate from support requests</Alert.Title>
		<Alert.Description class="text-foreground/80">
			Each privacy request gets a reference and waits in a restricted Admin queue. Your records
			stay unchanged until Admin decides the request. Only your own requests appear on this
			page.
		</Alert.Description>
	</Alert.Root>

	{#if saved}
		<Alert.Root
			class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
		>
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{saved.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">
				<p>{saved.text}</p>
				<p>
					Reference
					<span class="font-mono break-all">{saved.reference}</span>
				</p>
			</Alert.Description>
		</Alert.Root>
	{/if}

	<div class="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
		<Card.Root>
			<Card.Header>
				<div class="flex items-start gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={FileTextIcon} class="size-4" />
					</span>
					<div class="min-w-0">
						<Card.Title class="text-base">New data request</Card.Title>
						<Card.Description>
							Choose the privacy right and describe the data or change you request.
						</Card.Description>
					</div>
				</div>
			</Card.Header>
			<Card.Content>
				<RequestForm {form} />
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<div class="flex items-start gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={InboxIcon} class="size-4" />
					</span>
					<div class="min-w-0">
						<Card.Title class="text-base">Your data requests</Card.Title>
						<Card.Description>
							References, status, dates and decision reasons for your own requests.
						</Card.Description>
					</div>
				</div>
			</Card.Header>
			<Card.Content>
				<RequestList items={requests} />
			</Card.Content>
		</Card.Root>
	</div>
</div>
