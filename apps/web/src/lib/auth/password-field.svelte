<script lang="ts">
	import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
	import ViewOffIcon from "@hugeicons/core-free-icons/ViewOffIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { Field, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import {
		InputGroup,
		InputGroupAddon,
		InputGroupButton,
		InputGroupInput,
	} from "#lib/components/ui/input-group/index.js";
	import type { Snippet } from "svelte";

	import PasswordRequirements from "./password-requirements.svelte";

	interface Props {
		autocomplete: "current-password" | "new-password" | "one-time-code";
		error?: string | undefined;
		hideLabel?: string;
		id: string;
		label: string;
		labelAction?: Snippet;
		maxlength?: number;
		minlength?: number;
		name: string;
		placeholder?: string;
		showLabel?: string;
		showRequirements?: boolean;
		value?: string;
	}

	let {
		autocomplete,
		error,
		hideLabel = "Hide password",
		id,
		label,
		labelAction,
		maxlength,
		minlength,
		name,
		placeholder,
		showLabel = "Show password",
		showRequirements = false,
		value = $bindable(""),
	}: Props = $props();

	let visible = $state(false);

	const errorId = $derived(`${id}-error`);
	const requirementsId = $derived(`${id}-requirements`);

	const describedBy = $derived(
		[
			error ? errorId : undefined,
			showRequirements ? requirementsId : undefined,
		]
			.filter(Boolean)
			.join(" ") || undefined
	);
</script>

<Field data-invalid={error ? true : undefined}>
	<div class="flex items-center justify-between gap-4">
		<FieldLabel for={id}>{label}</FieldLabel>
		{@render labelAction?.()}
	</div>
	<InputGroup class="h-10">
		<InputGroupInput
			{id}
			{name}
			type={visible ? "text" : "password"}
			{autocomplete}
			{placeholder}
			{minlength}
			{maxlength}
			required
			bind:value
			aria-invalid={error ? true : undefined}
			aria-describedby={describedBy}
			class="h-full text-base md:text-base"
		/>
		<InputGroupAddon align="inline-end">
			<InputGroupButton
				type="button"
				size="icon-sm"
				class="size-9 shrink-0"
				tooltip={visible ? hideLabel : showLabel}
				aria-label={visible ? hideLabel : showLabel}
				aria-pressed={visible}
				onclick={() => (visible = !visible)}
			>
				{#if visible}
					<HugeiconsIcon icon={ViewOffIcon} class="size-5" aria-hidden="true" />
				{:else}
					<HugeiconsIcon icon={ViewIcon} class="size-5" aria-hidden="true" />
				{/if}
			</InputGroupButton>
		</InputGroupAddon>
	</InputGroup>
	{#if showRequirements}
		<PasswordRequirements {value} id={requirementsId} />
	{/if}
	{#if error}
		<FieldError id={errorId}>{error}</FieldError>
	{/if}
</Field>
