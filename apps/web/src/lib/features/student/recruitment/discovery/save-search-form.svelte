<script lang="ts">
	import { enhance } from "$app/forms";
	import { untrack } from "svelte";
	import { Option, Schema } from "effect";

	import { Button } from "#lib/components/ui/button/index.js";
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

	const failureSchema = Schema.Struct({
		error: Schema.optional(Schema.String),
		fieldErrors: Schema.optional(Schema.Record(Schema.String, Schema.String))
	});

	let { activeSavedSearch, criteria, savedSearchParam }: Props = $props();

	const updating = $derived(
		savedSearchParam !== null && activeSavedSearch !== null
	);

	let name = $state(untrack(() => activeSavedSearch?.name ?? ""));
	let pending = $state(false);
	let error = $state("");
	let fieldErrors = $state<Record<string, string>>({});
	const inputId = $props.id();

	const submitLabel = $derived.by(() => {
		if (pending) {
			return updating ? "Updating saved search…" : "Saving search…";
		}

		return updating ? "Update saved search" : "Save this search";
	});
</script>

<form
	method="POST"
	action={updating ? "?/updateSearch" : "?/saveSearch"}
	novalidate
	class="flex flex-wrap items-end gap-3"
	use:enhance={() => {
		pending = true;
		error = "";
		fieldErrors = {};
		return async ({ result, update }) => {
			if (result.type === "failure") {
				const data = Option.getOrNull(
					Schema.decodeUnknownOption(failureSchema)(result.data)
				);
				error = data?.error ?? "Could not save the search. Try again.";
				fieldErrors = data?.fieldErrors ?? {};
				pending = false;
				return;
			}

			const outcome = await settle(() => update({ reset: false }));
			pending = false;

			if (!outcome.ok) {
				throw outcome.error;
			}
		};
	}}
>
	<CriteriaHiddenInputs {criteria} />
	{#if updating && savedSearchParam}
		<input type="hidden" name="savedSearch" value={savedSearchParam} />
	{/if}

	<Field.Field class="min-w-52 flex-1 sm:max-w-xs">
		<Field.FieldLabel for={`${inputId}-name`}>Search name</Field.FieldLabel>
		<Input
			id={`${inputId}-name`}
			name="name"
			bind:value={name}
			maxlength={100}
			placeholder="Name this search"
			aria-invalid={fieldErrors["name"] ? "true" : undefined}
			class="h-10"
		/>
		{#if fieldErrors["name"]}
			<Field.FieldError>{fieldErrors["name"]}</Field.FieldError>
		{/if}
	</Field.Field>

	<Button type="submit" class="min-h-10 w-full sm:w-auto" disabled={pending} aria-busy={pending}>
		{submitLabel}
	</Button>

	{#if updating}
		<p class="w-full text-xs text-muted-foreground">
			Updates “{activeSavedSearch?.name ?? "this saved search"}” with the current filters. Changes apply when you choose Update saved search.
		</p>
	{/if}

	{#if error}
		<p
			class="w-full rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{error}
		</p>
	{/if}
</form>
