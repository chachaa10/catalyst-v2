<script lang="ts">
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";
	import { mergeProps } from "bits-ui";
	import type { ComponentProps } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Popover from "#lib/components/ui/popover/index.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";

	interface Props {
		name: string;
		label: string;
		icon: IconSvgElement;
		type?: ComponentProps<typeof Input>["type"];
		value?: string;
		placeholder?: string;
		min?: ComponentProps<typeof Input>["min"];
		step?: ComponentProps<typeof Input>["step"];
		inputmode?: ComponentProps<typeof Input>["inputmode"];
		inputId?: string;
		ariaLabel?: string;
	}

	let {
		name,
		label,
		icon,
		type = "text",
		value = $bindable(""),
		placeholder,
		min,
		step,
		inputmode,
		inputId,
		ariaLabel,
	}: Props = $props();

	let popoverOpen = $state(false);
	let tooltipOpen = $state(false);

	const active = $derived(Boolean(value));
	const tooltipText = $derived(active ? `${label}: ${value}` : label);
	const resolvedInputId = $derived(inputId ?? name);
	const resolvedAriaLabel = $derived(ariaLabel ?? label);

	$effect(() => {
		if (popoverOpen) {
			tooltipOpen = false;
		}
	});
</script>

<input type="hidden" {name} {value} />
<Tooltip.Provider>
	<Popover.Root bind:open={popoverOpen}>
		<Tooltip.Root bind:open={tooltipOpen} disabled={popoverOpen}>
			<Popover.Trigger>
				{#snippet child({ props: popoverProps })}
					<Tooltip.Trigger>
						{#snippet child({ props: tooltipProps })}
							<Button
								{...mergeProps(popoverProps, tooltipProps)}
								type="button"
								variant={active ? "default" : "outline"}
								size="icon"
								class="h-9 w-9 shrink-0"
								tooltip={false}
								aria-label={tooltipText}
							>
								<HugeiconsIcon {icon} class="size-5" aria-hidden="true" />
							</Button>
						{/snippet}
					</Tooltip.Trigger>
				{/snippet}
			</Popover.Trigger>
			<Tooltip.Portal>
				<Tooltip.Content side="top">{tooltipText}</Tooltip.Content>
			</Tooltip.Portal>
			<Popover.Content
				align="start"
				side="bottom"
				portalProps={{ disabled: true }}
				class="w-64 max-w-[calc(100vw-2rem)]"
			>
				<div class="flex flex-col gap-2">
					<FieldLabel for={resolvedInputId}>{label} (optional)</FieldLabel>
					<Input
						id={resolvedInputId}
						{type}
						bind:value
						{placeholder}
						{min}
						{step}
						{inputmode}
						aria-label={resolvedAriaLabel}
						onkeydown={(event) => {
							if (event.key === "Enter") {
								event.preventDefault();
								popoverOpen = false;
								event.currentTarget.closest("form")?.requestSubmit();
							}
						}}
					/>
				</div>
			</Popover.Content>
		</Tooltip.Root>
	</Popover.Root>
</Tooltip.Provider>
