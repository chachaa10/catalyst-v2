<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import Chat01Icon from "@hugeicons/core-free-icons/Chat01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import FileTextIcon from "@hugeicons/core-free-icons/FileTextIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { RequestDetail } from "@catalyst-v2/core/requests";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import {
		formatStudentDate,
		formatStudentDateTime,
		formatStudentMinutes,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";

	import {
		displayText,
		formatFileSize,
		placementPlacementStatusLabel,
		placementReasonLabelOf,
		replacementReadinessLabelOf,
		requestStatusTone,
	} from "./helpers.ts";

	interface Props {
		detail: RequestDetail;
	}

	let { detail }: Props = $props();

	const open = $derived(detail.statusGroup === "open");
	const cancelled = $derived(detail.status === "cancelled");

	const decisionRecorded = $derived(
		detail.statusGroup === "closed" && detail.status !== "cancelled"
	);

	const nextActor = $derived.by(() => {
		if (detail.kind === "placement_change") {
			if (open) {
				return `Awaiting a decision from ${detail.office}.`;
			}

			if (cancelled) {
				return "You withdrew this request. No further action is taken.";
			}

			return "Your adviser recorded a final decision.";
		}

		if (open) {
			return "Awaiting a decision from Admin.";
		}

		if (cancelled) {
			return "You withdrew this request. Current values stay unchanged.";
		}

		return "Admin recorded a final decision.";
	});

	const reviewStep = $derived.by(() => {
		if (detail.statusGroup === "closed") {
			return "Review completed.";
		}

		if (detail.status === "under_review") {
			return detail.kind === "placement_change"
				? `In review with ${detail.office}.`
				: "In review with Admin.";
		}

		return detail.kind === "placement_change"
			? `Waiting for ${detail.office}.`
			: "Waiting for Admin.";
	});

	const decisionStep = $derived.by(() => {
		if (cancelled) {
			return "Withdrawn by you.";
		}

		if (decisionRecorded) {
			return detail.decidedAt === null
				? "Decision recorded."
				: `Decision recorded ${formatStudentDateTime(detail.decidedAt)}.`;
		}

		return "Not recorded yet.";
	});
</script>

<div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
	<div class="flex min-w-0 flex-col gap-4">
		<Card.Root>
			<Card.Header>
				<div class="flex flex-wrap items-start justify-between gap-2">
					<div class="min-w-0">
						<Card.Title class="text-base">Request details</Card.Title>
						<Card.Description>
							{#if detail.kind === "placement_change"}
								{detail.typeLabel} for {detail.placement.companyName} · {detail.placement.positionTitle}
							{:else}
								Account correction · {detail.changes.length}
								{detail.changes.length === 1 ? "field" : "fields"} requested
							{/if}
						</Card.Description>
					</div>
					<StatusBadge
						label={detail.statusLabel}
						tone={requestStatusTone(detail.kind, detail.status)}
					/>
				</div>
			</Card.Header>
			<Card.Content class="flex flex-col gap-5">
				{#if detail.kind === "placement_change"}
					<section class="flex flex-col gap-2">
						<h2 class="text-sm font-semibold text-foreground">Placement context</h2>
						<dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
							<div>
								<dt class="text-xs text-muted-foreground">Company</dt>
								<dd class="font-medium break-words text-foreground">
									{detail.placement.companyName}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Position</dt>
								<dd class="break-words text-foreground">
									{detail.placement.positionTitle}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Placement status</dt>
								<dd class="text-foreground">
									{placementPlacementStatusLabel(detail.placement.status)}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Approved hours</dt>
								<dd class="tabular-nums text-foreground">
									{formatStudentMinutes(detail.placement.approvedMinutes)}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Required hours</dt>
								<dd class="tabular-nums text-foreground">
									{formatStudentMinutes(detail.placement.requiredMinutes)}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Responsible office</dt>
								<dd class="text-foreground">{detail.office}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Official start</dt>
								<dd class="text-foreground">
									{formatStudentDate(detail.placement.officialStartDate)}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Schedule</dt>
								<dd class="break-words text-foreground">
									{displayText(detail.placement.schedule)}
								</dd>
							</div>
						</dl>
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Reason</h2>
						<p class="text-sm text-foreground">
							<span class="font-medium">Category:</span>
							{placementReasonLabelOf(detail.proposed.category)}
						</p>
						<p class="text-sm leading-6 break-words whitespace-pre-wrap text-foreground">
							{detail.reason}
						</p>
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Requested changes</h2>
						<dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
							<div>
								<dt class="text-xs text-muted-foreground">Request type</dt>
								<dd class="text-foreground">{detail.typeLabel}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Requested effective date</dt>
								<dd class="text-foreground">
									{#if detail.proposed.effectiveDate === null}
										Not set
									{:else}
										{formatStudentDate(detail.proposed.effectiveDate)}
									{/if}
								</dd>
							</div>
							{#if detail.proposed.replacementReadiness !== null}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Replacement readiness</dt>
									<dd class="text-foreground">
										{replacementReadinessLabelOf(detail.proposed.replacementReadiness)}
									</dd>
								</div>
							{/if}
						</dl>
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Placement at submission</h2>
						{#if detail.previous}
							<dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
								<div>
									<dt class="text-xs text-muted-foreground">Company</dt>
									<dd class="break-words text-foreground">
										{displayText(detail.previous.companyName)}
									</dd>
								</div>
								<div>
									<dt class="text-xs text-muted-foreground">Position</dt>
									<dd class="break-words text-foreground">
										{displayText(detail.previous.positionTitle)}
									</dd>
								</div>
								<div>
									<dt class="text-xs text-muted-foreground">Placement status</dt>
									<dd class="text-foreground">
										{#if detail.previous.status === null}
											Not set
										{:else}
											{placementPlacementStatusLabel(detail.previous.status)}
										{/if}
									</dd>
								</div>
								<div>
									<dt class="text-xs text-muted-foreground">Official start</dt>
									<dd class="text-foreground">
										{formatStudentDate(detail.previous.officialStartDate)}
									</dd>
								</div>
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Schedule</dt>
									<dd class="break-words text-foreground">
										{displayText(detail.previous.schedule)}
									</dd>
								</div>
							</dl>
						{:else}
							<p class="text-sm text-muted-foreground">
								No placement snapshot was recorded with this request.
							</p>
						{/if}
					</section>
				{:else}
					<section class="flex flex-col gap-2">
						<h2 class="text-sm font-semibold text-foreground">Requested changes</h2>
						{#if detail.changes.length === 0}
							<p class="text-sm text-muted-foreground">
								No changed fields were recorded with this request.
							</p>
						{:else}
							<dl class="flex flex-col gap-3">
								{#each detail.changes as change (change.field)}
									<div class="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0">
										<dt class="text-xs text-muted-foreground">{change.label}</dt>
										<dd class="text-sm break-words text-foreground">
											<span class="text-muted-foreground">
												{displayText(change.previous)}
											</span>
											<span aria-hidden="true" class="mx-1.5 text-muted-foreground">→</span>
											<span class="font-medium">{displayText(change.proposed)}</span>
										</dd>
									</div>
								{/each}
							</dl>
						{/if}
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Reason</h2>
						<p class="text-sm leading-6 break-words whitespace-pre-wrap text-foreground">
							{detail.reason}
						</p>
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Evidence</h2>
						{#if detail.evidence}
							<a
								href={resolve(toAppPath(detail.evidence.href))}
								class="inline-flex min-h-11 w-fit items-center gap-2 rounded-md text-sm font-medium text-state-info-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
							>
								<HugeiconsIcon icon={FileTextIcon} class="size-4 shrink-0" aria-hidden="true" />
								<span class="break-all">{detail.evidence.fileName}</span>
								<span class="text-xs text-muted-foreground">
									({formatFileSize(detail.evidence.sizeBytes)})
								</span>
							</a>
						{:else}
							<p class="text-sm text-muted-foreground">
								No evidence file is attached to this request.
							</p>
						{/if}
					</section>
				{/if}

				<section class="flex flex-col gap-2 border-t border-border pt-4">
					<h2 class="text-sm font-semibold text-foreground">Decision</h2>
					{#if cancelled}
						<p class="text-sm text-muted-foreground">
							You withdrew this request before a final decision. No further review happens.
						</p>
					{:else if decisionRecorded}
						{#if detail.decidedAt}
							<p class="text-sm text-muted-foreground">
								Recorded {formatStudentDateTime(detail.decidedAt)}.
							</p>
						{:else}
							<p class="text-sm text-muted-foreground">A final decision is recorded.</p>
						{/if}
						{#if detail.reviewReason}
							<Alert.Root class="border-border bg-muted/40 text-foreground">
								<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
								<Alert.Title>Decision reason</Alert.Title>
								<Alert.Description>
									<p class="text-foreground">{detail.reviewReason}</p>
								</Alert.Description>
							</Alert.Root>
						{:else}
							<p class="text-sm text-muted-foreground">
								No decision reason was recorded.
							</p>
						{/if}
					{:else}
						<p class="text-sm text-muted-foreground">
							No decision is recorded yet. {nextActor}
						</p>
					{/if}
				</section>
			</Card.Content>
		</Card.Root>
	</div>

	<aside class="flex min-w-0 flex-col gap-4">
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Status</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3 text-sm">
				<div class="flex flex-wrap items-center gap-2">
					<StatusBadge
						label={detail.statusLabel}
						tone={requestStatusTone(detail.kind, detail.status)}
					/>
				</div>
				<dl class="flex flex-col gap-2">
					<div>
						<dt class="text-xs text-muted-foreground">Reference</dt>
						<dd class="font-mono text-xs break-all text-foreground">{detail.slug}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Submitted</dt>
						<dd class="text-foreground">{formatStudentDateTime(detail.createdAt)}</dd>
					</div>
					{#if detail.decidedAt}
						<div>
							<dt class="text-xs text-muted-foreground">Decided</dt>
							<dd class="text-foreground">{formatStudentDateTime(detail.decidedAt)}</dd>
						</div>
					{/if}
					<div>
						<dt class="text-xs text-muted-foreground">Responsible office</dt>
						<dd class="text-foreground">{detail.office}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Next step</dt>
						<dd class="text-foreground">{nextActor}</dd>
					</div>
				</dl>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Progress</Card.Title>
			</Card.Header>
			<Card.Content>
				<ol class="flex flex-col gap-4">
					<li class="flex gap-3">
						<span
							class="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-state-info-soft text-state-info-ink"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-3.5" />
						</span>
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">Submitted</p>
							<p class="text-xs text-muted-foreground">
								{formatStudentDateTime(detail.createdAt)}
							</p>
						</div>
					</li>
					<li class="flex gap-3">
						<span
							class="mt-1 grid size-5 shrink-0 place-items-center rounded-full {open
								? 'bg-state-warning-soft text-state-warning-ink'
								: 'bg-state-info-soft text-state-info-ink'}"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={Clock01Icon} class="size-3.5" />
						</span>
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">Review</p>
							<p class="text-xs text-muted-foreground">{reviewStep}</p>
						</div>
					</li>
					<li class="flex gap-3">
						<span
							class="mt-1 grid size-5 shrink-0 place-items-center rounded-full {decisionRecorded
								? 'bg-state-info-soft text-state-info-ink'
								: cancelled
									? 'bg-muted text-muted-foreground'
									: 'bg-muted text-muted-foreground'}"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-3.5" />
						</span>
						<div class="min-w-0">
							<p class="text-sm font-medium text-foreground">Decision</p>
							<p class="text-xs text-muted-foreground">{decisionStep}</p>
						</div>
					</li>
				</ol>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Conversation</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				{#if detail.thread}
					<p class="text-sm text-muted-foreground">
						Messages and attachments for this request stay with authorized participants.
						Conversation status: {studentStatusLabel(detail.thread.status)}.
					</p>
					<Button
						href={`/student/inbox/${encodeURIComponent(detail.thread.slug)}`}
						variant="outline"
						class="min-h-11 w-full"
					>
						<HugeiconsIcon icon={Chat01Icon} data-icon="inline-start" aria-hidden="true" />
						Open conversation
					</Button>
				{:else if detail.kind === "placement_change"}
					<p class="text-sm text-muted-foreground">
						No conversation is open for this request yet. Start one with your adviser to add
						information or evidence.
					</p>
					<Button
						href={`/student/inbox?about=${encodeURIComponent(`placement_request:${detail.slug}`)}`}
						variant="outline"
						class="min-h-11 w-full"
					>
						<HugeiconsIcon icon={Chat01Icon} data-icon="inline-start" aria-hidden="true" />
						Start conversation
					</Button>
				{:else}
					<p class="text-sm text-muted-foreground">
						No conversation is open for this request yet. You cannot add follow-up information
						until a conversation opens. Contact Admin if you need to update the request.
					</p>
				{/if}
			</Card.Content>
		</Card.Root>

		{#if open}
			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Submission alone changes nothing</Alert.Title>
				<Alert.Description class="text-foreground/80">
					{#if detail.kind === "placement_change"}
						Your placement stays as it is until your adviser records a decision.
					{:else}
						Your record stays as it is until Admin approves the request.
					{/if}
				</Alert.Description>
			</Alert.Root>
		{/if}
	</aside>
</div>
