<script lang="ts">
	import { untrack } from "svelte";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	import { dayLabel, timeStatusLabel } from "./helpers.ts";
	import type { StudentWarWeekReady, WarActionData } from "./types.ts";

	interface Props {
		form: WarActionData | undefined;
		saveBusy?: boolean;
		values: Record<string, string>;
		week: StudentWarWeekReady;
	}

	let {
		form,
		saveBusy = $bindable(false),
		values = $bindable({}),
		week,
	}: Props = $props();

	const workedDays = $derived(week.days.filter((day) => day.worked));
	const saved = $derived(form?.saved);

	const statusOptions = [
		{ label: "Not set", value: "" },
		{ label: "Worked", value: "worked" },
		{ label: "Absent", value: "absent" },
		{ label: "No duty", value: "no_duty" },
		{ label: "Day off", value: "day_off" },
		{ label: "Nonworking holiday", value: "holiday" },
	];

	const initialStatuses = (current: StudentWarWeekReady) =>
		Object.fromEntries(
			current.days.map((day) => [day.date, day.dayStatus ?? ""])
		);

	let statusValues = $state<Record<string, string>>(
		untrack(() => initialStatuses(week))
	);

	let lastStatusKey = $state(
		untrack(
			() =>
				`${week.weekStart}|${week.status}|${week.days
					.map((day) => `${day.date}:${day.dayStatus ?? ""}`)
					.join(",")}`
		)
	);

	const statusKey = $derived(
		`${week.weekStart}|${week.status}|${week.days
			.map((day) => `${day.date}:${day.dayStatus ?? ""}`)
			.join(",")}`
	);

	$effect(() => {
		if (statusKey !== lastStatusKey) {
			lastStatusKey = statusKey;
			statusValues = initialStatuses(week);
		}
	});

	const saveError = $derived(
		form?.intent === "save" && form.error !== undefined ? form.error : undefined
	);

	const saveLabel = $derived(
		week.status === "draft" || week.status === "none"
			? "Save draft"
			: "Save changes"
	);

	const saveBusyLabel = $derived(
		week.status === "draft" || week.status === "none"
			? "Saving draft…"
			: "Saving changes…"
	);

	const fieldErrorFor = (date: string) =>
		form?.fieldErrors?.[`accomplishment_${date}`];
</script>

<Card.Root>
	<Card.Header>
		<div class="min-w-0">
			<Card.Title class="text-lg">Daily accomplishments</Card.Title>
			<Card.Description>
				{#if week.editable}
					Write what you completed for each worked day. Drafts can stay incomplete. Every
					worked day needs meaningful accomplishments before you submit.
				{:else}
					This report is read-only. Your adviser reviews the signed copy; returned weeks reopen
					for corrections.
				{/if}
			</Card.Description>
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if !week.editable}
			{#if workedDays.length === 0}
				<p class="text-sm text-muted-foreground">
					No time records fall in this week, so the report has no worked days.
				</p>
			{:else}
				<ul class="flex flex-col gap-4">
					{#each workedDays as day (day.date)}
						<li class="flex flex-col gap-1 border-b border-border pb-4 last:border-b-0 last:pb-0">
							<h3 class="text-sm font-semibold text-foreground">
								{dayLabel(day.date)}
							</h3>
							{#if day.accomplishment.trim().length > 0}
								<p class="text-sm whitespace-pre-wrap text-foreground">
									{day.accomplishment}
								</p>
							{:else}
								<p class="text-sm text-muted-foreground">
									No accomplishments recorded for this day.
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{:else}
			{#if saved}
				<Alert.Root
					class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
				>
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>{saved.title}</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>{saved.text}</p>
						{#if saved.changes.length > 0}
							<ul class="list-disc ps-4">
								{#each saved.changes as change (change)}
									<li>{change}</li>
								{/each}
							</ul>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if saveError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Report not saved</Alert.Title>
					<Alert.Description>{saveError}</Alert.Description>
				</Alert.Root>
			{/if}

			<form
				id="war-save-form"
				novalidate
				method="POST"
				action="?/save"
				class="flex flex-col gap-5"
				use:enhance={() => {
					saveBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						saveBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<input type="hidden" name="weekStart" value={week.weekStart} />

				{#if workedDays.length === 0}
					<p
						class="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground"
					>
						No time records for this week yet. Record attendance in
						<a class="underline underline-offset-2" href={resolve(toAppPath(`/student/time-records?week=${week.weekStart}`))}>
							Time records
						</a>
						first. You can still save an empty draft.
					</p>
				{:else}
					<div class="flex flex-col gap-5">
						{#each workedDays as day (day.date)}
							{@const error = fieldErrorFor(day.date)}
							{@const textareaId = `accomplishment-${day.date}`}
							{@const helpId = `accomplishment-help-${day.date}`}
							<Field.Field data-invalid={error !== undefined}>
								<Field.FieldLabel for={textareaId}>
									Accomplishments for {dayLabel(day.date)}
								</Field.FieldLabel>
								<Textarea
									id={textareaId}
									name={`accomplishment_${day.date}`}
									bind:value={values[day.date]}
									rows={4}
									maxlength={2000}
									placeholder="Describe the tasks you completed, outputs produced, and what you learned."
									aria-invalid={error !== undefined}
									aria-describedby={helpId}
								/>
								<Field.FieldDescription id={helpId}>
									{formatStudentDate(day.date)} · {day.netMinutes} net min from time records
									({day.statuses.map((status) => timeStatusLabel(status)).join(", ")}).
								</Field.FieldDescription>
								{#if error}
									<Field.FieldError>{error}</Field.FieldError>
								{/if}
							</Field.Field>
						{/each}
					</div>
				{/if}

				<fieldset class="flex flex-col gap-3 rounded-lg border border-border p-4">
					<legend class="px-1 text-sm font-semibold text-foreground">
						Daily attendance markers
					</legend>
					<p class="text-xs text-muted-foreground">
						Each full week needs one day off, no-duty day or nonworking holiday. Blank and Absent days do not
						qualify. Partial first and last weeks skip this rule.
					</p>
					<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{#each week.days as day (day.date)}
							{@const selectId = `day-status-${day.date}`}
							<Field.Field>
								<Field.FieldLabel for={selectId}>{dayLabel(day.date)} (optional)</Field.FieldLabel>
								<NativeSelect.Root
									id={selectId}
									name={`status_${day.date}`}
									aria-invalid={Boolean(form?.fieldErrors?.[`status_${day.date}`])}
									bind:value={statusValues[day.date]}
								>
									{#each statusOptions as option (option.value)}
										<NativeSelect.Option value={option.value}>
											{option.label}
										</NativeSelect.Option>
									{/each}
								</NativeSelect.Root>
                {#if form?.fieldErrors?.[`status_${day.date}`]}
                  <p class="text-sm text-destructive">{form.fieldErrors[`status_${day.date}`]}</p>
                {/if}
							</Field.Field>
						{/each}
					</div>
				</fieldset>

				<div class="flex flex-wrap items-center gap-2">
					<Button
						type="submit"
						class="min-h-11"
						disabled={saveBusy}
						aria-busy={saveBusy}
					>
						{#if saveBusy}
							<Spinner data-icon="inline-start" />
							{saveBusyLabel}
						{:else}
							<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
							{saveLabel}
						{/if}
					</Button>
					<span class="text-xs text-muted-foreground">
						Saving changes only the report draft. Journal entries and time records stay
						untouched.
					</span>
				</div>
			</form>
		{/if}
	</Card.Content>
</Card.Root>
