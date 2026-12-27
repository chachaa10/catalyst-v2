<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { enhance } from "$app/forms";
	import { page } from "$app/state";
	import type { SubmitFunction } from "$app/forms";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		actionErrorOf,
		actionFieldErrorsOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import {
		formatStudentDate,
		formatStudentDateTime,
	} from "#lib/features/student/format.ts";
	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import { cn } from "#lib/utils.js";

	import type { ExternalDetailPageData } from "./types.ts";
	import {
		adviserReviewMeta,
		companyModeLabel,
		companyReviewMeta,
		companySourceLabel,
		companyStatusLabel,
		externalStatusMeta,
		feedbackSectionLabels,
		firstAffectedStep,
		historyDetail,
		historyLabel,
		nextStepFor,
		progressFor,
		withdrawPreviousStatus,
	} from "./view.ts";

	interface Props {
		data: ExternalDetailPageData;
	}

	let { data }: Props = $props();

	const request = $derived(data.kind === "ready" ? data.request : null);

	const requestId = $derived(
		request?.slug ?? (page.params.request ? String(page.params.request) : "")
	);

	const detailHref = $derived(
		`/student/external/${encodeURIComponent(requestId)}`
	);

	let withdrawOpen = $state(false);
	let confirmOpen = $state(false);
	let reason = $state("");
	let acknowledged = $state(false);
	let pendingAction = $state<"withdraw" | "confirm" | "">("");
	let withdrawError = $state("");
	let confirmError = $state("");
	let fieldErrors = $state<Record<string, string>>({});

	const canWithdraw = $derived(
		request !== null &&
			["draft", "submitted", "under_review", "needs_revision", "approved"].includes(
				request.status
			)
	);

	const canEdit = $derived(
		request !== null &&
			(request.status === "draft" || request.status === "needs_revision")
	);

	const isApproved = $derived(request?.status === "approved");
	const isConfirmed = $derived(request?.status === "confirmed");

	const websiteHref = $derived.by(() => {
		const raw = request?.companyWebsite?.trim() ?? "";

		if (raw.length === 0) {
			return null;
		}

		const candidate = /^https?:\/\//iu.test(raw) ? raw : `https://${raw}`;

		return /^https?:\/\/[^\s]+$/iu.test(candidate) ? candidate : null;
	});

	const formatBytes = (bytes: number) => {
		if (bytes >= 1024 * 1024) {
			return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
		}

		if (bytes >= 1024) {
			return `${Math.round(bytes / 1024)} KB`;
		}

		return `${bytes} B`;
	};

	const progressStages = $derived(
		request === null ? [] : progressFor(request)
	);

	const stageClasses = (state: string) => {
		if (state === "done") {
			return "border-state-success-ink/30 bg-state-success-soft text-state-success-ink";
		}

		if (state === "attention") {
			return "border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink";
		}

		if (state === "current") {
			return "border-primary/30 bg-primary/5 text-foreground";
		}

		if (state === "ended") {
			return "border-border bg-muted/40 text-foreground";
		}

		return "border-border text-muted-foreground";
	};

	const withdrawEnhance: SubmitFunction = () => {
		pendingAction = "withdraw";
		withdrawError = "";

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				withdrawError =
					actionErrorOf(payload) ??
					"Could not withdraw the request. Try again.";
				pendingAction = "";

				return;
			}

			if (result.type === "error") {
				withdrawError = "Could not withdraw the request. Try again.";
				pendingAction = "";

				return;
			}

			pendingAction = "";
			withdrawOpen = false;
			await update();
		};
	};

	const confirmEnhance: SubmitFunction = () => {
		pendingAction = "confirm";
		confirmError = "";
		fieldErrors = {};

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				confirmError =
					actionErrorOf(payload) ??
					"Could not confirm the placement. Try again.";
				fieldErrors = actionFieldErrorsOf(payload);
				pendingAction = "";

				return;
			}

			if (result.type === "error") {
				confirmError = "Could not confirm the placement. Try again.";
				pendingAction = "";

				return;
			}

			pendingAction = "";
			confirmOpen = false;
			await update();
		};
	};
</script>

{#if data.kind === "error"}
	<div class="flex flex-col gap-5">
		<PageHeader
			title="External internship request"
			description="Track company verification, adviser review, corrections and confirmation."
		>
			<Button href="/student/external" variant="outline">
				<HugeiconsIcon
					icon={ArrowLeft01Icon}
					data-icon="inline-start"
					aria-hidden="true"
				/>
				Back to registrations
			</Button>
		</PageHeader>
		<FeedbackState
			kind="error"
			title="We could not load this registration"
			description={data.message}
			href={detailHref}
			actionLabel="Try again"
		/>
	</div>
{:else if request !== null}
	{@const statusMeta = externalStatusMeta(request.status)}
	{@const companyReview = companyReviewMeta(request.companyReviewStatus)}
	{@const adviserReview = adviserReviewMeta(
		request.status,
		request.companyReviewStatus,
		withdrawPreviousStatus(request)
	)}
	{@const next = nextStepFor({
		companyReviewStatus: request.companyReviewStatus,
		status: request.status,
	})}

	<div class="flex flex-col gap-6">
		<PageHeader
			title={request.companyName}
			description={`${request.positionTitle} · ${statusMeta.label}`}
		>
			<Button href="/student/external" variant="outline">
				<HugeiconsIcon
					icon={ArrowLeft01Icon}
					data-icon="inline-start"
					aria-hidden="true"
				/>
				Back to registrations
			</Button>
			{#if canEdit}
				<Button
					href={`/student/external/new?request=${encodeURIComponent(request.slug)}&step=${request.status === "needs_revision" ? firstAffectedStep(request) : 1}`}
				>
					{request.status === "needs_revision" ? "Continue request" : "Resume draft"}
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						data-icon="inline-end"
						aria-hidden="true"
					/>
				</Button>
			{/if}
		</PageHeader>

		{#if isConfirmed && request.confirmation}
			<Card class="border-state-success-ink/30 bg-state-success-soft">
				<CardHeader>
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div>
							<p class="text-xs font-semibold tracking-wide text-state-success-ink uppercase">
								Placement confirmed
							</p>
							<h2 class="mt-1 text-xl font-semibold">{request.companyName}</h2>
							<p class="text-sm text-muted-foreground">{request.positionTitle}</p>
						</div>
						<Button href="/student/placement">
							Open My placement
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								data-icon="inline-end"
								aria-hidden="true"
							/>
						</Button>
					</div>
				</CardHeader>
				<CardContent class="flex flex-col gap-4">
					<dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Adviser
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.placement?.adviserName ?? request.confirmation.adviserName ?? "Assigned by the school"}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Target hours
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium">
								{request.placement?.requiredHoursSnapshot ?? request.confirmation.requiredHoursSnapshot} hours
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Confirmed
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{formatStudentDateTime(request.confirmation.confirmedAt)}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Closed applications
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium">
								{request.confirmation.closedApplicationCount}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Withdrawn offers
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium">
								{request.confirmation.withdrawnOfferCount}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Closed external requests
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium">
								{request.confirmation.closedRequestCount}
							</dd>
						</div>
					</dl>
					<Alert.Root class="border-state-info-ink/30 bg-state-info-soft">
						<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
						<Alert.Title>Initial requirements and deployment clearance come next</Alert.Title>
						<Alert.Description>
							Your placement waits for initial requirements and adviser deployment
							clearance. Attendance stays locked until the school clears you to start.
							No posting capacity was used by this external placement.
						</Alert.Description>
					</Alert.Root>
				</CardContent>
			</Card>
		{/if}

		<Card>
			<CardHeader>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="flex min-w-0 items-start gap-3">
						<EmployerMark large name={request.companyName} />
						<div class="min-w-0">
							<div class="flex flex-wrap items-center gap-2">
								<StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
								<StatusBadge label={companyReview.label} tone={companyReview.tone} />
								<StatusBadge label={adviserReview.label} tone={adviserReview.tone} />
							</div>
							<p class="mt-2 text-sm text-muted-foreground">
								{companyModeLabel(request.companyMode)} ·
								{companySourceLabel(request.companySource)} ·
								{companyStatusLabel(request.companyStatus)}
							</p>
						</div>
					</div>
					<div class="max-w-md text-sm">
						<p class="font-medium text-foreground">{next.actor}</p>
						<p class="text-muted-foreground">{next.action}.</p>
					</div>
				</div>
			</CardHeader>
			<CardContent class="flex flex-col gap-5">
				<dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Submitted
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{request.submittedAt
								? formatStudentDateTime(request.submittedAt)
								: "Not submitted yet"}
						</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Last updated
						</dt>
						<dd class="mt-1 text-sm font-medium">
							{formatStudentDateTime(request.updatedAt)}
						</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Company verification
						</dt>
						<dd class="mt-1 text-sm font-medium">{companyReview.label}</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Adviser review
						</dt>
						<dd class="mt-1 text-sm font-medium">{adviserReview.label}</dd>
					</div>
				</dl>

				<div>
					<h2 class="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
						Progress
					</h2>
					<ol class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
						{#each progressStages as stage, index (stage.label)}
							<li
								class={cn("rounded-xl border p-3", stageClasses(stage.state))}
								aria-current={stage.current ? "step" : undefined}
							>
								<p class="flex items-center gap-2 text-sm font-medium">
									<span
										aria-hidden="true"
										class="grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold"
									>
										{index + 1}
									</span>
									{stage.label}
								</p>
								<p class="mt-1 text-xs opacity-90">{stage.detail}</p>
							</li>
						{/each}
					</ol>
				</div>
			</CardContent>
		</Card>

		{#if data.kind === "ready" && data.hostHistory.length > 0}
			<section class="grid gap-2 rounded-xl border p-5">
				<h2 class="font-semibold">Host verification history</h2>
				{#each data.hostHistory as entry, index (index)}
					<p class="whitespace-pre-line text-sm wrap-anywhere">{entry}</p>
				{/each}
			</section>
		{/if}
{#if request.feedback.length > 0}
			{@const feedbackIsPositive =
				request.status === "approved" || request.status === "confirmed"}
			{@const feedbackIsNegative = request.status === "rejected"}
			<Alert.Root
				class={cn(
					feedbackIsNegative
						? "border-state-danger-ink/30 bg-state-danger-soft"
						: feedbackIsPositive
							? "border-state-success-ink/30 bg-state-success-soft"
							: "border-state-warning-ink/30 bg-state-warning-soft"
				)}
			>
				<Alert.Title>
					{#if feedbackIsNegative}
						This attempt ended after review
					{:else if feedbackIsPositive}
						Reviewer decision reasons
					{:else}
						Reviewer feedback
					{/if}
				</Alert.Title>
				<Alert.Description>
					<ul class="flex flex-col gap-2">
						{#each request.feedback as entry, index (entry.source + index)}
							<li class="rounded-lg border border-border bg-card p-3 text-foreground">
								<p class="text-xs font-semibold tracking-wide uppercase">
									{entry.source === "adviser" ? "Adviser" : "Company Auditor"}
								</p>
								<p class="mt-1 text-sm">{entry.message}</p>
								{#if !feedbackIsPositive}
									<p class="mt-1 text-xs text-muted-foreground">
										Affected sections:
										{entry.sections
											.map((section) => feedbackSectionLabels[section] ?? section)
											.join(", ")}
									</p>
								{/if}
							</li>
						{/each}
					</ul>
				</Alert.Description>
			</Alert.Root>
			{#if request.status === "needs_revision"}
				<div class="flex flex-wrap items-center gap-2">
					<Button
						href={`/student/external/new?request=${encodeURIComponent(request.slug)}&step=${firstAffectedStep(request)}`}
					>
						Continue request
						<HugeiconsIcon
							icon={ArrowRight01Icon}
							data-icon="inline-end"
							aria-hidden="true"
						/>
					</Button>
					<p class="text-sm text-muted-foreground">
						Edit the affected sections, upload a new evidence version if needed and
						resubmit.
					</p>
				</div>
			{:else if request.status === "rejected"}
				<div class="flex flex-wrap items-center gap-2">
					<Button href="/student/external/new">
						Start a new request
						<HugeiconsIcon
							icon={ArrowRight01Icon}
							data-icon="inline-end"
							aria-hidden="true"
						/>
					</Button>
					<p class="text-sm text-muted-foreground">
						The rejected attempt stays in your history. A new request is allowed when
						no ongoing placement or request blocks it.
					</p>
				</div>
			{/if}
		{/if}

		{#if isApproved}
			<Card class="border-primary/30">
				<CardHeader>
					<h2 class="text-lg font-semibold">Approved terms for your confirmation</h2>
					<p class="mt-1 text-sm text-muted-foreground">
						Both reviews approved this request. Confirm only after you have read the
						terms and the competing records that will close.
					</p>
				</CardHeader>
				<CardContent class="flex flex-col gap-5">
					<dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Company
							</dt>
							<dd class="mt-1 text-sm font-medium">{request.companyName}</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Role
							</dt>
							<dd class="mt-1 text-sm font-medium">{request.positionTitle}</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Location and arrangement
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.workLocation} · Onsite
							</dd>
						</div>
						<div class="sm:col-span-2">
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Schedule
							</dt>
							<dd class="mt-1 text-sm font-medium">{request.schedule}</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Allowance
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.allowance || "Not stated"}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Expected dates
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.expectedStartDate
									? formatStudentDate(request.expectedStartDate)
									: "Not set"}
								to
								{request.expectedEndDate
									? formatStudentDate(request.expectedEndDate)
									: "Not set"}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Supervisor
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.supervisorName}
								{#if request.supervisorPosition}
									· {request.supervisorPosition}
								{/if}
							</dd>
							<p class="text-sm text-muted-foreground">
								{request.supervisorContact}
							</p>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Acceptance evidence
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.evidenceTypeLabel} · {request.evidenceVersion}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Required hours snapshot
							</dt>
							<dd class="mt-1 font-mono text-sm font-medium">
								{request.requiredHoursSnapshot === null
									? "Set by the program at confirmation"
									: `${request.requiredHoursSnapshot} hours`}
							</dd>
						</div>
					</dl>

					<Separator />

					<div>
						<h3 class="text-sm font-semibold">Competing records affected</h3>
						<p class="mt-1 text-sm text-muted-foreground">
							Confirming creates one external placement, closes competing applications,
							withdraws pending offers and closes other outstanding external requests.
							Upcoming interviews to cancel · {request.competingApplications.flatMap((item) => item.interviews).length}.
							This affects {request.competingApplications.length}
							{request.competingApplications.length === 1
								? "application"
								: "applications"},
							{request.pendingOffers.length}
							{request.pendingOffers.length === 1 ? "pending offer" : "pending offers"}
							and {request.otherRequests.length} other
							{request.otherRequests.length === 1
								? "external request"
								: "external requests"}.
						</p>
						{#if request.competingApplications.length > 0}
							<ul class="mt-2 flex flex-col gap-1.5 text-sm">
								{#each request.competingApplications as application (application.slug)}
									<li class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
										<span>
											{application.companyName} · {application.positionTitle}{#each application.interviews as date (date)}<span class="block">Interview cancelled on confirmation · {formatStudentDateTime(date)}</span>{/each}
										</span>
										<StatusBadge
											label={application.status.replaceAll("_", " ")}
											tone="neutral"
										/>
									</li>
								{/each}
							</ul>
						{/if}
						{#if request.pendingOffers.length > 0}
							<ul class="mt-2 flex flex-col gap-1.5 text-sm">
								{#each request.pendingOffers as offer (offer.slug)}
									<li class="rounded-lg border border-border px-3 py-2">
										Pending offer on application {offer.applicationSlug} will be
										withdrawn.
									</li>
								{/each}
							</ul>
						{/if}
						{#if request.otherRequests.length > 0}
							<ul class="mt-2 flex flex-col gap-1.5 text-sm">
								{#each request.otherRequests as other (other.slug)}
									<li class="rounded-lg border border-border px-3 py-2">
										{other.companyName} · {externalStatusMeta(other.status).label}
									</li>
								{/each}
							</ul>
						{/if}
					</div>

					<AlertDialog.Root bind:open={confirmOpen}>
						<div class="flex flex-col gap-4 rounded-xl border border-border p-4">
							<Field.Field
								orientation="horizontal"
								data-invalid={fieldErrors["acknowledged"] ? "true" : undefined}
							>
								<Checkbox.Root
									id="external-confirm-acknowledgment"
									bind:checked={acknowledged}
									aria-invalid={fieldErrors["acknowledged"] ? "true" : undefined}
								/>
								<Field.FieldLabel for="external-confirm-acknowledgment" class="font-normal">
									I acknowledge the approved terms and that confirming closes the
									competing applications, pending offers and other external requests
									listed above.
								</Field.FieldLabel>
							</Field.Field>
							{#if fieldErrors["acknowledged"]}
								<Field.FieldError>{fieldErrors["acknowledged"]}</Field.FieldError>
							{/if}
							<div class="flex flex-wrap items-center justify-between gap-3">
								<p class="max-w-xl text-xs text-muted-foreground">
									The school rechecks verification, eligibility, approvals and your
									placement record at confirmation. Deployment clearance stays separate.
								</p>
								<AlertDialog.Trigger>
									{#snippet child({ props })}
										<Button
											{...props}
											type="button"
											disabled={pendingAction !== "" || !acknowledged}
										>
											Acknowledge and confirm placement
										</Button>
									{/snippet}
								</AlertDialog.Trigger>
							</div>
						</div>
						<AlertDialog.Content class="sm:max-w-md">
							<AlertDialog.Header>
								<AlertDialog.Title>Confirm external placement?</AlertDialog.Title>
								<AlertDialog.Description>
									Creates one placement at {request.companyName} for
									{request.positionTitle}. It closes {request.competingApplications.length}
									{request.competingApplications.length === 1
										? "competing application"
										: "competing applications"}, withdraws
									{request.pendingOffers.length}
									{request.pendingOffers.length === 1 ? "pending offer" : "pending offers"}
									and closes {request.otherRequests.length} other
									{request.otherRequests.length === 1
										? "external request"
										: "external requests"}. Deployment clearance stays separate.
								</AlertDialog.Description>
							</AlertDialog.Header>
							{#if confirmError}
								<Alert.Root variant="destructive">
									<Alert.Title>Could not confirm the placement</Alert.Title>
									<Alert.Description>{confirmError}</Alert.Description>
								</Alert.Root>
							{/if}
							<form
								method="POST"
								action="?/confirm"
								novalidate
								class="mt-4 flex flex-col gap-4"
								use:enhance={confirmEnhance}
							>
								<input type="hidden" name="requestId" value={request.slug} />
								<input
									type="hidden"
									name="acknowledged"
									value={acknowledged ? "true" : ""}
								/>
								<div class="flex flex-wrap justify-end gap-2">
									<AlertDialog.Cancel
										type="button"
										variant="outline"
										disabled={pendingAction === "confirm"}
									>
										Cancel
									</AlertDialog.Cancel>
									<Button
										type="submit"
										variant="destructive"
										disabled={pendingAction !== "" || !acknowledged}
										aria-busy={pendingAction === "confirm"}
									>
										{pendingAction === "confirm"
											? "Confirming placement…"
											: "Confirm placement"}
									</Button>
								</div>
							</form>
						</AlertDialog.Content>
					</AlertDialog.Root>
				</CardContent>
			</Card>
		{/if}

		{#if request.status === "withdrawn"}
			<Alert.Root>
				<Alert.Title>Request withdrawn</Alert.Title>
				<Alert.Description>
					This request was withdrawn before confirmation. The record and evidence stay
					in your history.
				</Alert.Description>
			</Alert.Root>
		{/if}

		<Card>
			<CardHeader>
				<h2 class="text-lg font-semibold">Company</h2>
			</CardHeader>
			<CardContent class="flex flex-col gap-4">
				<dl class="grid gap-4 sm:grid-cols-2">
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Registered name
						</dt>
						<dd class="mt-1 text-sm font-medium">{request.companyName}</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Industry
						</dt>
						<dd class="mt-1 text-sm font-medium">{request.companyIndustry}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Address
						</dt>
						<dd class="mt-1 flex items-start gap-1.5 text-sm font-medium">
							<HugeiconsIcon
								icon={MapPinIcon}
								class="mt-0.5 size-4 shrink-0"
								aria-hidden="true"
							/>
							<span>{request.address}</span>
						</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Business email
						</dt>
						<dd class="mt-1 text-sm font-medium">{request.companyContactEmail}</dd>
					</div>
					<div>
						<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
							Business phone
						</dt>
						<dd class="mt-1 text-sm font-medium">{request.companyContactPhone}</dd>
					</div>
					{#if request.companyWebsite}
						<div class="sm:col-span-2">
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Website
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{#if websiteHref}
									<a
										href={resolve(toAppPath(websiteHref))}
										target="_blank"
										rel="noopener noreferrer"
										class="break-all text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
									>
										{request.companyWebsite}
									</a>
								{:else}
									{request.companyWebsite}
								{/if}
							</dd>
						</div>
					{/if}
					{#if request.companyDescription}
						<div class="sm:col-span-2">
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Description
							</dt>
							<dd class="mt-1 whitespace-pre-line text-sm text-muted-foreground">
								{request.companyDescription}
							</dd>
						</div>
					{/if}
					{#if request.representative}
						<div class="sm:col-span-2">
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Authorized representative
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.representative.fullName}
								{#if request.representative.position}
									· {request.representative.position}
								{/if}
							</dd>
							{#if request.representative.email || request.representative.phoneNumber}
								<p class="text-sm text-muted-foreground">
									{#if request.representative.email}
										{request.representative.email}
									{/if}
									{#if request.representative.email && request.representative.phoneNumber}
										·
									{/if}
									{#if request.representative.phoneNumber}
										{request.representative.phoneNumber}
									{/if}
								</p>
							{/if}
						</div>
					{/if}
				</dl>
			</CardContent>
		</Card>

		<div class="grid gap-6 lg:grid-cols-2">
			<Card>
				<CardHeader>
					<h2 class="text-lg font-semibold">Internship</h2>
				</CardHeader>
				<CardContent class="flex flex-col gap-4">
					<dl class="grid gap-4">
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Position title
							</dt>
							<dd class="mt-1 text-sm font-medium">{request.positionTitle}</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Responsibilities
							</dt>
							<dd class="mt-1 whitespace-pre-line text-sm text-muted-foreground">
								{request.responsibilities}
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Work location and arrangement
							</dt>
							<dd class="mt-1 text-sm font-medium">
								{request.workLocation} · Onsite
							</dd>
						</div>
						<div>
							<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Schedule
							</dt>
							<dd class="mt-1 whitespace-pre-line text-sm text-muted-foreground">
								{request.schedule}
							</dd>
						</div>
						<div class="grid gap-4 sm:grid-cols-2">
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Expected dates
								</dt>
								<dd class="mt-1 text-sm font-medium">
									{request.expectedStartDate
										? formatStudentDate(request.expectedStartDate)
										: "Not set"}
									to
									{request.expectedEndDate
										? formatStudentDate(request.expectedEndDate)
										: "Not set"}
								</dd>
							</div>
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Allowance
								</dt>
								<dd class="mt-1 text-sm font-medium">
									{request.allowance || "Not stated"}
								</dd>
							</div>
						</div>
						{#if request.notes}
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Notes for the school
								</dt>
								<dd class="mt-1 whitespace-pre-line text-sm text-muted-foreground">
									{request.notes}
								</dd>
							</div>
						{/if}
					</dl>
				</CardContent>
			</Card>

			<div class="flex flex-col gap-6">
				<Card>
					<CardHeader>
						<h2 class="text-lg font-semibold">Supervisor</h2>
					</CardHeader>
					<CardContent>
						<dl class="grid gap-4 sm:grid-cols-2">
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Name
								</dt>
								<dd class="mt-1 text-sm font-medium">{request.supervisorName}</dd>
							</div>
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Position
								</dt>
								<dd class="mt-1 text-sm font-medium">
									{request.supervisorPosition}
								</dd>
							</div>
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Contact
								</dt>
								<dd class="mt-1 text-sm font-medium">
									{request.supervisorContact || "Not stated"}
								</dd>
							</div>
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Department
								</dt>
								<dd class="mt-1 text-sm font-medium">
									{request.supervisorDepartment || "Not stated"}
								</dd>
							</div>
							{#if request.supervisorAdditionalContact}
								<div class="sm:col-span-2">
									<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
										Additional contact
									</dt>
									<dd class="mt-1 text-sm font-medium">
										{request.supervisorAdditionalContact}
									</dd>
								</div>
							{/if}
						</dl>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<h2 class="text-lg font-semibold">Documents and proof</h2>
					</CardHeader>
					<CardContent class="flex flex-col gap-4">
						<dl class="grid gap-4 sm:grid-cols-2">
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Evidence type
								</dt>
								<dd class="mt-1 text-sm font-medium">{request.evidenceTypeLabel}</dd>
							</div>
							<div>
								<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Version label
								</dt>
								<dd class="mt-1 text-sm font-medium">{request.evidenceVersion}</dd>
							</div>
						</dl>
						{#if request.proofFile}
							<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
								<div class="flex min-w-0 items-center gap-2.5">
									<HugeiconsIcon
										icon={File02Icon}
										class="size-5 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
									<div class="min-w-0">
										<p class="break-words text-sm font-medium">
											{request.proofFile.fileName}
										</p>
										<p class="text-xs text-muted-foreground">
											{formatBytes(request.proofFile.sizeBytes)} ·
											{request.proofFile.mimeType}
										</p>
									</div>
								</div>
								<Button
									href={`/student/external/${encodeURIComponent(request.slug)}/proof`}
									variant="outline"
									data-sveltekit-reload
								>
									<HugeiconsIcon
										icon={Upload01Icon}
										data-icon="inline-start"
										aria-hidden="true"
									/>
									Download proof
								</Button>
							</div>
						{/if}
						{#if request.proofVersions.length > 0}
							<div class="flex flex-col gap-2">
								<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
									Earlier versions
								</p>
								<ul class="flex flex-col gap-2">
									{#each request.proofVersions as version (version.fileSlug)}
										<li class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
											<div class="flex min-w-0 items-center gap-2.5">
												<HugeiconsIcon
													icon={File02Icon}
													class="size-5 shrink-0 text-muted-foreground"
													aria-hidden="true"
												/>
												<div class="min-w-0">
													<p class="break-words text-sm font-medium">
														{version.fileName}
													</p>
													<p class="text-xs text-muted-foreground">
														{version.evidenceTypeLabel} · {version.versionLabel}
														· {formatBytes(version.sizeBytes)}
													</p>
												</div>
											</div>
											<Button
												href={`/student/external/${encodeURIComponent(request.slug)}/proof?file=${encodeURIComponent(version.fileSlug)}`}
												variant="outline"
												size="sm"
												aria-label={`Download earlier version ${version.versionLabel} of ${version.fileName}`}
												data-sveltekit-reload
											>
												Download earlier version
											</Button>
										</li>
									{/each}
								</ul>
							</div>
						{/if}
						{#if canEdit}
							<Button
								href={`/student/external/new?request=${encodeURIComponent(request.slug)}&step=4`}
								variant="outline"
								class="w-fit"
							>
								Edit documents and evidence
							</Button>
						{:else if request.status === "submitted" || request.status === "under_review"}
							<p class="text-xs text-muted-foreground">
								Submitted information is locked while the request is under review.
							</p>
						{/if}
					</CardContent>
				</Card>
			</div>
		</div>

		{#if canWithdraw}
			<AlertDialog.Root bind:open={withdrawOpen}>
				<Card>
					<CardContent class="flex flex-wrap items-center justify-between gap-3 py-4">
						<div>
							<h2 class="text-sm font-semibold">Withdraw before confirmation</h2>
							<p class="mt-0.5 text-sm text-muted-foreground">
								Withdrawing closes this request before confirmation and cannot be
								reopened. The history and evidence stay on file.
							</p>
						</div>
						<AlertDialog.Trigger>
							{#snippet child({ props })}
								<Button variant="destructive" {...props}>Withdraw request</Button>
							{/snippet}
						</AlertDialog.Trigger>
					</CardContent>
				</Card>
				<AlertDialog.Content class="sm:max-w-md">
					<AlertDialog.Header>
						<AlertDialog.Title>Withdraw request</AlertDialog.Title>
						<AlertDialog.Description>
							Withdraws the registration for {request.companyName}
							({request.positionTitle}). The request closes before confirmation and
							cannot be reopened. Its history and evidence stay on file.
						</AlertDialog.Description>
					</AlertDialog.Header>
					<form
						method="POST"
						action="?/withdraw"
						novalidate
						class="flex flex-col gap-4"
						use:enhance={withdrawEnhance}
					>
						<input type="hidden" name="requestId" value={request.slug} />
						{#if withdrawError}
							<Alert.Root variant="destructive">
								<Alert.Title>Could not withdraw the request</Alert.Title>
								<Alert.Description>{withdrawError}</Alert.Description>
							</Alert.Root>
						{/if}
						<Field.Field>
							<Field.FieldLabel for="external-withdraw-reason">Reason (optional)</Field.FieldLabel>
							<Textarea
								id="external-withdraw-reason"
								name="reason"
								bind:value={reason}
								rows={3}
								maxlength={500}
								placeholder="Tell the school why you are withdrawing, if you wish."
							/>
						</Field.Field>
						<div class="flex flex-wrap justify-end gap-2">
							<AlertDialog.Cancel
								type="button"
								variant="outline"
								disabled={pendingAction === "withdraw"}
							>
								Cancel
							</AlertDialog.Cancel>
							<Button
								type="submit"
								variant="destructive"
								disabled={pendingAction === "withdraw"}
								aria-busy={pendingAction === "withdraw"}
							>
								{pendingAction === "withdraw" ? "Withdrawing request…" : "Withdraw request"}
							</Button>
						</div>
					</form>
				</AlertDialog.Content>
			</AlertDialog.Root>
		{/if}

		<Card>
			<CardHeader>
				<h2 class="text-lg font-semibold">History</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					Audit trail preserved across corrections, reviews and confirmation.
				</p>
			</CardHeader>
			<CardContent>
				{#if request.history.length === 0}
					<p class="text-sm text-muted-foreground">No recorded events yet.</p>
				{:else}
					<ol class="flex flex-col divide-y divide-border">
						{#each request.history as entry (entry.key)}
							{@const lines = historyDetail(entry)}
							<li class="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<p class="text-sm font-medium">{historyLabel(entry.action)}</p>
									<p class="font-mono text-xs text-muted-foreground">
										{formatStudentDateTime(entry.createdAt)}
									</p>
								</div>
								{#each lines as line (line)}
									<p class="text-sm text-muted-foreground">{line}</p>
								{/each}
							</li>
						{/each}
					</ol>
				{/if}
			</CardContent>
		</Card>

	</div>
{/if}
