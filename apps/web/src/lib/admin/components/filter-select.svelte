<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";

	import * as Select from "#lib/components/ui/select/index.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";

	interface Option {
		value: string;
		label: string;
	}

	interface Props {
		name: string;
		label: string;
		icon: IconSvgElement;
		options: readonly Option[];
		value?: string;
		triggerId?: string;
		defaultValue?: string;
	}

	let { name, label, icon, options, value = $bindable(""), triggerId, defaultValue = "" }: Props = $props();

	let triggerRef = $state<HTMLButtonElement | null>(null);
	let selectOpen = $state(false);
	let tooltipOpen = $state(false);

	const active = $derived(value !== defaultValue);
	const currentLabel = $derived(options.find((option) => option.value === value)?.label);
	const ariaLabel = $derived(active ? `${label}: ${currentLabel ?? value}` : label);

	const handleValueChange = (nextValue: string) => {
		const form = triggerRef?.closest("form");
		const hiddenInput = form?.querySelector<HTMLInputElement>(`input[name="${name}"]`);

		if (hiddenInput) {
			hiddenInput.value = nextValue;
		}

		form?.requestSubmit();
	};

	const handleOpenChange = (open: boolean) => {
		if (open) {
			tooltipOpen = false;
		}
	};
</script>

<Tooltip.Provider>
	<Select.Root
		type="single"
		{name}
		items={[...options]}
		bind:value
		bind:open={selectOpen}
		onValueChange={handleValueChange}
		onOpenChange={handleOpenChange}
	>
		<Tooltip.Root bind:open={tooltipOpen} disabled={selectOpen}>
			<Tooltip.Trigger>
				{#snippet child({ props })}
					<Select.Trigger
						{...props}
						{...(triggerId ? { id: triggerId } : {})}
						bind:ref={triggerRef}
						aria-label={ariaLabel}
						class="h-9 w-9 shrink-0 justify-center p-0 [&>svg:last-child]:hidden {active
							? 'bg-primary text-primary-foreground hover:bg-primary/90'
							: ''}"
					>
						<HugeiconsIcon {icon} class="size-5" aria-hidden="true" />
					</Select.Trigger>
				{/snippet}
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Content side="top">{ariaLabel}</Tooltip.Content>
			</Tooltip.Portal>
			<Select.Content>
				{#each options as option (option.value)}
					<Select.Item value={option.value}>{option.label}</Select.Item>
				{/each}
			</Select.Content>
		</Tooltip.Root>
	</Select.Root>
</Tooltip.Provider>
