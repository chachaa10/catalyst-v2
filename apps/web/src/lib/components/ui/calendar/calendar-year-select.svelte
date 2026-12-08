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
		years,
		yearFormat = "numeric",
		value,
		onchange,
	}: {
		class?: string;
		years?: number[];
		yearFormat?: Intl.DateTimeFormatOptions["year"] | ((year: number) => string);
		value: number;
		onchange?: (year: number) => void;
	} = $props();

	const yearLabel = (year: number) => {
		if (isFormatFunction(yearFormat)) {return yearFormat(year);}

		return new Intl.DateTimeFormat("en-US", { year: yearFormat, timeZone: "UTC" }).format(
			new Date(Date.UTC(year, 0, 1))
		);
	};

	
	const anchorYear = new Date().getFullYear();

	const yearItems = $derived(
		(years ?? Array.from({ length: 111 }, (_, index) => anchorYear - 100 + index)).map(
			(year) => ({ label: yearLabel(year), value: String(year) })
		)
	);
</script>

<Select
	type="single"
	items={yearItems}
	value={String(value)}
	onValueChange={(next) => onchange?.(Number(next))}
>
	<SelectTrigger
		aria-label="Select a year"
		class={cn(
			"data-[size=default]:h-(--cell-size) rounded-md px-2 text-sm font-medium shadow-xs [&>svg]:hidden",
			className
		)}
	>
		<SelectValue />
	</SelectTrigger>
	<SelectContent class="max-h-72 min-w-24">
		{#each yearItems as item (item.value)}
			<SelectItem class="py-1 pr-6 pl-2" label={item.label} value={item.value}>
				{item.label}
			</SelectItem>
		{/each}
	</SelectContent>
</Select>
