<script lang="ts">
	import Chat01Icon from "@hugeicons/core-free-icons/Chat01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { ConcernDetail } from "@catalyst-v2/core/requests";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import {
		formatStudentDateTime,
		studentStatusLabel,
	} from "#lib/features/student/format.ts";

	import { requestStatusTone } from "#lib/features/student/account/requests/helpers.ts";

	interface Props {
		concern: ConcernDetail;
	}

	let { concern }: Props = $props();

	const open = $derived(concern.statusGroup === "open");

	const hasOutcome = $derived(
		concern.status === "resolved" || concern.status === "dismissed"
	);

	const reviewStep = $derived.by(() => {
		if (concern.status === "submitted") {
			return "Waiting for authorized case staff to review.";
		}

		if (concern.status === "under_investigation") {
			return "Authorized case staff are investigating.";
		}

		return "Review completed.";
	});

	const outcomeStep = $derived.by(() => {
		if (!hasOutcome) {
			return "Not recorded yet.";
		}

		if (concern.resolvedAt === null) {
			return concern.statusLabel;
		}

		return `${concern.statusLabel} ${formatStudentDateTime(concern.resolvedAt)}.`;
	});

	const tone = $derived(requestStatusTone("concern", concern.status));
</script>

<div class="flex flex-col gap-6">
	<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
		<HugeiconsIcon icon={TriangleAlertIcon} aria-hidden="true" />
		<Alert.Title>If you are in immediate danger</Alert.Title>
		<Alert.Description class="text-foreground/80">
			<p>
				Reports may not be read immediately. Move to a safe place and contact local emergency
				services or a trusted adult now.
			</p>
			{#if concern.urgentContacts.length > 0}
				<ul class="mt-2 flex list-disc flex-col gap-1 ps-4">
					{#each concern.urgentContacts as contact (contact.label + ":" + contact.contact)}
						<li>
							<span class="font-medium">{contact.label}:</span>
							{contact.contact}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-1">
					No school urgent contact is listed here. Contact your adviser, the OJT office or
					local emergency services.
				</p>
			{/if}
		</Alert.Description>
	</Alert.Root>

	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={LockIcon} aria-hidden="true" />
		<Alert.Title>Who can see this concern</Alert.Title>
		<Alert.Description class="text-foreground/80">
			<p>
				Only you and authorized school case staff can access this concern and its updates.
				Your employer and other students cannot see it. Internal case notes are not shown.
			</p>
			<p>
				This report is not anonymous. Confidentiality is not absolute where school policy or
				the law requires action.
			</p>
		</Alert.Description>
	</Alert.Root>

	<div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
		<div class="flex min-w-0 flex-col gap-4">
			<Card.Root>
				<Card.Header>
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<Card.Title class="text-base">Concern details</Card.Title>
							<Card.Description>
								{concern.companyName}
								{#if concern.placementTitle}
									· {concern.placementTitle}
								{/if}
							</Card.Description>
						</div>
						<StatusBadge label={concern.statusLabel} {tone} />
					</div>
				</Card.Header>
				<Card.Content class="flex flex-col gap-5">
					<dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
						<div>
							<dt class="text-xs text-muted-foreground">Company</dt>
							<dd class="font-medium break-words text-foreground">
								{concern.companyName}
							</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Submitted</dt>
							<dd class="text-foreground">{formatStudentDateTime(concern.createdAt)}</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Responsible office</dt>
							<dd class="text-foreground">{concern.office}</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Reference</dt>
							<dd class="font-mono text-xs break-all text-foreground">{concern.slug}</dd>
						</div>
					</dl>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Subject</h2>
						<p class="text-base font-medium break-words text-foreground">
							{concern.subject}
						</p>
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">What you reported</h2>
						<p class="text-sm leading-6 break-words whitespace-pre-wrap text-foreground">
							{concern.details}
						</p>
					</section>

					<section class="flex flex-col gap-2 border-t border-border pt-4">
						<h2 class="text-sm font-semibold text-foreground">Outcome</h2>
						{#if hasOutcome}
							<div class="flex flex-wrap items-center gap-2">
								<StatusBadge label={concern.statusLabel} {tone} />
								{#if concern.resolvedAt}
									<span class="text-xs text-muted-foreground tabular-nums">
										Recorded {formatStudentDateTime(concern.resolvedAt)}
									</span>
								{/if}
							</div>
							{#if concern.resolutionReason}
								<p class="text-sm leading-6 break-words whitespace-pre-wrap text-foreground">
									{concern.resolutionReason}
								</p>
							{:else}
								<p class="text-sm text-muted-foreground">
									No outcome reason was recorded.
								</p>
							{/if}
						{:else}
							<p class="text-sm text-muted-foreground">
								No outcome is recorded yet. Authorized school case staff record the outcome
								here when the case is resolved or dismissed.
							</p>
						{/if}
					</section>
				</Card.Content>
			</Card.Root>
		</div>

		<aside class="flex min-w-0 flex-col gap-4">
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
									{formatStudentDateTime(concern.createdAt)}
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
								class="mt-1 grid size-5 shrink-0 place-items-center rounded-full {hasOutcome
									? 'bg-state-info-soft text-state-info-ink'
									: 'bg-muted text-muted-foreground'}"
								aria-hidden="true"
							>
								<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-3.5" />
							</span>
							<div class="min-w-0">
								<p class="text-sm font-medium text-foreground">Outcome</p>
								<p class="text-xs text-muted-foreground">{outcomeStep}</p>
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
					{#if concern.thread}
						<p class="text-sm text-muted-foreground">
							Messages and attachments for this concern stay with authorized participants.
							Conversation status: {studentStatusLabel(concern.thread.status)}.
						</p>
						<Button
							href={`/student/inbox/${encodeURIComponent(concern.thread.slug)}`}
							variant="outline"
							class="min-h-11 w-full"
						>
							<HugeiconsIcon icon={Chat01Icon} data-icon="inline-start" aria-hidden="true" />
							Open conversation
						</Button>
					{:else}
						<p class="text-sm text-muted-foreground">
							No case conversation is open yet. Authorized case staff can open one when they
							are assigned. You can add information then or contact the OJT office.
						</p>
					{/if}
				</Card.Content>
			</Card.Root>

			<Alert.Root class="border-border bg-muted/40 text-foreground">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Case access and withdrawal</Alert.Title>
				<Alert.Description>
					<p>
						Only you and authorized school case staff can read this case. Employers and other
						students have no access.
					</p>
					<p>
						Withdrawing a concern is not available in this portal yet. Contact the OJT
						office or your adviser if you need to correct or withdraw this report.
					</p>
				</Alert.Description>
			</Alert.Root>

			<div class="flex flex-wrap gap-2">
				<Button href="/student/requests" variant="outline" class="min-h-11">
					Back to requests
				</Button>
				<Button href="/student/requests/new?type=concern" variant="outline" class="min-h-11">
					Report another concern
				</Button>
			</div>
		</aside>
	</div>
</div>
