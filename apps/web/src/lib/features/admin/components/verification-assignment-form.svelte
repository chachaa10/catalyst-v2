<script lang="ts">
	import { enhance } from "$app/forms";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { settle } from "#lib/settle.ts";

	interface Auditor {
		id: string;
		name: string;
	}

	interface Props {
		auditors: readonly Auditor[];
		companyName: string;
		reference: string;
	}

	let { auditors, companyName, reference }: Props = $props();

	let selected = $state("");
	let busy = $state(false);
	let error = $state("");
	const selectId = $props.id();

	const items = $derived(
		auditors.map((auditor) => ({ label: auditor.name, value: auditor.id }))
	);
</script>

<form
	novalidate
	method="POST"
	action="?/reassignRequest"
	class="flex flex-col gap-2"
	use:enhance={() => {
		busy = true;
		error = "";

		return async ({ update }) => {
			const outcome = await settle(() => update());
			busy = false;

			if (!outcome.ok) {
				error = "Could not reassign this request. Try again.";
			}
		};
	}}
>
	<input type="hidden" name="reference" value={reference} />
	<div class="flex flex-wrap items-end gap-3">
		<FormField id={selectId} label={`New Company Auditor for ${companyName}`}>
			{#snippet children({ ariaInvalid, describedBy, id })}
				<Select.Root
					type="single"
					name="company_manager_id"
					required
					bind:value={selected}
					{items}
				>
					<Select.Trigger
						{id}
						aria-label={`New Company Auditor for ${companyName}`}
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					>
						<Select.Value placeholder="Choose a Company Auditor" />
					</Select.Trigger>
					<Select.Content>
						{#each auditors as auditor (auditor.id)}
							<Select.Item value={auditor.id}>{auditor.name}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			{/snippet}
		</FormField>
		<Button type="submit" variant="outline" disabled={busy} aria-busy={busy}>
			{busy ? "Reassigning…" : "Reassign request"}
		</Button>
	</div>
	{#if error}
		<p role="alert" class="text-sm text-state-danger-ink">{error}</p>
	{/if}
</form>
