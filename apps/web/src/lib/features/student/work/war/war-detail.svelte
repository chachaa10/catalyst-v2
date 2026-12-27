<script lang="ts">
	import { untrack } from "svelte";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import {
		dayLabel,
		formatWeekRange,
		minuteLabel,
		printHref,
		reportStatusLabel,
		reportStatusTone,
		timeStatusLabel,
		timeStatusTone,
	} from "./helpers.ts";
	import WarDayEditor from "./war-day-editor.svelte";
	import WarHistory from "./war-history.svelte";
	import WarJournalCopy from "./war-journal-copy.svelte";
	import WarSubmissionPanel from "./war-submission-panel.svelte";
	import type {
		StudentWarWeekReady,
		WarActionData,
		WarJournalEntry,
	} from "./types.ts";

	interface Props {
		form: WarActionData | undefined;
		week: StudentWarWeekReady;
	}

	let { form, week }: Props = $props();

	const seedValues = (current: StudentWarWeekReady) => {
		const map: Record<string, string> = {};

		for (const day of current.days) {
			if (day.worked) {
				map[day.date] = current.accomplishments[day.date] ?? "";
			}
		}

		return map;
	};

	const syncKeyOf = (current: StudentWarWeekReady) =>
		`${current.weekStart}|${current.report?.updatedAt ?? "none"}|${current.status}|${current.days
			.filter((day) => day.worked)
			.map((day) => day.date)
			.join(",")}`;

	let values = $state<Record<string, string>>(untrack(() => seedValues(week)));
	let saveBusy = $state(false);
	let submitBusy = $state(false);
	let copyNotice = $state<string | null>(null);
	let lastSyncKey = $state(untrack(() => syncKeyOf(week)));
	let lastCopyKey = $state("");

	const syncKey = $derived(syncKeyOf(week));

	const copyKey = $derived(
		`${week.weekStart}|${week.copyJournal?.id ?? ""}|${week.status}`
	);

	const dirty = $derived(
		week.days.some(
			(day) =>
				day.worked &&
				(values[day.date] ?? "").trim() !==
					(week.accomplishments[day.date] ?? "").trim()
		)
	);

	const supportingFile = $derived(week.report?.supportingFile ?? null);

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

	$effect(() => {
		const nextKey = syncKey;

		if (nextKey !== lastSyncKey) {
			lastSyncKey = nextKey;
			values = seedValues(week);
			copyNotice = null;
		}
	});

	$effect(() => {
		const entry = week.copyJournal;
		const key = copyKey;

		if (entry === null || key === lastCopyKey) {
			return;
		}

		lastCopyKey = key;

		if (!week.editable) {
			return;
		}

		const day = week.days.find(
			(candidate) => candidate.date === entry.entryDate && candidate.worked
		);

		if (day === undefined) {
			return;
		}

		const current = (values[day.date] ?? "").trim();

		if (current.length === 0) {
			values = { ...values, [day.date]: entry.body };
			copyNotice = `Filled the empty accomplishments field for ${formatStudentDate(day.date)} from your selected journal note. Save the draft to keep it in the report. Your journal entry is unchanged.`;
		} else {
			copyNotice = `The selected journal note for ${formatStudentDate(day.date)} is ready in the Copy from journal panel.`;
		}
	});

	const copyFromJournal = (entry: WarJournalEntry) => {
		const day = week.days.find(
			(candidate) => candidate.date === entry.entryDate && candidate.worked
		);

		if (day === undefined) {
			return;
		}

		values = { ...values, [day.date]: entry.body };
		copyNotice = `Copied the journal note from ${formatStudentDate(entry.entryDate)} into the accomplishments field. Save the draft to keep it in the report. Your journal entry is unchanged.`;
	};
</script>

<div class="flex flex-col gap-6">
	<PageHeader
		title={`Week ${week.weekNumber} · ${formatWeekRange(week.weekStart, week.weekEnd)}`}
		description={`${week.placement.studentName} · ${week.placement.sectionName || "No section"} · ${week.placement.companyName}`}
	>
		<StatusBadge
			label={reportStatusLabel(week.status)}
			tone={reportStatusTone(week.status)}
		/>
		{#if week.editable}
			<Button
				type="submit"
				form="war-save-form"
				class="min-h-11"
				disabled={saveBusy}
				aria-busy={saveBusy}
			>
				{#if saveBusy}
					{saveBusyLabel}
				{:else}
					<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
					{saveLabel}
				{/if}
			</Button>
			<Button href={printHref(week.weekStart)} variant="outline" class="min-h-11">
				<HugeiconsIcon icon={PrinterIcon} data-icon="inline-start" aria-hidden="true" />
				Print summary
			</Button>
		{:else}
			{#if supportingFile !== null}
				<Button
					href={`/student/files/${supportingFile.documentId}`}
					class="min-h-11"
				>
					<HugeiconsIcon icon={Download01Icon} data-icon="inline-start" aria-hidden="true" />
					Download signed PDF
				</Button>
				<Button href={printHref(week.weekStart)} variant="outline" class="min-h-11">
					<HugeiconsIcon icon={PrinterIcon} data-icon="inline-start" aria-hidden="true" />
					Print summary
				</Button>
			{:else}
				<Button href={printHref(week.weekStart)} class="min-h-11">
					<HugeiconsIcon icon={PrinterIcon} data-icon="inline-start" aria-hidden="true" />
					Print summary
				</Button>
			{/if}
		{/if}
	</PageHeader>

	<Card.Root>
		<Card.Header>
			<div class="min-w-0">
				<Card.Title class="text-lg">Report identity</Card.Title>
				<Card.Description>
					School, student, program, company, and supervisor details printed on the weekly
					summary.
				</Card.Description>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if week.legacySummary !== null}
				<Alert.Root>
					<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					<Alert.Title>Earlier plain summary on file</Alert.Title>
					<Alert.Description>
						<p class="whitespace-pre-wrap">{week.legacySummary}</p>
						<p class="mt-1">
							This earlier report stored a plain summary. Daily accomplishments start empty;
							saving the draft moves the report to the structured format.
						</p>
					</Alert.Description>
				</Alert.Root>
			{/if}

			<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
				<div>
					<dt class="text-xs text-muted-foreground">School</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.institutionName}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Student</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.studentName} · {week.placement.studentNumber || "No student ID"}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Program and section</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.programName} ({week.placement.programCode}) · {week.placement
							.sectionName || "No section"}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Company</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.companyName}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Position</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.positionTitle}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Supervisor</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.supervisorName ?? "Not set"}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Adviser</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.adviserName ?? "Not set"}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Schedule</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{week.placement.schedule ?? "Not set"}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Week</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						Week {week.weekNumber} · {formatWeekRange(week.weekStart, week.weekEnd)}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Time records total</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						<span class="font-mono tabular-nums">{week.totalMinutes} min</span> ({minuteLabel(
							week.totalMinutes
						)})
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Credited minutes</dt>
					<dd class="text-sm font-medium break-words text-foreground">
						{#if week.status === "approved"}
							<span class="font-mono tabular-nums">{week.creditedMinutes ?? 0} min</span> ({minuteLabel(
								week.creditedMinutes ?? 0
							)})
						{:else}
							Not credited yet
						{/if}
					</dd>
				</div>
			</dl>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<Card.Title class="text-lg">Attendance from Time records</Card.Title>
					<Card.Description>
						Daily hours come from your structured time records. Update attendance in Time
						records, not in this report.
					</Card.Description>
				</div>
				<Button
					href={`/student/time-records?week=${week.weekStart}`}
					variant="outline"
					size="sm"
					class="min-h-11"
				>
					<HugeiconsIcon icon={Clock01Icon} data-icon="inline-start" aria-hidden="true" />
					Open Time records
				</Button>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-3">
			<div class="rounded-xl border border-border">
				<Table.Root>
					<Table.Caption class="sr-only">
						Time records for week {week.weekNumber}, {formatWeekRange(week.weekStart, week.weekEnd)}
					</Table.Caption>
					<Table.Header>
						<Table.Row>
							<Table.Head class="ps-3">Day</Table.Head>
							<Table.Head>Time in</Table.Head>
							<Table.Head>Time out</Table.Head>
							<Table.Head class="text-right">Break</Table.Head>
							<Table.Head class="text-right">Net</Table.Head>
							<Table.Head class="pe-3">Status</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each week.days as day (day.date)}
							<Table.Row>
								<Table.Cell class="ps-3">
									<p class="font-medium text-foreground">{dayLabel(day.date)}</p>
									{#if day.date === week.today}
										<p class="text-xs font-semibold text-state-info-ink">Today</p>
									{:else if day.isFuture}
										<p class="text-xs text-muted-foreground">Future date</p>
									{:else if !day.authorized}
										<p class="text-xs text-muted-foreground">Not authorized</p>
									{/if}
								</Table.Cell>
								<Table.Cell class="font-mono text-sm tabular-nums">
									{day.timeIn ?? "—"}
								</Table.Cell>
								<Table.Cell class="font-mono text-sm tabular-nums">
									{day.timeOut ?? "—"}
								</Table.Cell>
								<Table.Cell class="text-right font-mono text-sm tabular-nums">
									{day.worked ? `${day.breakMinutes} min` : "—"}
								</Table.Cell>
								<Table.Cell class="text-right">
									{#if day.worked}
										<span class="block font-mono text-sm tabular-nums">
											{day.netMinutes} min
										</span>
										<span class="block text-xs text-muted-foreground">
											{minuteLabel(day.netMinutes)}
										</span>
									{:else}
										<span class="text-muted-foreground">—</span>
									{/if}
								</Table.Cell>
								<Table.Cell class="pe-3">
									{#if day.worked}
										<div class="flex flex-wrap gap-1">
											{#each day.statuses as status (status)}
												<StatusBadge
													label={timeStatusLabel(status)}
													tone={timeStatusTone(status)}
												/>
											{/each}
										</div>
									{:else}
										<span class="text-xs text-muted-foreground">No time record</span>
									{/if}
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
			<p class="text-xs text-muted-foreground">
				Week total: <span class="font-mono tabular-nums">{week.totalMinutes} min</span>
				({minuteLabel(week.totalMinutes)}). Approved time records:
				<span class="font-mono tabular-nums">{week.approvedMinutes} min</span>
				({minuteLabel(week.approvedMinutes)}). Only approved time records count toward
				official hours.
			</p>
		</Card.Content>
	</Card.Root>

	{#if week.editable}
		<WarJournalCopy
			copyJournal={week.copyJournal}
			days={week.days}
			journalEntries={week.journalEntries}
			notice={copyNotice}
			onCopy={copyFromJournal}
		/>
	{:else if week.copyJournal !== null}
		<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			<Alert.Title>Journal note cannot be copied</Alert.Title>
			<Alert.Description class="text-foreground/80">
				<p>
					This weekly report is locked, so the journal note from {formatStudentDate(
						week.copyJournal.entryDate
					)} cannot be copied into it. Copy from journal needs an editable report,
					such as a draft or a report returned for revision.
				</p>
			</Alert.Description>
		</Alert.Root>
	{/if}

	{#if week.restProblem !== null}
		<Alert.Root
			class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink"
		>
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			<Alert.Title>Weekly rest day needs attention</Alert.Title>
			<Alert.Description class="text-foreground/80">
				This full week has no qualifying rest day. Mark a Day off or No duty day before
				your adviser records disputed hours.
			</Alert.Description>
		</Alert.Root>
	{/if}

	<WarDayEditor bind:saveBusy={saveBusy} bind:values={values} {form} {week} />

	<WarSubmissionPanel bind:submitBusy={submitBusy} {dirty} {form} {week} />

	<WarHistory history={week.history} report={week.report} />
</div>
