<script lang="ts">
	import { enhance } from "$app/forms";
	import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { settle } from "#lib/settle.ts";

	import { requestFiltersQuery } from "./helpers.ts";
	import type { RequestFilters } from "./helpers.ts";

	interface Props {
		error?: string | undefined;
		filters: RequestFilters;
		office: string;
		subjectLabel: string;
	}

	let { error, filters, office, subjectLabel }: Props = $props();

	let open = $state(false);
	let busy = $state(false);

	const withdrawAction = $derived.by(() => {
		const text = requestFiltersQuery(filters);

		return text.length > 0 ? `?/withdraw&${text}` : "?/withdraw";
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button type="button" variant="destructive" class="min-h-11" {...props}>
				<HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start" aria-hidden="true" />
				Withdraw request
			</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="w-full max-w-md rounded-[14px] border border-border bg-card p-5 text-card-foreground shadow-lg"
	>
		<Dialog.Header>
			<Dialog.Title class="text-base font-semibold">Withdraw this request?</Dialog.Title>
			<Dialog.Description class="text-sm text-muted-foreground">
				Withdraw the {subjectLabel}? The request becomes cancelled, {office} stops reviewing
				it, and you cannot reopen the same request. You can submit a new request later.
			</Dialog.Description>
		</Dialog.Header>
		{#if error}
			<p
				class="mt-3 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm font-medium text-state-danger-ink"
				role="alert"
			>
				{error}
			</p>
		{/if}
		<form
			novalidate
			method="POST"
			action={withdrawAction}
			class="mt-4 flex flex-wrap justify-end gap-2"
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					const outcome = await settle(() => update());
					busy = false;
					if (result.type !== "failure") {
						open = false;
					}
					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
		>
			<Dialog.Close>
				{#snippet child({ props })}
					<Button
						type="button"
						variant="outline"
						class="min-h-11"
						disabled={busy}
						{...props}
					>
						Keep request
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
				{#if busy}
					<Spinner data-icon="inline-start" aria-label="Withdrawing request" />
					Withdrawing request…
				{:else}
					Withdraw request
				{/if}
			</Button>
		</form>
	</Dialog.Content>
</Dialog.Root>
