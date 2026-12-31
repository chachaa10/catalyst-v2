<script lang="ts">
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";

	interface Props {
		error?: string | undefined;
		hint?: string | undefined;
		label: string;
		optional?: boolean;
	}

	let { error, hint, label, optional = false }: Props = $props();
</script>

<FormField {error} {hint} {label} {optional}>
	{#snippet children({ ariaInvalid, describedBy, id })}
		<Input
			{id}
			name="displayName"
			aria-invalid={ariaInvalid}
			aria-describedby={describedBy}
		/>
	{/snippet}
</FormField>
