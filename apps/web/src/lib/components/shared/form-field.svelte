<script lang="ts">
	import { Field, FieldDescription, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import type { Snippet } from "svelte";

	export interface FormFieldControl {
		ariaInvalid: true | undefined;
		describedBy: string | undefined;
		id: string;
		invalid: boolean;
	}

	interface Props {
		class?: string | undefined;
		error?: string | undefined;
		hint?: string | undefined;
		id?: string | undefined;
		label: string;
		optional?: boolean | undefined;
		children: Snippet<[FormFieldControl]>;
	}

	let {
		class: className,
		error,
		hint,
		id,
		label,
		optional = false,
		children,
	}: Props = $props();

	const autoId = $props.id();
	const fieldId = $derived(id ?? autoId);
	const hintId = $derived(`${fieldId}-hint`);
	const errorId = $derived(`${fieldId}-error`);
	const invalid = $derived(error !== undefined && error !== "");

	const describedBy = $derived(
		[hint ? hintId : null, invalid ? errorId : null].filter(Boolean).join(" ") ||
			undefined
	);

	const ariaInvalid = $derived(invalid ? true : undefined);
</script>

<Field data-invalid={invalid} class={className}>
	<FieldLabel for={fieldId}>{label}{optional ? " (optional)" : ""}</FieldLabel>
	{@render children({ ariaInvalid, describedBy, id: fieldId, invalid })}
	{#if hint}
		<FieldDescription id={hintId}>{hint}</FieldDescription>
	{/if}
	{#if invalid}
		<FieldError id={errorId}>{error}</FieldError>
	{/if}
</Field>
