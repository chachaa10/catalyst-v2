<script lang="ts">
	import { enhance } from "$app/forms";
	import { untrack } from "svelte";

	import {
		actionErrorOf,
		actionFieldErrorsOf,
		isActionRecord
	} from "#lib/action-payload.ts";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { settle } from "#lib/settle.ts";

	import type { DiscoveryCriteria, SavedSearchView } from "@catalyst-v2/core/internships";

	import CriteriaHiddenInputs from "./criteria-hidden-inputs.svelte";

	interface Props {
		activeSavedSearch: SavedSearchView | null;
		criteria: DiscoveryCriteria;
		savedSearchParam: string | null;
	}

	let { activeSavedSearch, criteria, savedSearchParam }: Props = $props();

	const updating = $derived(
		savedSearchParam !== null && activeSavedSearch !== null
	);

	let open = $state(false);
	let name = $state(untrack(() => activeSavedSearch?.name ?? ""));
	let pending = $state(false);
	let error = $state("");
	let fieldErrors = $state<Record<string, string>>({});
	const inputId = $props.id();

	const triggerLabel = $derived(
		updating ? "Update saved search" : "Save this search"
	);

	const submitLabel = $derived.by(() => {
		if (pending) {
			return updating ? "Updating saved search…" : "Saving search…";
		}

		return updating ? "Update saved search" : "Save search";
	});

	$effect(() => {
		if (!open) {
			name = activeSavedSearch?.name ?? "";
			error = "";
			fieldErrors = {};
		}
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" class="min-h-8">
				{triggerLabel}
			</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{triggerLabel}</Dialog.Title>
			<Dialog.Description>
				{#if updating}
					Update “{activeSavedSearch?.name ?? "this saved search"}” with the current filters.
				{:else}
					Name this search so you can rerun these filters from Saved.
				{/if}
			</Dialog.Description>
		</Dialog.Header>

		<form
			method="POST"
			action={updating ? "?/updateSearch" : "?/saveSearch"}
			novalidate
			class="flex flex-col gap-4"
			use:enhance={() => {
				pending = true;
				error = "";
				fieldErrors = {};
				return async ({ result, update }) => {
					if (result.type === "failure") {
						const payload = isActionRecord(result.data)
							? result.data
							: undefined;

						error =
							actionErrorOf(payload) ??
							"Could not save the search. Try again.";
						fieldErrors = actionFieldErrorsOf(payload);
						pending = false;
						return;
					}

					const outcome = await settle(() => update({ reset: false }));
					pending = false;

					if (!outcome.ok) {
						throw outcome.error;
					}

					open = false;
				};
			}}
		>
			<CriteriaHiddenInputs {criteria} />
			{#if updating && savedSearchParam}
				<input type="hidden" name="savedSearch" value={savedSearchParam} />
			{/if}

			<Field.Field>
				<Field.FieldLabel for={`${inputId}-name`}>Search name</Field.FieldLabel>
				<Input
					id={`${inputId}-name`}
					name="name"
					bind:value={name}
					maxlength={100}
					placeholder="Name this search"
					aria-invalid={fieldErrors["name"] ? "true" : undefined}
				/>
				{#if fieldErrors["name"]}
					<Field.FieldError>{fieldErrors["name"]}</Field.FieldError>
				{/if}
			</Field.Field>

			{#if error}
				<p
					class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
					role="alert"
				>
					{error}
				</p>
			{/if}

			<Dialog.Footer>
				<Button type="button" variant="outline" onclick={() => (open = false)}>
					Cancel
				</Button>
				<Button type="submit" disabled={pending} aria-busy={pending}>
					{submitLabel}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
