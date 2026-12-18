<script lang="ts">
	import { passwordRequirements } from "@catalyst-v2/auth/password-policy";
	import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
	import Tick01Icon from "@hugeicons/core-free-icons/Tick01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	interface Props {
		id?: string;
		value: string;
	}

	let { id, value }: Props = $props();

	const requirements = $derived(passwordRequirements(value));
</script>

<ul {id} aria-label="Password requirements" class="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5">
	{#each requirements as requirement (requirement.id)}
		<li
			class="flex items-center gap-1.5 {requirement.met
				? 'font-medium text-state-success-ink'
				: 'text-muted-foreground'}"
		>
			{#if requirement.met}
				<HugeiconsIcon icon={Tick01Icon} class="size-4 shrink-0" aria-hidden="true" />
			{:else}
				<HugeiconsIcon icon={Cancel01Icon} class="size-4 shrink-0" aria-hidden="true" />
			{/if}
			<span>{requirement.label}</span>
		</li>
	{/each}
</ul>
