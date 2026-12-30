<script lang="ts">
	import type { ActionFeedback } from "#lib/feedback/action-toast-message.ts";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";

	interface Props {
		class?: string;
		flash: ActionFeedback | null | undefined;
	}

	let { class: className = "", flash }: Props = $props();

	let firedFlashKey = $state("");
	let dismissedFlashKey = $state("");

	const flashKey = $derived(flash ? JSON.stringify(flash) : "");
	const flashChanges = $derived(flash?.changes ?? []);

	const showChangesAlert = $derived(
		flash !== null &&
			flash !== undefined &&
			flashKey !== dismissedFlashKey &&
			flash.surface === "alert"
	);

	$effect(() => {
		if (!flash || flash.surface === "alert" || flashKey === firedFlashKey) {
			return;
		}

		firedFlashKey = flashKey;
		actionToast(flash);
	});
</script>

{#if showChangesAlert && flash}
	<div class={className}>
		<Alert.Root
			variant={flash.tone === "error" || flash.tone === "warning" ? "destructive" : "default"}
		>
			<Alert.Title>{flash.title ?? flash.text}</Alert.Title>
			<Alert.Description>
				<p>{flash.text}</p>
				{#if flashChanges.length > 0}
					{#if flashChanges.length === 1}
						<p>{flashChanges[0]}</p>
					{:else}
						<ul class="list-disc ps-4">
							{#each flashChanges as change (change)}
								<li>{change}</li>
							{/each}
						</ul>
					{/if}
				{/if}
			</Alert.Description>
			<Alert.Action>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onclick={() => {
						dismissedFlashKey = flashKey;
					}}
				>
					Dismiss
				</Button>
			</Alert.Action>
		</Alert.Root>
	</div>
{/if}
