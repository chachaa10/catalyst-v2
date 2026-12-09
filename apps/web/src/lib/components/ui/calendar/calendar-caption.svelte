<script lang="ts">
	import { DateFormatter, getLocalTimeZone } from '@internationalized/date';
import type { DateValue } from '@internationalized/date';
	import { isFormatFunction } from "#lib/components/ui/date-format.js";
	import CalendarMonthSelect from "./calendar-month-select.svelte";
	import CalendarYearSelect from "./calendar-year-select.svelte";
	import type Calendar from "./calendar.svelte";
	import type { ComponentProps } from "svelte";

	let {
		captionLayout,
		months,
		monthFormat,
		years,
		yearFormat,
		month,
		locale,
		placeholder = $bindable(),
		monthIndex = 0,
	}: {
		captionLayout: ComponentProps<typeof Calendar>["captionLayout"];
		months: ComponentProps<typeof CalendarMonthSelect>["months"];
		monthFormat: ComponentProps<typeof CalendarMonthSelect>["monthFormat"];
		years: ComponentProps<typeof CalendarYearSelect>["years"];
		yearFormat: ComponentProps<typeof CalendarYearSelect>["yearFormat"];
		month: DateValue;
		placeholder: DateValue | undefined;
		locale: string;
		monthIndex: number;
	} = $props();

	const formatYear = (date: DateValue) => {
		const dateObj = date.toDate(getLocalTimeZone());

		if (isFormatFunction(yearFormat)) {
			return yearFormat(dateObj.getFullYear());
		}

		return new DateFormatter(locale, { year: yearFormat }).format(dateObj);
	};

	const formatMonth = (date: DateValue) => {
		const dateObj = date.toDate(getLocalTimeZone());

		if (isFormatFunction(monthFormat)) {
			return monthFormat(dateObj.getMonth() + 1);
		}

		return new DateFormatter(locale, { month: monthFormat }).format(dateObj);
	};

	const monthSelectProps = $derived.by(() => {
		const props: Pick<
			ComponentProps<typeof CalendarMonthSelect>,
			"locale" | "months" | "monthFormat"
		> = { locale };

		if (months !== undefined) {
			props.months = months;
		}

		if (monthFormat !== undefined) {
			props.monthFormat = monthFormat;
		}

		return props;
	});

	const yearSelectProps = $derived.by(() => {
		const props: Pick<
			ComponentProps<typeof CalendarYearSelect>,
			"years" | "yearFormat"
		> = {};

		if (years !== undefined) {
			props.years = years;
		}

		if (yearFormat !== undefined) {
			props.yearFormat = yearFormat;
		}

		return props;
	});
</script>

{#snippet MonthSelect()}
	<CalendarMonthSelect
		{...monthSelectProps}
		value={month.month}
		onchange={(next) => {
			if (!placeholder) return;
			placeholder = placeholder.set({ month: next }).subtract({ months: monthIndex });
		}}
	/>
{/snippet}

{#snippet YearSelect()}
	<CalendarYearSelect
		{...yearSelectProps}
		value={month.year}
		onchange={(next) => {
			if (!placeholder) return;
			placeholder = placeholder.set({ year: next });
		}}
	/>
{/snippet}

{#if captionLayout === "dropdown"}
	{@render MonthSelect()}
	{@render YearSelect()}
{:else if captionLayout === "dropdown-months"}
	{@render MonthSelect()}
	{#if placeholder}
		{formatYear(placeholder)}
	{/if}
{:else if captionLayout === "dropdown-years"}
	{#if placeholder}
		{formatMonth(placeholder)}
	{/if}
	{@render YearSelect()}
{:else}
	{formatMonth(month)} {formatYear(month)}
{/if}
