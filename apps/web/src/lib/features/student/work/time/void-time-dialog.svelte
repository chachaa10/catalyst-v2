<script lang="ts">
	import { enhance } from "$app/forms";
	import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";

	interface Props {
		date: string;
		dateLabel: string;
		slug: string;
		triggerLabel: string;
		voidError?: string | undefined;
		week: string;
	}

	let { date, dateLabel, slug, triggerLabel, voidError, week }: Props = $props();

	let open = $state(false);
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button type="button" variant="destructive" class="min-h-11" {...props}>
				<HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" aria-hidden="true" />
				{triggerLabel}
			</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="w-full max-w-md rounded-[14px] border border-border bg-card p-5 text-card-foreground shadow-lg"
	>
		<Dialog.Header>
			<Dialog.Title class="text-base font-semibold">Discard time record?</Dialog.Title>
			<Dialog.Description class="text-sm text-muted-foreground">
				Discard the time record for {dateLabel}? The record status becomes voided and it leaves
				your weekly grid. This cannot be undone.
			</Dialog.Description>
		</Dialog.Header>
		{#if voidError}
			<p
				class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm font-medium text-state-danger-ink"
				role="alert"
			>
				{voidError}
			</p>
		{/if}
		<form
			novalidate
			method="POST"
			action={`?week=${encodeURIComponent(week)}&date=${encodeURIComponent(date)}&/void`}
			class="flex flex-col gap-4"
			use:enhance={() => {
				busy = true;
				return ({ result, update }) => {
					busy = false;

					if (result.type !== "failure") {
						open = false;
					}

					return update();
				};
			}}
		>
			<input type="hidden" name="slug" value={slug} />
			<input type="hidden" name="date" value={date} />
			<input type="hidden" name="week" value={week} />
			<div class="flex flex-wrap justify-end gap-2">
				<Dialog.Close>
					{#snippet child({ props })}
						<Button type="button" variant="outline" class="min-h-11" {...props}>
							Cancel
						</Button>
					{/snippet}
				</Dialog.Close>
				<Button
					type="submit"
					variant="destructive"
					class="min-h-11"
					disabled={busy}
					aria-busy={busy}
				>
					{busy ? "Discarding…" : "Discard record"}
				</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>
