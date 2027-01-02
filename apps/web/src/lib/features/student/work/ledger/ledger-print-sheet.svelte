<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import type { LedgerView } from "./types.ts";

	interface Props {
		placementSlug: string;
		view: LedgerView;
	}

	let { placementSlug, view }: Props = $props();

	const facts = $derived(view.facts);

	const ledgerHref = $derived(
		`/student/records/${encodeURIComponent(placementSlug)}/ledger`
	);

	const privateDetailsText = $derived(view.privateDetails?.trim() ?? "");
</script>

<div class="flex flex-col gap-4">
	<div class="no-print flex flex-wrap items-center justify-between gap-2">
		<Button href={ledgerHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			Back to Ledger
		</Button>
		<Button type="button" class="min-h-11" onclick={() => window.print()}>
			<HugeiconsIcon icon={PrinterIcon} data-icon="inline-start" aria-hidden="true" />
			Print Ledger
		</Button>
	</div>

	<article
		class="sheet mx-auto w-full max-w-[816px] rounded-xl border border-border bg-card p-6 text-foreground"
	>
		<header class="flex flex-col gap-1 border-b border-border pb-4 text-center">
			<p class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
				Catalyst
			</p>
			<h1 class="text-xl font-bold tracking-tight">Apprentice Ledger</h1>
			<p class="text-sm text-muted-foreground">
				{facts.studentName} · {facts.companyName}
			</p>
			<p class="text-xs text-muted-foreground">
				Supporting practice record · Adds no official credit
			</p>
		</header>

		<section class="mt-4">
			<h2 class="text-sm font-semibold">Student and placement details</h2>
			<dl class="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Student</dt>
					<dd class="min-w-0 break-words">{facts.studentName}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Student ID</dt>
					<dd class="min-w-0 break-words">
						{facts.studentNumber ?? "Not recorded"}
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Program</dt>
					<dd class="min-w-0 break-words">
						{facts.programName} ({facts.programCode})
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Section</dt>
					<dd class="min-w-0 break-words">
						{facts.sectionName ?? "Not recorded"}
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Company</dt>
					<dd class="min-w-0 break-words">{facts.companyName}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Position</dt>
					<dd class="min-w-0 break-words">{facts.positionTitle}</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Supervisor</dt>
					<dd class="min-w-0 break-words">
						{facts.supervisorName ?? "Not recorded"}
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">OJT adviser</dt>
					<dd class="min-w-0 break-words">
						{facts.adviserName ?? "Not recorded"}
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Official start date</dt>
					<dd class="min-w-0 break-words">
						{formatStudentDate(facts.officialStartDate)}
					</dd>
				</div>
				<div class="flex gap-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Semester end reference</dt>
					<dd class="min-w-0 break-words">
						{formatStudentDate(facts.semesterEndDate)}
					</dd>
				</div>
				<div class="flex gap-2 sm:col-span-2">
					<dt class="w-36 shrink-0 text-muted-foreground">Schedule</dt>
					<dd class="min-w-0 break-words">
						{facts.schedule ?? "Not recorded"}
					</dd>
				</div>
			</dl>
		</section>

		<section class="mt-5">
			<h2 class="text-sm font-semibold">Private details</h2>
			{#if privateDetailsText.length > 0}
				<p class="mt-2 text-sm whitespace-pre-wrap">{view.privateDetails}</p>
			{:else}
				<p class="mt-2 text-sm text-muted-foreground">No private details recorded.</p>
			{/if}
		</section>

		<section class="mt-5">
			<h2 class="text-sm font-semibold">Department periods</h2>
			{#if view.departmentPeriods.length === 0}
				<p class="mt-2 text-sm text-muted-foreground">
					No department periods recorded.
				</p>
			{:else}
				<div class="mt-2 rounded-lg border border-border">
					<Table.Root>
						<Table.Caption class="sr-only">
							Department periods for the Apprentice Ledger
						</Table.Caption>
						<Table.Header>
							<Table.Row>
								<Table.Head class="ps-3">Department</Table.Head>
								<Table.Head>Start date</Table.Head>
								<Table.Head>End date</Table.Head>
								<Table.Head class="pe-3">Notes</Table.Head>
							</Table.Row>
						</Table.Header>
						<Table.Body>
							{#each view.departmentPeriods as period (period.key)}
								<Table.Row class="align-top">
									<Table.Cell class="ps-3 font-medium">
										{period.department}
									</Table.Cell>
									<Table.Cell>{formatStudentDate(period.startedOn)}</Table.Cell>
									<Table.Cell>
										{period.endedOn === null
											? "Ongoing"
											: formatStudentDate(period.endedOn)}
									</Table.Cell>
									<Table.Cell class="pe-3">
										<span class="whitespace-pre-wrap">
											{period.notes === null ? "—" : period.notes}
										</span>
									</Table.Cell>
								</Table.Row>
							{/each}
						</Table.Body>
					</Table.Root>
				</div>
			{/if}
		</section>

		<section class="mt-5 rounded-lg border border-border p-3">
			<p class="text-sm">
				Credit effect: This Ledger does not add official credited time. Official credit comes
				only from approved time records, signed weekly reports and adviser-confirmed
				clearance.
			</p>
		</section>

		<section class="mt-6 border-t border-border pt-4">
			<h2 class="text-sm font-semibold">Signatures</h2>
			<div class="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Student signature</p>
					<p class="text-xs text-muted-foreground">
						{facts.studentName} · {facts.studentNumber ?? "No student ID"}
					</p>
					<div class="mt-4 h-8 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Student date signed</p>
				</div>
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Supervisor signature</p>
					<p class="text-xs text-muted-foreground">
						{facts.supervisorName ?? "Supervisor name"}
					</p>
					<div class="mt-4 h-8 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Supervisor date signed</p>
				</div>
				<div>
					<div class="h-10 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Adviser signature</p>
					<p class="text-xs text-muted-foreground">
						{facts.adviserName ?? "Adviser name"}
					</p>
					<div class="mt-4 h-8 border-b border-foreground/50"></div>
					<p class="mt-1 text-xs font-medium">Adviser date signed</p>
				</div>
			</div>
		</section>
	</article>
</div>

<style>
	@media print {
		:global(html) {
			color-scheme: light !important;
		}

		:global(body) {
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		:global(aside),
		:global(header),
		:global(.no-print),
		.no-print {
			display: none !important;
		}

		.sheet header {
			display: flex !important;
		}

		:global(div.min-h-svh) {
			display: block !important;
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		:global(main#student-content) {
			max-width: none !important;
			padding: 0 !important;
		}

		.sheet {
			max-width: none !important;
			border: 0 !important;
			border-radius: 0 !important;
			background: Canvas !important;
			color: CanvasText !important;
			border-color: GrayText !important;
			padding: 0 !important;
		}

		.sheet :global(*) {
			background: transparent !important;
			color: CanvasText !important;
			border-color: GrayText !important;
		}

		.sheet :global([data-slot="table-container"]) {
			overflow: visible !important;
		}
	}
</style>
