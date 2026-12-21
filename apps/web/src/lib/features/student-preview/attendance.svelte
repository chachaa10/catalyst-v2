<script module lang="ts">
	type ReportStep = "draft" | "preview" | "pending";

	interface Stored {
		journal: string;
		journalSaved: boolean;
		timeIn: string;
		timeOut: string;
		breakMinutes: string;
		timeSaved: boolean;
		extraExplanation: string;
		accomplishments: string;
		dailySummary: string;
		reportStep: ReportStep;
		attached: boolean;
	}

	const stored: Stored = {
		journal: "",
		journalSaved: false,
		timeIn: "08:00",
		timeOut: "17:00",
		breakMinutes: "60",
		timeSaved: false,
		extraExplanation: "",
		accomplishments: "",
		dailySummary: "",
		reportStep: "draft",
		attached: false
	};

	const recordedDays = [
		{ day: "Monday", date: "Feb 22", timeIn: "08:00", timeOut: "17:00", breakLabel: "60m", total: "8h 0m" },
		{ day: "Tuesday", date: "Feb 23", timeIn: "08:00", timeOut: "17:00", breakLabel: "60m", total: "8h 0m" },
		{ day: "Wednesday", date: "Feb 24", timeIn: "08:00", timeOut: "17:00", breakLabel: "60m", total: "8h 0m" }
	];

	const furtherDays = [
		{ day: "Friday", date: "Feb 26" },
		{ day: "Saturday", date: "Feb 27" },
		{ day: "Sunday", date: "Feb 28" }
	];

	const toMinutes = (value: string) => {
		const parts = value.split(":");

		if (parts.length !== 2) {return Number.NaN;}

		const hours = Number(parts[0]);
		const minutes = Number(parts[1]);

		if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {return Number.NaN;}

		if (minutes < 0 || minutes > 59) {return Number.NaN;}

		return hours * 60 + minutes;
	};

	const minutesLabel = (value: number) => {
		const total = Math.max(0, Math.round(value));

		return `${Math.floor(total / 60)}h ${total % 60}m`;
	};
</script>

<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import FileCheckIcon from "@hugeicons/core-free-icons/FileCheckIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	let { screen, scenario, go, change }: { screen:string; scenario:string; go:(screen:string)=>void; change:(scenario:string)=>void }=$props();

	let journal = $state(stored.journal);
	let journalSaved = $state(stored.journalSaved);
	let timeIn = $state(stored.timeIn);
	let timeOut = $state(stored.timeOut);
	let breakMinutes = $state(stored.breakMinutes);
	let timeSaved = $state(stored.timeSaved);
	let extraExplanation = $state(stored.extraExplanation);
	let timeAttempted = $state(false);
	let accomplishments = $state(stored.accomplishments);
	let dailySummary = $state(stored.dailySummary);
	let reportStep = $state<ReportStep>(stored.reportStep);
	let attached = $state(stored.attached);
	let reportError = $state("");
	let submitError = $state("");

	$effect(() => {
		stored.journal = journal;
		stored.journalSaved = journalSaved;
		stored.timeIn = timeIn;
		stored.timeOut = timeOut;
		stored.breakMinutes = breakMinutes;
		stored.timeSaved = timeSaved;
		stored.extraExplanation = extraExplanation;
		stored.accomplishments = accomplishments;
		stored.dailySummary = dailySummary;
		stored.reportStep = reportStep;
		stored.attached = attached;
	});

	const shiftMinutes = $derived(toMinutes(timeOut) - toMinutes(timeIn));
	const netMinutes = $derived(shiftMinutes - Number(breakMinutes));
	const netLabel = $derived(Number.isFinite(netMinutes) && netMinutes > 0 ? minutesLabel(netMinutes) : "—");
	const needsExplanation = $derived(Number.isFinite(netMinutes) && netMinutes > 480);
	const recordedMinutes = $derived(timeSaved && Number.isFinite(netMinutes) && netMinutes > 0 ? netMinutes : 0);
	const recordedLabel = $derived(minutesLabel(recordedMinutes));
	const weekMinutes = $derived(24 * 60 + recordedMinutes);
	const pendingLock = $derived(reportStep === "pending");

	const timeError = $derived.by(() => {
		if (!Number.isFinite(toMinutes(timeIn)) || !Number.isFinite(toMinutes(timeOut))) {
			return "Enter a valid time in and time out.";
		}

		if (toMinutes(timeOut) <= toMinutes(timeIn)) {
			return "Time out must be later than time in.";
		}

		if (!breakMinutes.trim() || !Number.isInteger(Number(breakMinutes)) || Number(breakMinutes) < 0) {
			return "Enter a whole number of break minutes, zero or more.";
		}

		if (Number(breakMinutes) >= shiftMinutes) {
			return "Break must be shorter than the shift.";
		}

		if (!Number.isFinite(netMinutes) || netMinutes <= 0) {
			return "Net time must be greater than zero.";
		}

		if (needsExplanation && !extraExplanation.trim()) {
			return "Add an explanation for the extra time before saving.";
		}

		return "";
	});

	const lockCopy = $derived.by(() => {
		if (scenario === "hold") {
			return {
				title: "Time records are on hold",
				body: "Your placement is on hold. Time entries stay locked until the hold is lifted and the placement becomes active.",
				tone: "warning"
			};
		}

		if (scenario === "completed") {
			return {
				title: "Time records are closed",
				body: "Your placement is completed. The week 7 record is final and can no longer be edited.",
				tone: "neutral"
			};
		}

		return {
			title: "Time records unlock after clearance",
			body: "Your placement is not active yet. Time entries open once your placement is cleared and the placement starts.",
			tone: "info"
		};
	});

	const saveJournal = () => {
		journalSaved = true;
		stored.journal = journal;
		stored.journalSaved = true;
	};

	const updateTimeIn = (event: Event) => {
		timeIn = event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : timeIn;
		timeSaved = false;
		timeAttempted = false;
		extraExplanation = "";
	};

	const updateTimeOut = (event: Event) => {
		timeOut = event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : timeOut;
		timeSaved = false;
		timeAttempted = false;
		extraExplanation = "";
	};

	const updateBreak = (event: Event) => {
		breakMinutes = event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : breakMinutes;
		timeSaved = false;
		timeAttempted = false;
		extraExplanation = "";
	};

	const saveTime = () => {
		timeAttempted = true;

		if (timeError) {return;}

		timeSaved = true;
		stored.timeIn = timeIn;
		stored.timeOut = timeOut;
		stored.breakMinutes = breakMinutes;
		stored.timeSaved = true;
		stored.extraExplanation = extraExplanation;
	};

	const previewReport = () => {
		if (!accomplishments.trim() || !dailySummary.trim()) {
			reportError = "Add accomplishments and a daily summary before you preview the report.";

			return;
		}

		reportError = "";
		reportStep = "preview";
		stored.reportStep = "preview";
	};

	const submitReport = () => {
		if (!attached) {
			submitError = "Attach the signed sample PDF before you submit.";

			return;
		}

		submitError = "";
		reportStep = "pending";
		stored.reportStep = "pending";
	};
</script>

{#if screen === "journal"}
	<div class="mx-auto w-full max-w-5xl space-y-6">
		<div>
			<h1 class="text-xl font-semibold">Daily journal</h1>
			<p class="mt-1 text-sm text-muted-foreground">Thursday, February 25, 2027 · Private entry</p>
		</div>

		<div class="flex items-start gap-3 rounded-xl border bg-card p-6">
			<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} class="size-5" aria-hidden="true" />
			</span>
			<div class="text-sm">
				<p class="font-medium">This entry is private.</p>
				<p class="mt-0.5 text-muted-foreground">Only you can read and edit it. Your supervisor does not see journal drafts.</p>
			</div>
		</div>

		<section class="rounded-xl border bg-card p-6">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 class="text-sm font-semibold">What did you do today?</h2>
					<p class="mt-0.5 text-sm text-muted-foreground">Journaling is optional. Drafts stay in this browser only.</p>
				</div>
				<span class="rounded-md bg-state-neutral-soft px-2 py-1 text-xs font-medium text-state-neutral-ink">
					{journalSaved ? "Draft saved" : "Unsaved draft"}
				</span>
			</div>

			<Textarea
				class="mt-4 min-h-40"
				placeholder="Describe your tasks, what you learned, and any blockers..."
				value={journal}
				oninput={(event) => {
					journal = event.currentTarget.value;
					journalSaved = false;
				}}
			></Textarea>

			<div class="mt-4 flex flex-wrap items-center gap-3">
				<Button type="button" onclick={saveJournal}>
					<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" />
					Save draft
				</Button>
				{#if journalSaved}
					<span class="flex items-center gap-1.5 text-sm text-state-success-ink">
						<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-4" aria-hidden="true" />
						Draft saved on this device.
					</span>
				{/if}
			</div>
		</section>
	</div>
{:else if screen === "time"}
	<div class="mx-auto w-full max-w-5xl space-y-6">
		<div>
			<h1 class="text-xl font-semibold">Time records</h1>
			<p class="mt-1 text-sm text-muted-foreground">Week 7 · Monday, February 22 to Sunday, February 28, 2027</p>
		</div>

		{#if scenario !== "active"}
			<section
				class="flex flex-wrap items-start gap-3 rounded-xl border p-6 {lockCopy.tone === 'warning'
					? 'border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink'
					: lockCopy.tone === 'neutral'
						? 'border-state-neutral-ink/40 bg-state-neutral-soft text-state-neutral-ink'
						: 'border-state-info-ink/40 bg-state-info-soft text-state-info-ink'}"
			>
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-card/70">
					<HugeiconsIcon icon={LockIcon} class="size-5" aria-hidden="true" />
				</span>
				<div class="min-w-0 flex-1 text-sm">
					<p class="font-medium">{lockCopy.title}</p>
					<p class="mt-0.5 opacity-90">{lockCopy.body}</p>
				</div>
				<Button type="button" variant="outline" onclick={() => go("placement")}>
					View placement
					<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
				</Button>
			</section>
			<p class="flex items-center gap-2 text-sm text-muted-foreground">
				<HugeiconsIcon icon={Calendar03Icon} class="size-4" aria-hidden="true" />
				The week 7 log opens for editing when the placement is active.
			</p>
		{:else}
			{#if pendingLock}
				<div class="flex flex-wrap items-start gap-3 rounded-xl border border-state-warning-ink/40 bg-state-warning-soft p-6 text-sm text-state-warning-ink">
					<HugeiconsIcon icon={LockIcon} class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
					<div>
						<p class="font-medium">Week 7 is submitted and pending review.</p>
						<p class="mt-0.5 opacity-90">Time entries and accomplishments are locked while the report is pending.</p>
					</div>
				</div>
			{/if}
			<section class="rounded-xl border bg-card p-6">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="text-sm font-semibold">Week 7 time log</h2>
						<p class="mt-0.5 text-sm text-muted-foreground">Monday, February 22 to Sunday, February 28, 2027</p>
					</div>
					<span class="rounded-md bg-state-neutral-soft px-2 py-1 text-xs font-medium text-state-neutral-ink">
						{minutesLabel(weekMinutes)} recorded · not credited
					</span>
				</div>

				<div class="mt-4 overflow-x-auto">
					<table class="w-full min-w-[620px] text-sm">
						<thead>
							<tr class="border-b text-xs text-muted-foreground">
								<th class="py-2 pr-4 text-left font-medium">Day</th>
								<th class="py-2 pr-4 text-left font-medium">Date</th>
								<th class="py-2 pr-4 text-left font-medium">Time in</th>
								<th class="py-2 pr-4 text-left font-medium">Time out</th>
								<th class="py-2 pr-4 text-left font-medium">Break</th>
								<th class="py-2 pr-4 text-left font-medium">Total</th>
								<th class="py-2 text-left font-medium">Status</th>
							</tr>
						</thead>
						<tbody>
							{#each recordedDays as day (day.date)}
								<tr class="border-b last:border-0">
									<td class="py-2.5 pr-4 font-medium">{day.day}</td>
									<td class="py-2.5 pr-4 text-muted-foreground">{day.date}</td>
									<td class="py-2.5 pr-4">{day.timeIn}</td>
									<td class="py-2.5 pr-4">{day.timeOut}</td>
									<td class="py-2.5 pr-4">{day.breakLabel}</td>
									<td class="py-2.5 pr-4 font-medium">{day.total}</td>
									<td class="py-2.5 text-state-success-ink">Recorded</td>
								</tr>
							{/each}
							<tr class={timeSaved ? "" : "bg-state-warning-soft/40"}>
								<td class="py-2.5 pr-4 font-medium">Thursday</td>
								<td class="py-2.5 pr-4 text-muted-foreground">Feb 25</td>
								<td class="py-2.5 pr-4">{timeSaved ? timeIn : "—"}</td>
								<td class="py-2.5 pr-4">{timeSaved ? timeOut : "—"}</td>
								<td class="py-2.5 pr-4">{timeSaved ? `${breakMinutes}m` : "—"}</td>
								<td class="py-2.5 pr-4 font-medium">{timeSaved ? netLabel : "—"}</td>
								<td class="py-2.5 {timeSaved ? needsExplanation ? 'text-state-warning-ink' : 'text-state-success-ink' : 'text-state-warning-ink'}">
									{timeSaved ? needsExplanation ? "Needs adviser review" : "Recorded" : "Needs entry"}
								</td>
							</tr>
						{#each furtherDays as day (day.date)}
							<tr class="border-b last:border-0 text-muted-foreground">
								<td class="py-2.5 pr-4 font-medium">{day.day}</td>
								<td class="py-2.5 pr-4">{day.date}</td>
								<td class="py-2.5 pr-4">—</td>
								<td class="py-2.5 pr-4">—</td>
								<td class="py-2.5 pr-4">—</td>
								<td class="py-2.5 pr-4">—</td>
								<td class="py-2.5">Upcoming</td>
							</tr>
						{/each}
						</tbody>
					</table>
				</div>
				<p class="mt-4 border-t pt-4 text-xs text-muted-foreground">
					Recorded time is not credited automatically. The adviser reviews hours before crediting them.
				</p>
			</section>

			<section class="rounded-xl border bg-card p-6">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 class="text-sm font-semibold">Log Thursday, February 25</h2>
						<p class="mt-0.5 text-sm text-muted-foreground">Enter the shift and whole-minute break. Net time is shown in hours and minutes.</p>
					</div>
					<span class="flex items-center gap-1.5 text-sm text-muted-foreground">
						<HugeiconsIcon icon={Clock01Icon} class="size-4" aria-hidden="true" />
						Net time {netLabel}
					</span>
				</div>

				<div class="mt-4 grid gap-4 sm:grid-cols-3">
					<label class="grid gap-2 text-sm">
						<span class="font-medium">Time in</span>
						<Input type="time" value={timeIn} disabled={pendingLock} oninput={updateTimeIn} />
					</label>
					<label class="grid gap-2 text-sm">
						<span class="font-medium">Time out</span>
						<Input type="time" value={timeOut} disabled={pendingLock} oninput={updateTimeOut} />
					</label>
					<label class="grid gap-2 text-sm">
						<span class="font-medium">Break (minutes)</span>
						<Input type="number" min="0" step="1" value={breakMinutes} disabled={pendingLock} oninput={updateBreak} />
					</label>
				</div>

				<div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
					<span class="text-muted-foreground">Net time (time out − time in − break)</span>
					<span class="font-semibold tabular-nums">{netLabel}</span>
				</div>

				{#if needsExplanation}
					<div class="mt-4 space-y-3 rounded-lg border border-state-warning-ink/40 bg-state-warning-soft p-4 text-sm text-state-warning-ink">
						<p class="font-medium">Extra time needs adviser review.</p>
						<label class="grid gap-2">
							<span class="font-medium">Explain the extra time</span>
							<Input
								placeholder="Why were more than 8 hours recorded?"
								value={extraExplanation}
								disabled={pendingLock}
								oninput={(event) => {
									extraExplanation = event.currentTarget.value;
									timeAttempted = false;
								}}
							/>
						</label>
						<p class="opacity-90">The explanation is required before saving. Hours are credited only after adviser review.</p>
					</div>
				{/if}

				{#if timeAttempted && timeError}
					<div class="mt-3 flex items-start gap-2 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink">
						<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>{timeError}</span>
					</div>
				{/if}

				<div class="mt-4 flex flex-wrap items-center gap-3">
					<Button type="button" disabled={pendingLock} onclick={saveTime}>Save time entry</Button>
					{#if timeSaved}
						<span class="flex items-center gap-1.5 text-sm text-state-success-ink">
							<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-4" aria-hidden="true" />
							Thursday entry saved.
						</span>
					{/if}
					<Button type="button" variant="link" size="sm" onclick={() => go("war")}>
						Prepare weekly report
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
					</Button>
				</div>
			</section>
		{/if}
	</div>
{:else if screen === "war"}
	<div class="mx-auto w-full max-w-5xl space-y-6">
		<div>
			<h1 class="text-xl font-semibold">Weekly accomplishment report</h1>
			<p class="mt-1 text-sm text-muted-foreground">Week 7 · Monday, February 22 to Sunday, February 28, 2027</p>
		</div>

		<section class="rounded-xl border bg-card p-6">
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div>
					<p class="text-sm text-muted-foreground">Recorded this week</p>
					<p class="mt-1 text-2xl font-semibold tabular-nums">{minutesLabel(weekMinutes)}</p>
				</div>
				<div class="space-y-0.5 text-sm text-muted-foreground">
					<p>Earlier days <span class="font-medium text-foreground">24h 0m</span></p>
					<p>Thursday entry <span class="font-medium text-foreground">{recordedLabel}</span></p>
					<p class="pt-1">Recorded time is not credited automatically.</p>
				</div>
			</div>
			<Separator class="my-4" />
			<div class="flex flex-wrap gap-x-6 gap-y-2 text-xs">
				<span class={reportStep === "draft" ? "font-semibold text-primary" : "text-muted-foreground"}>1 · Draft</span>
				<span class={reportStep === "preview" ? "font-semibold text-primary" : "text-muted-foreground"}>2 · Preview</span>
				<span class={reportStep === "pending" ? "font-semibold text-primary" : "text-muted-foreground"}>3 · Pending</span>
			</div>
		</section>

		{#if reportStep === "draft"}
			<section class="space-y-4 rounded-xl border bg-card p-6">
				<h2 class="text-sm font-semibold">Report details</h2>
				<label class="grid gap-2 text-sm">
					<span class="font-medium">Accomplishments</span>
					<Input
						placeholder="e.g. Built three landing page sections"
						value={accomplishments}
						disabled={pendingLock}
						oninput={(event) => {
							accomplishments = event.currentTarget.value;
							reportError = "";
						}}
					/>
				</label>
				<label class="grid gap-2 text-sm">
					<span class="font-medium">Daily summary</span>
					<Textarea
						class="min-h-24"
						placeholder="Summarize the week day by day..."
						value={dailySummary}
						disabled={pendingLock}
						oninput={(event) => {
							dailySummary = event.currentTarget.value;
							reportError = "";
						}}
					></Textarea>
				</label>
				{#if reportError}
					<div class="flex items-start gap-2 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink">
						<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>{reportError}</span>
					</div>
				{/if}
				<div>
					<Button type="button" disabled={pendingLock} onclick={previewReport}>
						Preview report
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
					</Button>
				</div>
			</section>
		{:else if reportStep === "preview"}
			<div class="flex items-start gap-3 rounded-xl border border-state-info-ink/40 bg-state-info-soft p-6 text-sm text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
				<div>
					<p class="font-medium">Preview only. Nothing has been submitted.</p>
					<p class="mt-0.5 opacity-90">Review the details, attach the signed sample PDF, then submit. The document is a sample, not a real upload.</p>
				</div>
			</div>

			<section class="space-y-4 rounded-xl border bg-card p-6">
				<h2 class="text-sm font-semibold">Report preview</h2>
				<dl class="grid gap-4 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-muted-foreground">Week</dt>
						<dd class="mt-0.5 font-medium">Week 7</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Hours</dt>
						<dd class="mt-0.5 font-medium">{minutesLabel(weekMinutes)}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Accomplishments</dt>
						<dd class="mt-0.5">{accomplishments || "—"}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Daily summary</dt>
						<dd class="mt-0.5">{dailySummary || "—"}</dd>
					</div>
				</dl>
				<Separator />
				<div class="flex flex-wrap items-center gap-3">
					{#if attached}
						<span class="flex items-center gap-2 rounded-lg border border-state-success-ink/40 bg-state-success-soft px-3 py-2 text-sm text-state-success-ink">
							<HugeiconsIcon icon={FileCheckIcon} class="size-4" aria-hidden="true" />
							week-7-signed-sample.pdf
						</span>
						<Button type="button" variant="ghost" size="sm" onclick={() => (attached = false)}>Remove</Button>
					{:else}
						<Button type="button" variant="outline" onclick={() => (attached = true)}>
							<HugeiconsIcon icon={File02Icon} data-icon="inline-start" />
							Attach signed sample PDF
						</Button>
					{/if}
				</div>
				{#if submitError}
					<div class="flex items-start gap-2 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink">
						<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>{submitError}</span>
					</div>
				{/if}
				<div class="flex flex-wrap gap-2">
					<Button type="button" onclick={submitReport}>Submit report</Button>
					<Button type="button" variant="ghost" onclick={() => (reportStep = "draft")}>Back to edit</Button>
				</div>
			</section>
		{:else}
			<div class="flex items-start gap-3 rounded-xl border border-state-warning-ink/40 bg-state-warning-soft p-6 text-sm text-state-warning-ink">
				<HugeiconsIcon icon={Clock01Icon} class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
				<div>
					<p class="font-medium">Submitted. Status: pending.</p>
					<p class="mt-0.5 opacity-90">Your week 7 report is waiting for supervisor review. Time entries and accomplishments are locked. This is a simulated status.</p>
				</div>
			</div>

			<section class="space-y-4 rounded-xl border bg-card p-6">
				<h2 class="text-sm font-semibold">Submitted report</h2>
				<dl class="grid gap-4 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-muted-foreground">Week</dt>
						<dd class="mt-0.5 font-medium">Week 7</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Hours</dt>
						<dd class="mt-0.5 font-medium">{minutesLabel(weekMinutes)}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Accomplishments</dt>
						<dd class="mt-0.5">{accomplishments || "—"}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Daily summary</dt>
						<dd class="mt-0.5">{dailySummary || "—"}</dd>
					</div>
				</dl>
				<Separator />
				<div class="flex flex-wrap items-center justify-between gap-3">
					<span class="flex items-center gap-2 rounded-lg border border-state-success-ink/40 bg-state-success-soft px-3 py-2 text-sm text-state-success-ink">
						<HugeiconsIcon icon={FileCheckIcon} class="size-4" aria-hidden="true" />
						week-7-signed-sample.pdf
					</span>
					<Button type="button" onclick={() => change("completed")}>
						Preview completion
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
					</Button>
				</div>
			</section>
		{/if}
	</div>
{/if}
