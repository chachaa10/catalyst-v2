<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import MinusIcon from "@hugeicons/core-free-icons/MinusIcon";
	import PlusIcon from "@hugeicons/core-free-icons/PlusIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import SendIcon from "@hugeicons/core-free-icons/SendIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import * as ToggleGroup from "#lib/components/ui/toggle-group/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import VoidTimeDialog from "./void-time-dialog.svelte";
	import {
		buildPreview,
		formatDateLong,
		formatMinutes,
		formatShortDay,
		isEditableStatus,
		lockedMessage,
		statusLabel,
		statusTone,
	} from "./helpers.ts";
	import type {
		TimeActionData,
		TimeRecordData,
		TimeWorkspaceReadyData,
	} from "./types.ts";

	interface Props {
		form: TimeActionData | undefined;
		workspace: TimeWorkspaceReadyData;
	}

	let { form, workspace }: Props = $props();

	interface IntervalRow {
		end: string;
		start: string;
	}

	const selectedDate = $derived(workspace.selectedDate);
	const selectedRecord = $derived(workspace.selectedRecord);

	const selectedDay = $derived(
		workspace.days.find((day) => day.date === selectedDate)
	);

	const selectionKey = (date: string, record: TimeRecordData | null) =>
		`${date}|${record?.slug ?? ""}|${record?.updatedAt ?? ""}|${record?.status ?? ""}`;

	let mode = $state<"intervals" | "simple">("simple");
	let startTime = $state(untrack(() => selectedRecord?.timeIn ?? ""));
	let endTime = $state(untrack(() => selectedRecord?.timeOut ?? ""));
	let breakMinutes = $state(untrack(() => String(selectedRecord?.breakMinutes ?? 0)));

	let intervals = $state<IntervalRow[]>(
		untrack(() => [
			{
				end: selectedRecord?.timeOut ?? "",
				start: selectedRecord?.timeIn ?? "",
			},
		])
	);

	let excessExplanation = $state("");
	let offScheduleExplanation = $state("");
	let prefillNote = $state("");
	let busySave = $state(false);
	let busySubmit = $state(false);
	let lastKey = $state(untrack(() => selectionKey(selectedDate, selectedRecord)));

	const currentKey = $derived(selectionKey(selectedDate, selectedRecord));

	$effect(() => {
		if (currentKey !== lastKey) {
			lastKey = currentKey;
			mode = "simple";
			startTime = selectedRecord?.timeIn ?? "";
			endTime = selectedRecord?.timeOut ?? "";
			breakMinutes = String(selectedRecord?.breakMinutes ?? 0);
			intervals = [
				{
					end: selectedRecord?.timeOut ?? "",
					start: selectedRecord?.timeIn ?? "",
				},
			];
			excessExplanation = "";
			offScheduleExplanation = "";
			prefillNote = "";
		}
	});

	const isLocked = $derived(
		selectedRecord !== null && !isEditableStatus(selectedRecord.status)
	);

	const canWrite = $derived(workspace.canEdit && !isLocked);

	const lockedReason = $derived(
		selectedRecord === null ? null : lockedMessage(selectedRecord.status)
	);

	const saveFailure = $derived(
		form !== undefined && form.intent === "save" ? form : undefined
	);

	const submitFailure = $derived(
		form !== undefined && form.intent === "submit" ? form : undefined
	);

	const fieldErrors = $derived(saveFailure?.fieldErrors ?? {});
	const workDateError = $derived(fieldErrors["workDate"]);
	const startError = $derived(fieldErrors["startTime"]);
	const endError = $derived(fieldErrors["endTime"]);
	const breakError = $derived(fieldErrors["breakMinutes"]);
	const intervalsError = $derived(fieldErrors["intervals"]);
	const excessError = $derived(fieldErrors["excessExplanation"]);
	const offScheduleError = $derived(fieldErrors["offScheduleExplanation"]);

	const savedBanner = $derived(
		form?.saved !== undefined && form.saved.workDate === selectedDate
			? form.saved
			: undefined
	);

	const submittedBanner = $derived(
		form?.submitted !== undefined && form.submitted.workDate === selectedDate
			? form.submitted
			: undefined
	);

	const voidError = $derived(
		form !== undefined && form.intent === "void" ? form.error : undefined
	);

	const scheduleText = $derived(
		workspace.placement.schedule?.trim() || "Monday to Friday"
	);

	const preview = $derived(
		buildPreview({
			breakMinutes,
			dailyLimitMinutes: workspace.dailyLimitMinutes,
			endTime,
			intervals,
			mode,
			scheduledWeekdays: workspace.scheduledWeekdays,
			startTime,
			workDate: selectedDate,
		})
	);

	const previewSummary = $derived.by(() => {
		if (preview.days.length === 0) {
			return null;
		}

		return preview.days
			.map(
				(day) =>
					`${formatShortDay(day.date)}: ${day.renderedMinutes} min (${formatMinutes(day.renderedMinutes)})`
			)
			.join(" · ");
	});

	const previewExcess = $derived(preview.days.some((day) => day.excessMinutes > 0));

	const hasOffSchedule = $derived(
		(selectedDay?.offSchedule ?? false) ||
			preview.days.some((day) => day.offSchedule)
	);

	const previousEntry = $derived(workspace.latestRecord);
	const usualSchedule = $derived(workspace.usualSchedule);

	const usualBreakMinutes = $derived(
		usualSchedule !== null &&
			previousEntry !== null &&
			previousEntry.timeIn === usualSchedule.startTime &&
			previousEntry.timeOut === usualSchedule.endTime
			? previousEntry.breakMinutes
			: 0
	);

	const copyButtonLabel = $derived(
		previousEntry === null
			? "Copy previous entry"
			: `Copy previous entry (${formatShortDay(previousEntry.workDate)})`
	);

	const addInterval = () => {
		if (intervals.length >= 6) {
			return;
		}

		intervals = [...intervals, { end: "", start: "" }];
	};

	const removeInterval = (index: number) => {
		if (intervals.length <= 1) {
			return;
		}

		intervals = intervals.filter((_, position) => position !== index);
	};

	const applyPrefill = (input: {
		breakMinutes: number;
		endTime: string;
		label: string;
		startTime: string;
	}) => {
		const { endTime: prefilledEnd, startTime: prefilledStart } = input;

		mode = "simple";
		startTime = prefilledStart;
		endTime = prefilledEnd;
		breakMinutes = String(input.breakMinutes);
		intervals = [{ end: prefilledEnd, start: prefilledStart }];
		prefillNote = `Prefilled from ${input.label}. Review the times, then save the draft.`;
	};
</script>

<Card.Root class="min-w-0">
	<Card.Header>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<Card.Title class="text-lg">Day editor</Card.Title>
				<Card.Description>{formatDateLong(selectedDate)}</Card.Description>
			</div>
			{#if selectedRecord !== null}
				<StatusBadge
					label={statusLabel(selectedRecord.status)}
					tone={statusTone(selectedRecord.status)}
				/>
			{/if}
		</div>
	</Card.Header>

	<Card.Content class="flex flex-col gap-5">
		{#if savedBanner}
			<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
				<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
				<Alert.Title>{savedBanner.title}</Alert.Title>
				<Alert.Description class="text-foreground/80">
					<p>{savedBanner.text}</p>
					{#if savedBanner.changes.length > 0}
						<ul class="list-disc ps-4">
							{#each savedBanner.changes as change (change)}
								<li>{change}</li>
							{/each}
						</ul>
					{/if}
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if submittedBanner}
			<Alert.Root class="border-state-info-ink/30 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={SendIcon} aria-hidden="true" />
				<Alert.Title>{submittedBanner.title}</Alert.Title>
				<Alert.Description class="text-foreground/80">{submittedBanner.text}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if saveFailure}
			<Alert.Root variant="destructive">
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>Time record not saved</Alert.Title>
				<Alert.Description>{saveFailure.error}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if submitFailure}
			<Alert.Root variant="destructive">
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>Time record not submitted</Alert.Title>
				<Alert.Description>{submitFailure.error}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if !workspace.canEdit && workspace.blockedReason}
			<Alert.Root class="border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink">
				<HugeiconsIcon icon={LockIcon} aria-hidden="true" />
				<Alert.Title>Time records are read-only</Alert.Title>
				<Alert.Description class="text-foreground/80">{workspace.blockedReason}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if selectedDay?.isFuture && workspace.canEdit}
			<Alert.Root class="border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink">
				<HugeiconsIcon icon={Clock01Icon} aria-hidden="true" />
				<Alert.Title>Future date</Alert.Title>
				<Alert.Description class="text-foreground/80">
					Attendance can be recorded only for today or earlier dates.
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if selectedRecord?.reviewReason}
			<Alert.Root
				variant={selectedRecord.status === "rejected" ? "destructive" : "default"}
				class={selectedRecord.status === "rejected"
					? ""
					: "border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink"}
			>
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>Adviser feedback</Alert.Title>
				<Alert.Description
					class={selectedRecord.status === "rejected" ? undefined : "text-foreground/80"}
					>{selectedRecord.reviewReason}</Alert.Description
				>
			</Alert.Root>
		{/if}

		{#if hasOffSchedule && canWrite}
			<Alert.Root class="border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Outside your approved schedule</Alert.Title>
				<Alert.Description class="text-foreground/80">
					This date falls outside your approved schedule ({scheduleText}). Add an off-schedule
					explanation below. The record is flagged for adviser review.
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if isLocked && selectedRecord !== null}
			<Alert.Root class="border-state-neutral-ink/30 bg-state-neutral-soft text-state-neutral-ink">
				<HugeiconsIcon icon={LockIcon} aria-hidden="true" />
				<Alert.Title>This record is locked</Alert.Title>
				<Alert.Description class="text-foreground/80">{lockedReason}</Alert.Description>
			</Alert.Root>
			<dl class="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Start time
					</dt>
					<dd class="mt-1 font-mono text-sm tabular-nums">{selectedRecord.timeIn}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						End time
					</dt>
					<dd class="mt-1 font-mono text-sm tabular-nums">{selectedRecord.timeOut}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Break
					</dt>
					<dd class="mt-1 font-mono text-sm tabular-nums">
						{selectedRecord.breakMinutes} min
					</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Rendered
					</dt>
					<dd class="mt-1 font-mono text-sm tabular-nums">
						{selectedRecord.renderedMinutes} min ({formatMinutes(selectedRecord.renderedMinutes)})
					</dd>
				</div>
				{#if selectedRecord.submittedAt}
					<div>
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Submitted
						</dt>
						<dd class="mt-1 text-sm">{formatStudentDateTime(selectedRecord.submittedAt)}</dd>
					</div>
				{/if}
				{#if selectedRecord.excessMinutes > 0}
					<div class="sm:col-span-2">
						<p class="text-sm font-medium text-state-warning-ink">
							{selectedRecord.excessMinutes} min of excess time is withheld until your adviser
							authorizes it.
						</p>
					</div>
				{/if}
			</dl>
		{:else if !workspace.canEdit}
			{#if selectedRecord !== null}
				<dl class="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
					<div>
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Start time
						</dt>
						<dd class="mt-1 font-mono text-sm tabular-nums">{selectedRecord.timeIn}</dd>
					</div>
					<div>
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							End time
						</dt>
						<dd class="mt-1 font-mono text-sm tabular-nums">{selectedRecord.timeOut}</dd>
					</div>
					<div>
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Rendered
						</dt>
						<dd class="mt-1 font-mono text-sm tabular-nums">
							{selectedRecord.renderedMinutes} min
						</dd>
					</div>
					<div>
						<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							Status
						</dt>
						<dd class="mt-1 text-sm">{statusLabel(selectedRecord.status)}</dd>
					</div>
				</dl>
			{:else}
				<p class="text-sm text-muted-foreground">No time record for this date.</p>
			{/if}
		{:else}
			{#if selectedRecord === null}
				<div class="flex flex-col gap-2 rounded-xl border border-border p-4">
					<p class="text-sm font-semibold">Start from a saved schedule</p>
					<p class="text-xs text-muted-foreground">
						Prefill only. Nothing is saved until you submit the form.
					</p>
					<div class="flex flex-wrap gap-2">
						{#if previousEntry !== null}
							<Button
								type="button"
								variant="outline"
								class="min-h-11"
								onclick={() =>
									applyPrefill({
										breakMinutes: previousEntry.breakMinutes,
										endTime: previousEntry.timeOut,
										label: `${formatShortDay(previousEntry.workDate)} entry`,
										startTime: previousEntry.timeIn,
									})}
							>
								<HugeiconsIcon icon={Copy01Icon} data-icon="inline-start" aria-hidden="true" />
								{copyButtonLabel}
							</Button>
						{:else}
							<Button type="button" variant="outline" class="min-h-11" disabled>
								<HugeiconsIcon icon={Copy01Icon} data-icon="inline-start" aria-hidden="true" />
								Copy previous entry
							</Button>
						{/if}
						{#if usualSchedule !== null}
							<Button
								type="button"
								variant="outline"
								class="min-h-11"
								onclick={() =>
									applyPrefill({
										breakMinutes: usualBreakMinutes,
										endTime: usualSchedule.endTime,
										label: "your placement schedule",
										startTime: usualSchedule.startTime,
									})}
							>
								<HugeiconsIcon icon={Clock01Icon} data-icon="inline-start" aria-hidden="true" />
								Use placement schedule
							</Button>
						{:else}
							<Button type="button" variant="outline" class="min-h-11" disabled>
								<HugeiconsIcon icon={Clock01Icon} data-icon="inline-start" aria-hidden="true" />
								Use placement schedule
							</Button>
						{/if}
					</div>
					<p class="text-xs text-muted-foreground">
						{previousEntry === null
							? "No saved time record to copy yet."
							: `Previous entry: ${previousEntry.timeIn}–${previousEntry.timeOut}, break ${previousEntry.breakMinutes} min.`}
						{usualSchedule === null
							? " Your placement schedule has no time range."
							: ` Placement schedule: ${usualSchedule.startTime}–${usualSchedule.endTime}.`}
					</p>
					{#if prefillNote}
						<p class="text-xs font-medium text-state-info-ink" role="status">{prefillNote}</p>
					{/if}
				</div>
			{/if}

			<form
				novalidate
				method="POST"
				action={`?week=${encodeURIComponent(workspace.weekStart)}&date=${encodeURIComponent(selectedDate)}&/save`}
				class="flex flex-col gap-5"
				use:enhance={() => {
					busySave = true;
					return ({ update }) => {
						busySave = false;
						return update();
					};
				}}
			>
				<input type="hidden" name="workDate" value={selectedDate} />
				<input type="hidden" name="entryId" value={selectedRecord?.slug ?? ""} />

				<Field.Field data-invalid={workDateError !== undefined}>
					<Field.FieldTitle>Work date</Field.FieldTitle>
					<p class="text-sm font-medium text-foreground">{formatDateLong(selectedDate)}</p>
					<Field.FieldDescription>
						Select another day from the weekly grid to change the date.
					</Field.FieldDescription>
					{#if workDateError}
						<Field.FieldError>{workDateError}</Field.FieldError>
					{/if}
				</Field.Field>

				<Field.Field>
					<Field.FieldTitle id="time-mode-label">Entry type</Field.FieldTitle>
					<ToggleGroup.Root
						type="single"
						value={mode}
						onValueChange={(value) => {
							if (value === "simple" || value === "intervals") {
								mode = value;
							}
						}}
						variant="outline"
						size="sm"
						spacing={2}
						aria-labelledby="time-mode-label"
					>
						<ToggleGroup.Item value="simple">Single session</ToggleGroup.Item>
						<ToggleGroup.Item value="intervals">Split intervals</ToggleGroup.Item>
					</ToggleGroup.Root>
					<input type="hidden" name="mode" value={mode} />
					<Field.FieldDescription>
						Use one session with break minutes, or up to six intervals. Gaps between intervals
						are excluded once.
					</Field.FieldDescription>
				</Field.Field>

				{#if mode === "simple"}
					<div class="grid gap-4 sm:grid-cols-3">
						<Field.Field data-invalid={startError !== undefined}>
							<Field.FieldLabel for="time-start">Start time</Field.FieldLabel>
							<Input
								id="time-start"
								name="startTime"
								type="time"
								bind:value={startTime}
								class="h-11"
								aria-invalid={startError !== undefined}
							/>
							{#if startError}
								<Field.FieldError>{startError}</Field.FieldError>
							{/if}
						</Field.Field>
						<Field.Field data-invalid={endError !== undefined}>
							<Field.FieldLabel for="time-end">End time</Field.FieldLabel>
							<Input
								id="time-end"
								name="endTime"
								type="time"
								bind:value={endTime}
								class="h-11"
								aria-invalid={endError !== undefined}
							/>
							{#if endError}
								<Field.FieldError>{endError}</Field.FieldError>
							{/if}
						</Field.Field>
						<Field.Field data-invalid={breakError !== undefined}>
							<Field.FieldLabel for="time-break">Break minutes (optional)</Field.FieldLabel>
							<Input
								id="time-break"
								name="breakMinutes"
								type="number"
								inputmode="numeric"
								min="0"
								max="1440"
								step="1"
								bind:value={breakMinutes}
								class="h-11 tabular-nums"
								aria-invalid={breakError !== undefined}
							/>
							<Field.FieldDescription>
								Default 0. Leave blank for no break.
							</Field.FieldDescription>
							{#if breakError}
								<Field.FieldError>{breakError}</Field.FieldError>
							{/if}
						</Field.Field>
					</div>
				{:else}
					<Field.Field data-invalid={intervalsError !== undefined}>
						<Field.FieldTitle>Work intervals</Field.FieldTitle>
						<Field.FieldDescription>
							Add up to six intervals. End before start crosses midnight and saves two day
							records. Gaps between intervals are excluded automatically.
						</Field.FieldDescription>
						<div class="flex flex-col gap-3">
							{#each intervals as interval, index (index)}
								<div class="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
									<Field.Field>
										<Field.FieldLabel for={`interval-start-${index}`}>
											Interval {index + 1} start
										</Field.FieldLabel>
										<Input
											id={`interval-start-${index}`}
											name="intervalStart"
											type="time"
											bind:value={interval.start}
											class="h-11"
											aria-invalid={intervalsError !== undefined}
										/>
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for={`interval-end-${index}`}>
											Interval {index + 1} end
										</Field.FieldLabel>
										<Input
											id={`interval-end-${index}`}
											name="intervalEnd"
											type="time"
											bind:value={interval.end}
											class="h-11"
											aria-invalid={intervalsError !== undefined}
										/>
									</Field.Field>
									<Button
										type="button"
										variant="outline"
										size="icon"
										class="size-11"
										aria-label={`Remove interval ${index + 1}`}
										disabled={intervals.length <= 1}
										onclick={() => removeInterval(index)}
									>
										<HugeiconsIcon icon={MinusIcon} aria-hidden="true" />
									</Button>
								</div>
							{/each}
						</div>
						<div class="flex flex-wrap items-center gap-2">
							<Button
								type="button"
								variant="outline"
								class="min-h-11"
								disabled={intervals.length >= 6}
								onclick={addInterval}
							>
								<HugeiconsIcon icon={PlusIcon} data-icon="inline-start" aria-hidden="true" />
								Add interval
							</Button>
							<span class="text-xs text-muted-foreground">
								{intervals.length} of 6 intervals
							</span>
						</div>
						{#if intervalsError}
							<Field.FieldError>{intervalsError}</Field.FieldError>
						{/if}
					</Field.Field>
				{/if}

				{#if preview.error}
					<p class="text-sm font-medium text-destructive" role="status">{preview.error}</p>
				{/if}

				<div class="rounded-xl border border-border bg-muted/40 p-3 text-sm">
					{#if previewSummary}
						<p>
							<span class="text-muted-foreground">Planned net:</span>
							<span class="font-mono font-medium tabular-nums">{previewSummary}</span>
						</p>
					{:else}
						<p class="text-muted-foreground">
							Enter start and end times to see the planned net minutes for each day.
						</p>
					{/if}
					{#if previewExcess}
						<p class="mt-1 text-state-warning-ink">
							Excess time over {workspace.dailyLimitMinutes} min is withheld until your adviser
							authorizes it. Add an excess time explanation below.
						</p>
					{/if}
				</div>

				<Field.Field data-invalid={excessError !== undefined}>
					<Field.FieldLabel for="time-excess-explanation">
						Excess time explanation (optional)
					</Field.FieldLabel>
					<Textarea
						id="time-excess-explanation"
						name="excessExplanation"
						bind:value={excessExplanation}
						rows={2}
						aria-invalid={excessError !== undefined}
					/>
					<Field.FieldDescription>
						Required when a day goes over the {workspace.dailyLimitMinutes}-minute daily limit.
						Extra time is withheld until your adviser authorizes it.
					</Field.FieldDescription>
					{#if excessError}
						<Field.FieldError>{excessError}</Field.FieldError>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={offScheduleError !== undefined}>
					<Field.FieldLabel for="time-off-schedule-explanation">
						Off-schedule explanation (optional)
					</Field.FieldLabel>
					<Textarea
						id="time-off-schedule-explanation"
						name="offScheduleExplanation"
						bind:value={offScheduleExplanation}
						rows={2}
						aria-invalid={offScheduleError !== undefined}
					/>
					<Field.FieldDescription>
						Required when the date is outside your approved schedule ({scheduleText}). The record
						is flagged for adviser review.
					</Field.FieldDescription>
					{#if offScheduleError}
						<Field.FieldError>{offScheduleError}</Field.FieldError>
					{/if}
				</Field.Field>

				<div class="flex flex-wrap items-center gap-3">
					<Button type="submit" class="min-h-11" disabled={busySave} aria-busy={busySave}>
						{#if busySave}
							<Spinner data-icon="inline-start" />
							Saving record…
						{:else}
							<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
							{selectedRecord === null ? "Save draft" : "Save changes"}
						{/if}
					</Button>
					<p class="text-xs text-muted-foreground">
						{selectedRecord === null
							? "Saves a draft. Nothing locks until you submit for review."
							: "Saves changes. The record stays editable until you submit for review."}
					</p>
				</div>
			</form>

			{#if selectedRecord !== null}
				<div class="flex flex-col gap-3 border-t border-border pt-4">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<form
							novalidate
							method="POST"
							action={`?week=${encodeURIComponent(workspace.weekStart)}&date=${encodeURIComponent(selectedDate)}&/submit`}
							use:enhance={() => {
								busySubmit = true;
								return ({ update }) => {
									busySubmit = false;
									return update();
								};
							}}
						>
							<input type="hidden" name="slug" value={selectedRecord.slug} />
							<input type="hidden" name="week" value={workspace.weekStart} />
							<input type="hidden" name="date" value={selectedDate} />
							<Button
								type="submit"
								variant="outline"
								class="min-h-11"
								disabled={busySubmit}
								aria-busy={busySubmit}
							>
								{#if busySubmit}
									<Spinner data-icon="inline-start" />
									Submitting…
								{:else}
									<HugeiconsIcon icon={SendIcon} data-icon="inline-start" aria-hidden="true" />
									Submit for review
								{/if}
							</Button>
						</form>
						<VoidTimeDialog
							date={selectedDate}
							dateLabel={formatDateLong(selectedDate)}
							slug={selectedRecord.slug}
							triggerLabel={selectedRecord.status === "needs_revision"
								? "Discard record"
								: "Discard draft"}
							{voidError}
							week={workspace.weekStart}
						/>
					</div>
					<p class="text-xs text-muted-foreground">
						Submitting locks this day while your adviser reviews it. Your adviser can approve it
						or request changes.
					</p>
				</div>
			{/if}
		{/if}
	</Card.Content>
</Card.Root>
