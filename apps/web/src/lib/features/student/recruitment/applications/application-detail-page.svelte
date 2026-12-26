<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import { enhance } from "$app/forms";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { SubmitFunction } from "$app/forms";

	import {
		actionDataOf,
		actionErrorOf,
		actionFieldErrorOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { formatStudentDate, formatStudentDateTime } from "#lib/features/student/format.ts";

	import type {
		StudentApplicationDetail,
		StudentApplicationEvent,
		StudentInterviewSummary,
	} from "@catalyst-v2/core/applications";

	import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";
	import type { ApplicationDetailPageData } from "./types.ts";
	import {
		applicationStatusLabel,
		applicationStatusTone,
		interviewModeLabel,
		interviewStateLabel,
		offerStatusLabel,
		timelineKindLabel
	} from "./view.ts";
	import WithdrawDialog from "./withdraw-dialog.svelte";

	interface Props {
		data: ApplicationDetailPageData;
	}

	let { data }: Props = $props();

	let confirmBusy = $state(false);
	let confirmError = $state<string | null>(null);
	let rescheduleOpen = $state(false);
	let rescheduleBusy = $state(false);
	let rescheduleError = $state<string | null>(null);
	let rescheduleFieldError = $state<string | null>(null);
	let rescheduleReasonId = $props.id();

	const actorLabel = (role: string) => {
		if (role === "student") {
			return "You";
		}

		if (role === "company_representative") {
			return "Company Representative";
		}

		if (role === "adviser") {
			return "Adviser";
		}

		if (role === "admin") {
			return "Admin";
		}

		return "System";
	};

	const handleConfirm: SubmitFunction = () => {
		confirmBusy = true;
		confirmError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				confirmBusy = false;
				confirmError =
					actionErrorOf(payload) ??
					"Could not confirm attendance. Try again.";

				return;
			}

			if (result.type === "error") {
				confirmBusy = false;
				confirmError = "Could not confirm attendance. Try again.";

				return;
			}

			confirmBusy = false;
			await update();
		};
	};

	const handleReschedule: SubmitFunction = () => {
		rescheduleBusy = true;
		rescheduleError = null;
		rescheduleFieldError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				rescheduleBusy = false;
				rescheduleError =
					actionErrorOf(payload) ??
					"Could not send the reschedule request. Try again.";
				rescheduleFieldError =
					actionFieldErrorOf(payload, "reason") ?? null;

				return;
			}

			if (result.type === "error") {
				rescheduleBusy = false;
				rescheduleError = "Could not send the reschedule request. Try again.";

				return;
			}

			rescheduleBusy = false;
			rescheduleOpen = false;
			await update();
		};
	};

	const eventReason = (event: StudentApplicationEvent) =>
		event.reason !== null &&
		event.reason.trim().length > 0 &&
		event.reason !== event.detail
			? event.reason
			: null;

	let rescheduleRoundId = $state("");
	let alternativeBusy = $state<string | null>(null);
	let alternativeError = $state<string | null>(null);

	const interviewsFor = (application: StudentApplicationDetail) => {
		if (application.interviews && application.interviews.length > 0) {
			return application.interviews;
		}

		if (application.interview === null) {
			return [];
		}

		return [application.interview];
	};

	const roundCanConfirm = (
		round: StudentInterviewSummary | null,
		canWithdraw: boolean
	) =>
		round !== null &&
		round.cancelled !== true &&
		!round.confirmed &&
		!round.pendingReschedule &&
		canWithdraw;

	const roundCanRequest = (
		round: StudentInterviewSummary | null,
		canWithdraw: boolean
	) =>
		round !== null &&
		round.cancelled !== true &&
		!round.pendingReschedule &&
		canWithdraw;

	const pendingRequestOf = (round: StudentInterviewSummary) =>
		round.rescheduleRequests.find(
			(request) =>
				request.status === "pending" ||
				request.status === "alternative_proposed"
		) ?? null;

	const rescheduleStatusLabel = (status: string | undefined) => {
		if (status === "approved") {
			return "Approved";
		}

		if (status === "alternative_proposed") {
			return "Alternative proposed";
		}

		if (status === "declined") {
			return "Declined";
		}

		if (status === "withdrawn") {
			return "Withdrawn";
		}

		if (status === "cancelled") {
			return "Cancelled";
		}

		return "Waiting for response";
	};

	const handleAlternative: (requestId: string) => SubmitFunction =
		(requestId) => () => {
		alternativeBusy = requestId;
		alternativeError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload =
					"data" in result && isActionRecord(result.data)
						? actionDataOf(result.data)
						: undefined;

				alternativeBusy = null;
				alternativeError =
					actionErrorOf(payload) ??
					"Could not answer the alternative time. Try again.";

				return;
			}

			if (result.type === "error") {
				alternativeBusy = null;
				alternativeError = "Could not answer the alternative time. Try again.";

				return;
			}

			alternativeBusy = null;
			await update();
		};
	};

	const openReschedule = (roundId: string) => {
		rescheduleRoundId = roundId;
		rescheduleOpen = true;
	};
</script>

{#if data.kind === "error"}
	<FeedbackState
		kind="error"
		title="We could not load this application"
		description={data.message}
		href="/student/applications"
		actionLabel="Back to applications"
	/>
{:else}
	{@const application = data.application}
	{@const interview = application.interview}
	{@const interviews = interviewsFor(application)}
	<div class="flex flex-col gap-5">
		<PageHeader
			title={application.postingTitle}
			description={`${application.companyName}${application.branchName ? ` · ${application.branchName}` : ""} · Attempt ${application.attemptNumber} · Submitted ${formatStudentDateTime(application.submittedAt)}`}
		>
			<Button href="/student/applications" variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
				My applications
			</Button>
			<Button
				href={`/student/inbox?about=internship_application:${encodeURIComponent(application.applicationId)}`}
				variant="outline"
			>
				Open conversation
			</Button>
			{#if application.pendingOfferId !== null}
				<Button href={`/student/offers/${application.pendingOfferId}`}>
					Respond to offer
					<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
				</Button>
			{/if}
		</PageHeader>

		<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="application-status-heading">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<h2 id="application-status-heading" class="text-base font-semibold text-foreground">
						Application status
					</h2>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						<StatusBadge
							label={applicationStatusLabel(application.status)}
							tone={applicationStatusTone(application.status)}
						/>
						<span class="text-sm text-muted-foreground">Next actor: {application.nextActor}</span>
					</div>
					<p class="mt-2 text-sm leading-5 text-muted-foreground">
						{application.nextStepNote ?? "No automatic next step is pending on this attempt."}
						{#if application.nextStepAt !== null}
							· Due {formatPhilippineDateTime(application.nextStepAt)}
						{/if}
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					{#if application.postingVisible}
						<Button href={`/student/postings/${application.postingSlug}`} variant="outline" size="sm" class="min-h-9">
							View internship posting
						</Button>
					{:else}
						<Badge variant="outline">Posting closed or hidden</Badge>
					{/if}
					{#if application.canWithdraw}
						<WithdrawDialog
							action="?/withdraw"
							applicationId={application.applicationId}
							companyName={application.companyName}
							role={application.postingTitle}
							variant="destructive"
							triggerLabel="Withdraw application"
						/>
					{/if}
				</div>
			</div>
			{#if !application.postingVisible}
				<p class="mt-2 text-sm text-muted-foreground">
					{application.postingTitle} at {application.companyName} is no longer accepting new applications. This attempt and its history stay visible.
				</p>
			{/if}

			<dl class="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-border bg-background p-3 text-sm sm:grid-cols-3">
				<div>
					<dt class="text-xs text-muted-foreground">Submitted</dt>
					<dd class="mt-0.5 font-medium text-foreground">
						{formatStudentDateTime(application.submittedAt)}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Program</dt>
					<dd class="mt-0.5 font-medium text-foreground">
						{application.programCode} · Year {application.yearLevel}
					</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Location</dt>
					<dd class="mt-0.5 font-medium text-foreground">{application.location}</dd>
				</div>
			</dl>

			{#if application.rejectionReason}
				<Alert.Root variant="destructive" class="mt-4">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Reason for the decision</Alert.Title>
					<Alert.Description>{application.rejectionReason}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if application.withdrawalReason}
				<Alert.Root class="mt-4">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Your withdrawal reason</Alert.Title>
					<Alert.Description>{application.withdrawalReason}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if !application.canWithdraw && application.status === "offer_accepted"}
				<p class="mt-3 text-xs text-muted-foreground">
					Withdrawal is unavailable after placement confirmation. Use placement cancellation or termination options when available.
				</p>
			{/if}
		</section>

		{#if application.placementConfirmation !== null}
			{@const confirmation = application.placementConfirmation}
			<section class="rounded-xl border border-state-success-ink/40 bg-card p-4" aria-labelledby="placement-confirmed-heading">
				<Alert.Root class="border-state-success-ink/30 bg-state-success-soft">
					<HugeiconsIcon icon={Tick02Icon} aria-hidden="true" />
					<Alert.Title>Placement confirmed</Alert.Title>
					<Alert.Description>
						One placement was created for {application.companyName} — {application.postingTitle}. Attendance stays locked until the adviser clears your initial requirements folder.
					</Alert.Description>
				</Alert.Root>
				<h2 id="placement-confirmed-heading" class="mt-4 text-base font-semibold text-foreground">
					Next steps after accepting the offer
				</h2>
				<dl class="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-xs text-muted-foreground">Employer and role</dt>
						<dd class="mt-0.5 font-medium text-foreground">
							{application.companyName} — {application.postingTitle}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Adviser</dt>
						<dd class="mt-0.5 font-medium text-foreground">
							{confirmation.adviserName ?? "Adviser not assigned yet"}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Target hours</dt>
						<dd class="mt-0.5 font-medium text-foreground">
							{confirmation.requiredHoursSnapshot} hours
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Initial requirements</dt>
						<dd class="mt-0.5 font-medium text-foreground">
							Pending requirements and clearance. Do not start work yet.
						</dd>
					</div>
				</dl>
				<p class="mt-3 text-sm text-muted-foreground">
					Affected records: closed {confirmation.counts.competingApplicationsClosed} competing {confirmation.counts.competingApplicationsClosed === 1 ? "application" : "applications"}, withdrew {confirmation.counts.competingOffersWithdrawn} {confirmation.counts.competingOffersWithdrawn === 1 ? "offer" : "offers"} and closed {confirmation.counts.externalRequestsClosed} external {confirmation.counts.externalRequestsClosed === 1 ? "request" : "requests"}.
				</p>
				<Button href="/student/placement" class="mt-4 min-h-9">
					Open My placement
					<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
				</Button>
			</section>
		{/if}

		{#if application.previousAttempts.length > 0}
			<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="previous-attempts-heading">
				<h2 id="previous-attempts-heading" class="text-base font-semibold text-foreground">
					Previous attempts
				</h2>
				<ul class="mt-3 flex flex-col gap-2">
					{#each application.previousAttempts.toSorted((left, right) => right.attemptNumber - left.attemptNumber) as attempt (attempt.applicationId)}
						<li class="rounded-lg border border-border bg-background p-3">
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div>
									<p class="text-sm font-medium text-foreground">
										Attempt {attempt.attemptNumber} · {applicationStatusLabel(attempt.outcome)}
									</p>
									<p class="mt-0.5 text-xs text-muted-foreground">
										Submitted {formatStudentDateTime(attempt.submittedAt)}
									</p>
									{#if attempt.rejectionReason}
										<p class="mt-1 text-sm text-muted-foreground">Reason: {attempt.rejectionReason}</p>
									{/if}
									{#if attempt.withdrawalReason}
										<p class="mt-1 text-sm text-muted-foreground">Withdrawal reason: {attempt.withdrawalReason}</p>
									{/if}
								</div>
								<Button href={`/student/applications/${attempt.applicationId}`} variant="outline" size="sm" class="min-h-9">
									View attempt
								</Button>
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if application.status === "rejected" || application.status === "withdrawn"}
			<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="reapply-heading">
				<h2 id="reapply-heading" class="text-base font-semibold text-foreground">Reapplication</h2>
				{#if application.reapply.allowed && application.reapply.href}
					<Alert.Root class="mt-3 border-state-success-ink/30 bg-state-success-soft">
						<HugeiconsIcon icon={Tick02Icon} aria-hidden="true" />
						<Alert.Title>You may apply again</Alert.Title>
						<Alert.Description>{application.reapply.reason}</Alert.Description>
					</Alert.Root>
					<Button href={application.reapply.href} class="mt-3 min-h-9">
						{application.reapply.label}
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					</Button>
				{:else}
					<Alert.Root class="mt-3">
						<Alert.Title>You cannot reapply to this posting</Alert.Title>
						<Alert.Description>{application.reapply.reason || "This attempt cannot be repeated."}</Alert.Description>
					</Alert.Root>
				{/if}
			</section>
		{/if}

		{#if application.offer !== null}
			<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="offer-heading">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 id="offer-heading" class="text-base font-semibold text-foreground">Offer</h2>
						<dl class="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
							<div>
								<dt class="text-xs text-muted-foreground">Offer status</dt>
								<dd class="mt-0.5 font-medium text-foreground">
									{offerStatusLabel(application.offer.status)}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Response deadline</dt>
								<dd class="mt-0.5 font-medium text-foreground">
									{formatPhilippineDateTime(application.offer.deadline)}
								</dd>
							</div>
						</dl>
					</div>
					<div class="flex flex-wrap items-center gap-2">
						{#if application.pendingOfferId !== null}
							<Button href={application.offer.href} class="min-h-9">Respond to offer</Button>
							<Button href={`/student/offers/compare?offers=${application.offer.id}`} variant="outline" class="min-h-9">
								Compare offers
							</Button>
						{:else}
							<Button href={application.offer.href} variant="outline" class="min-h-9">
								View offer
							</Button>
						{/if}
					</div>
				</div>
			</section>
		{/if}

		{#if interviews.length > 0}
			<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="interview-heading">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h2 id="interview-heading" class="text-base font-semibold text-foreground">Interviews</h2>
						<p class="mt-1 text-sm text-muted-foreground">
							Each round keeps its own time, mode, RSVP and attendance. Times show in Philippine time.
						</p>
					</div>
				</div>

				{#each interviews as round, index (round.id ?? `${round.roundNumber ?? index}-${round.scheduledAt}`)}
					{@const pendingRequest = pendingRequestOf(round)}
					<article class="mt-4 rounded-lg border border-border bg-background p-3" aria-labelledby={`interview-round-${round.id ?? index}`}>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div>
								<h3 id={`interview-round-${round.id ?? index}`} class="text-sm font-semibold text-foreground">
									{round.title ?? `Round ${round.roundNumber ?? index + 1}`}
								</h3>
								<div class="mt-1 flex flex-wrap items-center gap-2">
									<StatusBadge
										label={interviewStateLabel(round) ?? "Interview scheduled"}
										tone={round.cancelled ? "neutral" : round.attendanceOutcome === "completed" ? "success" : round.pendingReschedule ? "attention" : round.confirmed ? "success" : "active"}
									/>
									<span class="text-xs text-muted-foreground">
										{interviewModeLabel(round.mode)} · {formatPhilippineDateTime(round.scheduledAt)} · {round.durationMinutes ?? 30} minutes
									</span>
								</div>
							</div>
							<div class="flex flex-wrap items-center gap-2">
								{#if roundCanConfirm(round, application.canWithdraw)}
									<form method="POST" action="?/confirmInterview" novalidate use:enhance={handleConfirm}>
										<input type="hidden" name="applicationId" value={application.applicationId} />
										<input type="hidden" name="interviewId" value={round.id ?? ""} />
										<Button type="submit" disabled={confirmBusy} aria-busy={confirmBusy} class="min-h-9">
											{#if confirmBusy}
												<Spinner data-icon="inline-start" />
											{:else}
												<HugeiconsIcon icon={Tick02Icon} data-icon="inline-start" aria-hidden="true" />
											{/if}
											{confirmBusy ? "Confirming presence…" : "Confirm attendance"}
										</Button>
									</form>
								{/if}
								{#if roundCanRequest(round, application.canWithdraw) && round.id}
									<Button type="button" variant="outline" class="min-h-9" onclick={() => openReschedule(round.id ?? "")}>
										Request another time
									</Button>
								{/if}
							</div>
						</div>

						{#if confirmError && interview?.id === round.id}
							<Alert.Root variant="destructive" class="mt-3">
								<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
								<Alert.Title>We could not confirm attendance</Alert.Title>
								<Alert.Description>{confirmError}</Alert.Description>
							</Alert.Root>
						{/if}

						<dl class="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-border bg-card p-3 text-sm sm:grid-cols-2">
							<div>
								<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
									<HugeiconsIcon icon={Calendar03Icon} class="size-3.5" aria-hidden="true" />
									Scheduled time
								</dt>
								<dd class="mt-0.5 font-medium text-foreground">{formatPhilippineDateTime(round.scheduledAt)}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Mode and duration</dt>
								<dd class="mt-0.5 font-medium text-foreground">
									{interviewModeLabel(round.mode)} · {round.durationMinutes ?? 30} minutes
								</dd>
							</div>
							{#if round.originalStartsAt && round.originalStartsAt !== round.scheduledAt}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Original appointment</dt>
									<dd class="mt-0.5 text-sm text-muted-foreground">
										Originally {formatPhilippineDateTime(round.originalStartsAt)}. Changed {round.scheduleVersion && round.scheduleVersion > 1 ? `${round.scheduleVersion - 1} time(s)` : "after approval"}.
									</dd>
								</div>
							{/if}
							{#if round.mode === "onsite" && round.location}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Location</dt>
									<dd class="mt-0.5 text-sm whitespace-pre-line text-foreground">{round.location}</dd>
								</div>
							{/if}
							{#if round.mode === "phone" && round.phoneContact}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Phone instructions</dt>
									<dd class="mt-0.5 text-sm whitespace-pre-line text-foreground">{round.phoneContact}</dd>
								</div>
							{/if}
							{#if round.mode === "video" && round.videoLink}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Video meeting link</dt>
									<dd class="mt-0.5 text-sm break-all text-foreground">{round.videoLink}</dd>
								</div>
							{/if}
							{#if round.instructions ?? round.notes}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Details and instructions</dt>
									<dd class="mt-0.5 text-sm leading-5 whitespace-pre-line text-foreground">{round.instructions ?? round.notes}</dd>
								</div>
							{/if}
							<div>
								<dt class="text-xs text-muted-foreground">RSVP</dt>
								<dd class="mt-0.5 font-medium text-foreground">
									{round.confirmed ? `Confirmed ${round.confirmedAt ? formatStudentDateTime(round.confirmedAt) : ""}` : "Optional and not yet answered"}
								</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Actual attendance</dt>
								<dd class="mt-0.5 font-medium text-foreground">
									{#if round.attendanceOutcome === "completed"}
										Completed{round.attendanceRecordedAt ? ` ${formatStudentDateTime(round.attendanceRecordedAt)}` : ""}
									{:else if round.attendanceOutcome === "absent"}
										Absent{round.attendanceRecordedAt ? ` ${formatStudentDateTime(round.attendanceRecordedAt)}` : ""}
									{:else}
										Not recorded
									{/if}
								</dd>
							</div>
							{#if round.attendanceNote}
								<div class="sm:col-span-2">
									<dt class="text-xs text-muted-foreground">Attendance note</dt>
									<dd class="mt-0.5 text-sm text-foreground">{round.attendanceNote}</dd>
								</div>
							{/if}
						</dl>

						{#if round.overlapWarnings?.studentConflict}
							<Alert.Root class="mt-3 border-state-warning-ink/30 bg-state-warning-soft">
								<Alert.Title>Overlap with another interview</Alert.Title>
								<Alert.Description>You have another interview scheduled at an overlapping time. Check your schedule and request a new time if needed.</Alert.Description>
							</Alert.Root>
						{/if}

						{#if round.cancelled}
							<Alert.Root class="mt-3">
								<Alert.Title>This interview was cancelled</Alert.Title>
								<Alert.Description>{round.cancelReason ?? "The interview is no longer scheduled. Open Catalyst to review your application."}</Alert.Description>
							</Alert.Root>
						{/if}

						{#if pendingRequest && !round.cancelled}
							<Alert.Root class="mt-3 border-state-warning-ink/30 bg-state-warning-soft">
								<Alert.Title>
									{pendingRequest.status === "alternative_proposed" ? "Employer proposed another time" : "Reschedule request waiting for the employer"}
								</Alert.Title>
								<Alert.Description>
									{#if pendingRequest.status === "alternative_proposed" && pendingRequest.alternativeStartsAt}
										The employer proposed {formatPhilippineDateTime(pendingRequest.alternativeStartsAt)}. The original time {formatPhilippineDateTime(round.scheduledAt)} remains until you accept.
									{:else}
										The original schedule on {formatPhilippineDateTime(round.scheduledAt)} remains in place until the employer approves a change.
									{/if}
								</Alert.Description>
								{#if pendingRequest.status === "alternative_proposed" && pendingRequest.id}
									<form method="POST" action="?/respondAlternative" class="mt-3 flex flex-col gap-2" use:enhance={handleAlternative(pendingRequest.id)}>
										<input type="hidden" name="requestId" value={pendingRequest.id} />
										<Field.Field>
											<Field.FieldLabel for={`alternative-reason-${pendingRequest.id}`}>Reason for declining (optional)</Field.FieldLabel>
											<Textarea id={`alternative-reason-${pendingRequest.id}`} name="reason" rows={2} maxlength={500} />
										</Field.Field>
										{#if alternativeError}
											<p class="text-sm text-destructive">{alternativeError}</p>
										{/if}
										<div class="flex flex-wrap gap-2">
											<Button type="submit" name="response" value="accept" disabled={alternativeBusy === pendingRequest.id} aria-busy={alternativeBusy === pendingRequest.id}>
												{alternativeBusy === pendingRequest.id ? "Saving…" : "Accept alternative time"}
											</Button>
											<Button type="submit" name="response" value="decline" variant="outline" disabled={alternativeBusy === pendingRequest.id}>
												Decline alternative
											</Button>
										</div>
									</form>
								{/if}
							</Alert.Root>
						{/if}

						{#if round.rescheduleRequests.length > 0}
							<div class="mt-4">
								<h4 class="text-sm font-semibold text-foreground">Reschedule history</h4>
								<ul class="mt-2 flex flex-col gap-2">
									{#each round.rescheduleRequests as item, requestIndex (item.id ?? requestIndex)}
										<li class="rounded-lg border border-border bg-card p-3 text-sm">
											<p class="text-xs text-muted-foreground">
												{rescheduleStatusLabel(item.status)} · Requested {formatStudentDateTime(item.requestedAt)}
											</p>
											<p class="mt-1 text-foreground">{item.reason ?? "No reason recorded."}</p>
											{#if item.status === "alternative_proposed" && item.alternativeStartsAt}
												<p class="mt-1 text-xs text-muted-foreground">Proposed time: {formatPhilippineDateTime(item.alternativeStartsAt)}</p>
											{/if}
											{#if item.decisionReason}
												<p class="mt-1 text-xs text-muted-foreground">Decision reason: {item.decisionReason}</p>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
						{/if}
					</article>
				{/each}

				<Dialog.Root bind:open={rescheduleOpen}>
					<Dialog.Content class="max-w-md">
						<Dialog.Header>
							<Dialog.Title>Request a new interview time</Dialog.Title>
							<Dialog.Description>
								The original schedule stays until the employer approves a change. You can suggest an optional alternative time.
							</Dialog.Description>
						</Dialog.Header>
						<form method="POST" action="?/rescheduleInterview" novalidate class="mt-4 flex flex-col gap-4" use:enhance={handleReschedule}>
							<input type="hidden" name="applicationId" value={application.applicationId} />
							<input type="hidden" name="interviewId" value={rescheduleRoundId} />
							{#if rescheduleError}
								<Alert.Root variant="destructive">
									<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
									<Alert.Title>We could not send the request</Alert.Title>
									<Alert.Description>{rescheduleError}</Alert.Description>
								</Alert.Root>
							{/if}
							<Field.Field data-invalid={rescheduleFieldError !== null}>
								<Field.FieldLabel for={rescheduleReasonId}>Reason for reschedule</Field.FieldLabel>
								<Textarea
									id={rescheduleReasonId}
									name="reason"
									rows={3}
									maxlength={500}
									aria-invalid={rescheduleFieldError !== null}
									placeholder="Explain the conflict with the scheduled time."
								/>
								{#if rescheduleFieldError}
									<Field.FieldError>{rescheduleFieldError}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for={`reschedule-alternative-${rescheduleReasonId}`}>Suggested alternative time (optional)</Field.FieldLabel>
								<Input id={`reschedule-alternative-${rescheduleReasonId}`} name="proposedStartsAt" type="datetime-local" />
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for={`reschedule-duration-${rescheduleReasonId}`}>Alternative duration in minutes (optional)</Field.FieldLabel>
								<Input id={`reschedule-duration-${rescheduleReasonId}`} name="proposedDurationMinutes" type="number" min={5} max={480} />
							</Field.Field>
							<div class="flex flex-wrap justify-end gap-2">
								<Dialog.Close>
									{#snippet child({ props })}
										<Button {...props} type="button" variant="outline" disabled={rescheduleBusy}>
											Cancel
										</Button>
									{/snippet}
								</Dialog.Close>
								<Button type="submit" disabled={rescheduleBusy} aria-busy={rescheduleBusy}>
									{#if rescheduleBusy}
										<Spinner data-icon="inline-start" />
									{/if}
									{rescheduleBusy ? "Sending request…" : "Send reschedule request"}
								</Button>
							</div>
						</form>
					</Dialog.Content>
				</Dialog.Root>
			</section>
		{/if}

		{#if application.submittedTerms !== null}
			{@const terms = application.submittedTerms}
			<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="submitted-terms-heading">
				<h2 id="submitted-terms-heading" class="text-base font-semibold text-foreground">
					Submitted terms and selected branch
				</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					These are the shared terms and workplace saved when you submitted this attempt. Later posting corrections do not alter them.
				</p>
				<dl class="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-xs text-muted-foreground">Employer and role</dt>
						<dd class="mt-0.5 font-medium text-foreground">{terms.companyName} — {terms.title}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Selected branch</dt>
						<dd class="mt-0.5 font-medium text-foreground">{terms.branchName ?? terms.location}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Application deadline</dt>
						<dd class="mt-0.5 font-medium text-foreground">{formatStudentDate(terms.deadline)} Philippine time</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Expected start</dt>
						<dd class="mt-0.5 font-medium text-foreground">{formatStudentDate(terms.expectedStartDate)}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Work arrangement</dt>
						<dd class="mt-0.5 font-medium text-foreground">{terms.workArrangement}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Program</dt>
						<dd class="mt-0.5 font-medium text-foreground">{terms.programLabel}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-xs text-muted-foreground">Shared description</dt>
						<dd class="mt-0.5 whitespace-pre-line text-foreground">{terms.description}</dd>
					</div>
					{#if terms.responsibilities}
						<div class="sm:col-span-2">
							<dt class="text-xs text-muted-foreground">Responsibilities</dt>
							<dd class="mt-0.5 whitespace-pre-line text-foreground">{terms.responsibilities}</dd>
						</div>
					{/if}
					{#if terms.qualifications}
						<div class="sm:col-span-2">
							<dt class="text-xs text-muted-foreground">Qualifications</dt>
							<dd class="mt-0.5 whitespace-pre-line text-foreground">{terms.qualifications}</dd>
						</div>
					{/if}
					{#if terms.applicationRequirements.length > 0}
						<div class="sm:col-span-2">
							<dt class="text-xs text-muted-foreground">Posting document requirements</dt>
							<dd class="mt-0.5 flex flex-wrap gap-1.5">
								{#each terms.applicationRequirements as requirement (requirement.key)}
									<Badge variant="secondary">{requirement.label}</Badge>
								{/each}
							</dd>
						</div>
					{/if}
				</dl>
			</section>
		{/if}

		<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="documents-heading">
			<h2 id="documents-heading" class="text-base font-semibold text-foreground">
				Submitted documents and message
			</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				These are the exact versions the employer received. Later library changes do not alter them.
			</p>
			<ul class="mt-4 flex flex-col gap-3">
				{#each application.submittedDocuments as document (document.id + document.kind)}
					<li class="rounded-lg border border-border bg-background p-3">
						<p class="flex items-center gap-2 text-sm font-medium text-foreground">
							<HugeiconsIcon icon={File02Icon} class="size-4" aria-hidden="true" />
							{document.label}
						</p>
						<p class="mt-1 break-all text-sm text-foreground">{document.fileName}</p>
						<p class="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
							<HugeiconsIcon icon={Clock01Icon} class="size-3.5" aria-hidden="true" />
							Uploaded {formatStudentDateTime(document.uploadedAt)}
						</p>
						<Button href={document.downloadHref} variant="outline" size="sm" class="mt-2 min-h-9">
							Download submitted {document.label.toLowerCase()}
						</Button>
					</li>
				{:else}
					<li class="rounded-lg border border-border bg-background p-3 text-sm text-muted-foreground">
						No submitted document snapshot is recorded.
					</li>
				{/each}
			</ul>

			<Separator class="my-4" />

			<h3 class="text-sm font-semibold text-foreground">Your message</h3>
			{#if application.coverNote && application.coverNote.trim().length > 0}
				<p class="mt-2 text-sm leading-6 whitespace-pre-line text-foreground">
					{application.coverNote}
				</p>
			{:else}
				<p class="mt-1 text-sm text-muted-foreground">No message was added.</p>
			{/if}

			<Separator class="my-4" />

			<h3 class="text-sm font-semibold text-foreground">Consent and sharing record</h3>
			<ul class="mt-2 flex flex-col gap-2 text-sm text-foreground">
				<li>
					{application.consentText}
					<span class="block text-xs text-muted-foreground">
						Recorded {formatStudentDateTime(application.consentAt)}
					</span>
				</li>
				{#if application.acknowledgmentText && application.acknowledgedAt}
					<li>
						{application.acknowledgmentText}
						<span class="block text-xs text-muted-foreground">
							Recorded {formatStudentDateTime(application.acknowledgedAt)}
						</span>
					</li>
				{/if}
			</ul>
		</section>

		<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="timeline-heading">
			<h2 id="timeline-heading" class="text-base font-semibold text-foreground">
				Application timeline
			</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Recorded events for this attempt, oldest first. Employer notes stay private unless shared as feedback.
			</p>
			{#if application.timeline.length === 0}
				<p class="mt-3 text-sm text-muted-foreground">No timeline events recorded yet.</p>
			{:else}
				<ol class="mt-4 flex flex-col gap-3">
					{#each application.timeline as event, index (event.action + event.occurredAt + index)}
						{@const reason = eventReason(event)}
						<li class="rounded-lg border border-border bg-background p-3">
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div class="min-w-0">
									<div class="flex flex-wrap items-center gap-2">
										<Badge variant="outline">{timelineKindLabel(event.kind)}</Badge>
										<p class="text-sm font-medium text-foreground">{event.title}</p>
									</div>
									<p class="mt-1 text-xs text-muted-foreground">
										{formatStudentDateTime(event.occurredAt)} · {actorLabel(event.actorRole)}{#if event.actorName} · {event.actorName}{/if}
									</p>
								</div>
							</div>
							{#if event.detail}
								<p class="mt-2 text-sm leading-5 text-foreground/90">{event.detail}</p>
							{/if}
							{#if reason}
								<p class="mt-1 text-sm leading-5 text-muted-foreground">Reason: {reason}</p>
							{/if}
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	</div>
{/if}
