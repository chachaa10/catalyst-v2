<script lang="ts">
	import { enhance } from "$app/forms";
	import { untrack } from "svelte";
	import { Option, Schema } from "effect";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { settle } from "#lib/settle.ts";

	import type { DiscoveryFacets } from "@catalyst-v2/core/internships";

	import CriteriaFields from "./criteria-fields.svelte";
	import type { SavedSearchListItem } from "./types.ts";
	import { criteriaSummary } from "./view.ts";

	const failureSchema = Schema.Struct({
		error: Schema.optional(Schema.String),
		fieldErrors: Schema.optional(Schema.Record(Schema.String, Schema.String)),
	});

	interface Props {
		facets: DiscoveryFacets | null;
		search: SavedSearchListItem;
	}

	let { facets, search }: Props = $props();

	let renameOpen = $state(false);
	let editOpen = $state(false);
	let deleteOpen = $state(false);

	let renameName = $state(untrack(() => search.name));
	let editName = $state(untrack(() => search.name));

	let renamePending = $state(false);
	let editPending = $state(false);
	let deletePending = $state(false);

	let renameError = $state("");
	let editError = $state("");
	let deleteError = $state("");

	let renameFieldErrors = $state<Record<string, string>>({});
	let editFieldErrors = $state<Record<string, string>>({});

	$effect(() => {
		const nextName = search.name;

		if (!renameOpen) {
			renameName = nextName;
		}

		if (!editOpen) {
			editName = nextName;
		}
	});

	const renameId = $props.id();
	const summary = $derived(criteriaSummary(search.criteria, facets));

	const liveCountLabel = $derived(
		search.liveCount === null
			? "Live count unavailable"
			: `${search.liveCount} live ${search.liveCount === 1 ? "match" : "matches"} right now`
	);
</script>

<article class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="min-w-0">
			<h3 class="text-[17px] leading-snug font-semibold text-foreground">
				{search.name}
			</h3>
			<p class="mt-1 text-sm text-muted-foreground">{liveCountLabel}</p>
		</div>
		<Badge variant={search.liveCount === 0 ? "outline" : "secondary"}>
			{search.liveCount === null
				? "Count unavailable"
				: search.liveCount === 0
					? "No current matches"
					: "Live search"}
		</Badge>
	</div>

	<p class="text-sm leading-6 text-muted-foreground">
		{summary.join(" · ")}
	</p>

	<div class="flex flex-wrap items-center gap-2">
		<Button href={search.rerunHref} size="sm" class="min-h-8">
			Rerun search
		</Button>

		<Dialog.Root bind:open={renameOpen}>
			<Dialog.Trigger>
				{#snippet child({ props })}
					<Button variant="outline" size="sm" class="min-h-8" {...props}>
						Rename
					</Button>
				{/snippet}
			</Dialog.Trigger>
			<Dialog.Content class="sm:max-w-md">
				<Dialog.Header>
					<Dialog.Title>Rename saved search</Dialog.Title>
					<Dialog.Description>
						Give “{search.name}” a new name. The stored filters stay the same.
					</Dialog.Description>
				</Dialog.Header>
				<form
					method="POST"
					action="?/renameSavedSearch"
					novalidate
					class="flex flex-col gap-4"
					use:enhance={() => {
						renamePending = true;
						renameError = "";
						renameFieldErrors = {};
						return async ({ result, update }) => {
							if (result.type === "failure") {
								const data = Option.getOrNull(
									Schema.decodeUnknownOption(failureSchema)(result.data)
								);
								renameError =
									data?.error ?? "Could not rename the saved search. Try again.";
								renameFieldErrors = data?.fieldErrors ?? {};
								renamePending = false;
								return;
							}

							const outcome = await settle(() => update({ reset: false }));
							renamePending = false;

							if (!outcome.ok) {
								throw outcome.error;
							}

							renameOpen = false;
						};
					}}
				>
					<input type="hidden" name="savedSearch" value={search.key} />
					<Field.Field>
						<Field.FieldLabel for={`${renameId}-rename`}>Search name</Field.FieldLabel>
						<Input
							id={`${renameId}-rename`}
							name="name"
							bind:value={renameName}
							maxlength={100}
							aria-invalid={renameFieldErrors["name"] ? "true" : undefined}
						/>
						{#if renameFieldErrors["name"]}
							<Field.FieldError>{renameFieldErrors["name"]}</Field.FieldError>
						{/if}
					</Field.Field>

					{#if renameError}
						<p
							class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
							role="alert"
						>
							{renameError}
						</p>
					{/if}

					<Dialog.Footer>
						<Button type="button" variant="outline" onclick={() => (renameOpen = false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={renamePending} aria-busy={renamePending}>
							{renamePending ? "Renaming…" : "Rename saved search"}
						</Button>
					</Dialog.Footer>
				</form>
			</Dialog.Content>
		</Dialog.Root>

		<Dialog.Root bind:open={editOpen}>
			<Dialog.Trigger>
				{#snippet child({ props })}
					<Button variant="outline" size="sm" class="min-h-8" {...props}>
						Update filters
					</Button>
				{/snippet}
			</Dialog.Trigger>
			<Dialog.Content class="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
				<Dialog.Header>
					<Dialog.Title>Update saved search</Dialog.Title>
					<Dialog.Description>
						Change the stored filters for “{search.name}”. Results are always fetched live.
					</Dialog.Description>
				</Dialog.Header>
				<form
					method="POST"
					action="?/updateSavedSearch"
					novalidate
					class="flex flex-col gap-4"
					use:enhance={() => {
						editPending = true;
						editError = "";
						editFieldErrors = {};
						return async ({ result, update }) => {
							if (result.type === "failure") {
								const data = Option.getOrNull(
									Schema.decodeUnknownOption(failureSchema)(result.data)
								);
								editError =
									data?.error ?? "Could not update the saved search. Try again.";
								editFieldErrors = data?.fieldErrors ?? {};
								editPending = false;
								return;
							}

							const outcome = await settle(() => update({ reset: false }));
							editPending = false;

							if (!outcome.ok) {
								throw outcome.error;
							}

							editOpen = false;
						};
					}}
				>
					<input type="hidden" name="savedSearch" value={search.key} />
					<input type="hidden" name="q" value={search.criteria.q} />
					<input type="hidden" name="location" value={search.criteria.location} />
					<input type="hidden" name="tab" value={search.criteria.tab} />

					<Field.Field>
						<Field.FieldLabel for={`${renameId}-edit-name`}>Search name</Field.FieldLabel>
						<Input
							id={`${renameId}-edit-name`}
							name="name"
							bind:value={editName}
							maxlength={100}
							aria-invalid={editFieldErrors["name"] ? "true" : undefined}
						/>
						{#if editFieldErrors["name"]}
							<Field.FieldError>{editFieldErrors["name"]}</Field.FieldError>
						{/if}
					</Field.Field>

					{#key `${search.key}:${editOpen}:${JSON.stringify(search.criteria)}`}
						<CriteriaFields
							criteria={search.criteria}
							{facets}
							idPrefix={`saved-${search.key}`}
							includeSort
						/>
					{/key}

					{#if editError}
						<p
							class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
							role="alert"
						>
							{editError}
						</p>
					{/if}

					<Dialog.Footer>
						<Button type="button" variant="outline" onclick={() => (editOpen = false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={editPending} aria-busy={editPending}>
							{editPending ? "Updating saved search…" : "Update saved search"}
						</Button>
					</Dialog.Footer>
				</form>
			</Dialog.Content>
		</Dialog.Root>

		<AlertDialog.Root bind:open={deleteOpen}>
			<AlertDialog.Trigger>
				{#snippet child({ props })}
					<Button variant="destructive" size="sm" class="min-h-8" {...props}>
						Delete
					</Button>
				{/snippet}
			</AlertDialog.Trigger>
			<AlertDialog.Content class="sm:max-w-md">
				<AlertDialog.Header>
					<AlertDialog.Title>Delete saved search</AlertDialog.Title>
					<AlertDialog.Description>
						Delete “{search.name}”? The stored filters are removed permanently. Current postings stay unchanged.
					</AlertDialog.Description>
				</AlertDialog.Header>

				<form
					method="POST"
					action="?/deleteSavedSearch"
					novalidate
					class="flex flex-col gap-3"
					use:enhance={() => {
						deletePending = true;
						deleteError = "";
						return async ({ result, update }) => {
							if (result.type === "failure") {
									const data = Option.getOrNull(
									Schema.decodeUnknownOption(failureSchema)(result.data)
								);
								deleteError =
									data?.error ?? "Could not delete the saved search. Try again.";
								deletePending = false;
								return;
							}

							const outcome = await settle(() => update({ reset: false }));
							deletePending = false;

							if (!outcome.ok) {
								throw outcome.error;
							}

							deleteOpen = false;
						};
					}}
				>
					<input type="hidden" name="savedSearch" value={search.key} />

					{#if deleteError}
						<p
							class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
							role="alert"
						>
							{deleteError}
						</p>
					{/if}

					<AlertDialog.Footer>
						<AlertDialog.Cancel type="button">Cancel</AlertDialog.Cancel>
						<Button
							type="submit"
							variant="destructive"
							disabled={deletePending}
							aria-busy={deletePending}
						>
							{deletePending ? "Deleting saved search…" : "Delete saved search"}
						</Button>
					</AlertDialog.Footer>
				</form>
			</AlertDialog.Content>
		</AlertDialog.Root>
	</div>
</article>
