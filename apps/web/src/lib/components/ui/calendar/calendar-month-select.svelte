<script lang="ts">
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectTrigger,
		SelectValue,
	} from "#lib/components/ui/select/index.js";
	import { cn } from "#lib/utils.js";
	import { isFormatFunction } from "#lib/components/ui/date-format.js";

	let {
		class: className,
		months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
		monthFormat = "long",
		locale = "en-US",
		value,
		onchange,
	}: {
		class?: string;
		months?: number[];
		monthFormat?: Intl.DateTimeFormatOptions["month"] | ((month: number) => string);
		locale?: string;
		value: number;
		onchange?: (month: number) => void;
	} = $props();

	const monthLabel = (month: number) => {
		if (isFormatFunction(monthFormat)) {return monthFormat(month);}

		return new Intl.DateTimeFormat(locale, { month: monthFormat, timeZone: "UTC" }).format(
			new Date(Date.UTC(2020, month - 1, 15))
		);
	};

	const items = $derived(
		months.map((month) => ({ label: monthLabel(month), value: String(month) }))
	);
</script>

<Select
	type="single"
	items={items}
	value={String(value)}
	onValueChange={(next) => onchange?.(Number(next))}
>
	<SelectTrigger
		aria-label="Select a month"
		class={cn(
			"data-[size=default]:h-(--cell-size) rounded-md px-2 text-sm font-medium shadow-xs [&>svg]:hidden",
			className
		)}
	>
		<SelectValue />
	</SelectTrigger>
	<SelectContent class="min-w-24">
		{#each items as item (item.value)}
			<SelectItem class="py-1 pr-6 pl-2" label={item.label} value={item.value}>
				{item.label}
			</SelectItem>
		{/each}
	</SelectContent>
</Select>
