<script lang="ts">
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		actionDataOf,
		actionErrorOf,
		actionFieldErrorsOf,
		isActionRecord,
		isString,
	} from "#lib/action-payload.ts";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import { rescheduleStatusLabel } from "#lib/features/role-home/reschedule-status.ts";
	import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";

	import type { ApplicationDetailPageData } from "./types.ts";
	import {
		canReject,
		canShortlist,
		canStartReview,
		manilaDateTimeInputValue,
		offerStatusLabel,
		offerStatusTone,
		outcomeLabel,
		outcomeTone,
		roundStatusLabel,
		roundStatusTone,
		sortedAttempts,
	} from "./view.ts";

	interface Props {
		data: ApplicationDetailPageData;
		form?: unknown;
	}

	let { data, form }: Props = $props();

	let pending = $state<string | null>(null);
	let failedDecision = $state<string | null>(null);
	let localError = $state<string | null>(null);
	let rejectOpen = $state(false);
	let rejectReason = $state("");
	let withdrawOpen = $state(false);
	let withdrawOfferId = $state("");
	let withdrawReason = $state("");
	let reissueOpen = $state(false);
	let reissueOfferId = $state("");

	let selectedBranchId = $state(
		untrack(
			() =>
				data.offerContext.appliedBranchId ??
				data.offerContext.branches[0]?.id ??
				""
		)
	);

	const application = $derived(data.application);
	const offerContext = $derived(data.offerContext);

	const selectedBranch = $derived(
		offerContext.branches.find((branch) => branch.id === selectedBranchId) ??
			null
	);

	const latestOffer = $derived(offerContext.offers[0] ?? null);

	const canReissueLatest = $derived(
		latestOffer !== null &&
			latestOffer.status !== "accepted" &&
			offerContext.canIssueOffer
	);

	const formRecord = $derived(isActionRecord(form) ? form : undefined);
	const formError = $derived(actionErrorOf(formRecord));
	const shownError = $derived(localError ?? formError ?? null);

	const formMessage = $derived(
		isString(formRecord?.["message"]) ? formRecord["message"] : ""
	);

	const decisionFieldErrors = $derived(
		failedDecision === null ? {} : actionFieldErrorsOf(formRecord)
	);

	const fieldErrorFor = (decision: string, field: string) =>
		failedDecision === decision ? decisionFieldErrors[field] : undefined;

	const rejectReasonError = $derived(fieldErrorFor("reject", "reason"));

	const withdrawOfferReasonError = $derived(
		fieldErrorFor("withdrawOffer", "reason")
	);

	const reissueBranchError = $derived(
		fieldErrorFor("reissueOffer", "branchId")
	);

	const reissueDeadlineError = $derived(
		fieldErrorFor("reissueOffer", "responseDeadline")
	);

	const reissueReasonError = $derived(fieldErrorFor("reissueOffer", "reason"));

	const reissueSenderNoteError = $derived(
		fieldErrorFor("reissueOffer", "senderNote")
	);

	const reissuePdfError = $derived(
		fieldErrorFor("reissueOffer", "file") ??
			fieldErrorFor("reissueOffer", "companyPdfDocumentId") ??
			fieldErrorFor("reissueOffer", "companyPdf")
	);

	const issueBranchError = $derived(fieldErrorFor("issueOffer", "branchId"));

	const issueDeadlineError = $derived(
		fieldErrorFor("issueOffer", "responseDeadline")
	);

	const issuePdfError = $derived(
		fieldErrorFor("issueOffer", "file") ??
			fieldErrorFor("issueOffer", "companyPdfDocumentId") ??
			fieldErrorFor("issueOffer", "companyPdf")
	);

	const issueSenderNoteError = $derived(
		fieldErrorFor("issueOffer", "senderNote")
	);

	const approveDeadlineError = $derived(
		fieldErrorFor("approveExtension", "approvedDeadline")
	);

	const approveReasonError = $derived(
		fieldErrorFor("approveExtension", "reason")
	);

	const denyReasonError = $derived(fieldErrorFor("denyExtension", "reason"));

	const decisionFailure = (result: { type: string; data?: unknown }) => {
		const payload =
			result.type === "failure" && isActionRecord(result.data)
				? actionDataOf(result.data)
				: undefined;

		return (
			actionErrorOf(payload) ?? "Could not save the review decision. Try again."
		);
	};

	const destructiveDecisions = new Set(["reject", "withdrawOffer"]);

	const notifyDecisionSuccess = (
		name: string,
		result: { type: string; data?: unknown }
	) => {
		if (result.type !== "success" || !destructiveDecisions.has(name)) {
			return;
		}

		const successMessage = interviewSuccessMessage(result);

		if (successMessage.length > 0) {
			toast.success(successMessage);
		}
	};

	const resetDecisionDialogs = () => {
		rejectOpen = false;
		rejectReason = "";
		withdrawOpen = false;
		withdrawReason = "";
		reissueOpen = false;
		reissueOfferId = "";
	};

	const enhanceDecision: (name: string) => SubmitFunction =
		(name) => () => {
			pending = name;
			localError = null;
			failedDecision = null;

			return async ({ result, update }) => {
				if (result.type === "failure" || result.type === "error") {
					failedDecision = name;

					if (result.type === "failure") {
						await update({ reset: false });
					}

					pending = null;
					localError = decisionFailure(result);

					return;
				}

				pending = null;
				notifyDecisionSuccess(name, result);
				resetDecisionDialogs();
				await update({ reset: false });
			};
		};

	const reasonEntry = $derived(sortedAttempts(application));

	let interviewPending = $state<string | null>(null);
	let interviewError = $state<string | null>(null);
	let interviewMessage = $state("");
	let scheduleMode = $state<"onsite" | "phone" | "video">("onsite");
	let attendanceOutcome = $state<"completed" | "absent">("completed");

	const interviewsFor = () => {
		if (application.interviews && application.interviews.length > 0) {
			return application.interviews;
		}

		if (application.interview === null) {
			return [];
		}

		return [application.interview];
	};

	const pendingRequestsOf = (round: NonNullable<typeof application.interview>) =>
		round.rescheduleRequests.filter((request) => request.status === "pending");

	const interviewFailureMessage = (result: {
		type: string;
		data?: unknown;
	}) => {
		if (result.type !== "failure" && result.type !== "error") {
			return null;
		}

		const payload =
			result.type === "failure" && isActionRecord(result.data)
				? actionDataOf(result.data)
				: undefined;

		return (
			actionErrorOf(payload) ??
			"Could not complete the interview action. Try again."
		);
	};

	const interviewSuccessMessage = (result: {
		type: string;
		data?: unknown;
	}) => {
		const payload =
			result.type === "success" && isActionRecord(result.data)
				? actionDataOf(result.data)
				: undefined;

		return isString(payload?.["message"]) ? payload["message"] : "";
	};

	let confirmation = $state<{
		form: HTMLFormElement;
		label: string;
	} | null>(null);

	let confirmedForm: HTMLFormElement | null = null;

	const confirmAction = (target: HTMLFormElement, label: string) => {
		if (confirmedForm === target) {
			confirmedForm = null;

			return true;
		}

		confirmation = { form: target, label };

		return false;
	};

	const enhanceInterview: (name: string) => SubmitFunction =
		(name) => ({ formElement, cancel }) => {
			if (
				(name === "decline" || name === "cancel") &&
				!confirmAction(
					formElement,
					name === "cancel" ? "Cancel interview" : "Decline reschedule"
				)
			) {
				cancel();

				return;
			}

			interviewPending = name;
			interviewError = null;
			interviewMessage = "";

			return async ({ result, update }) => {
				const failure = interviewFailureMessage(result);

				if (failure !== null) {
					interviewPending = null;
					interviewError = failure;

					return;
				}

				interviewMessage = interviewSuccessMessage(result);

				if (
					result.type === "success" &&
					(name === "cancel" || name === "decline") &&
					interviewMessage.length > 0
				) {
					toast.success(interviewMessage);
				}

				interviewPending = null;
				await update({ reset: false });
			};
		};
</script>

<Dialog.Root
	open={confirmation !== null}
	onOpenChange={(open) => {
		if (!open) {
			confirmation = null;
		}
	}}
>
	<Dialog.Content class="max-w-md">
		<Dialog.Header>
			<Dialog.Title>{confirmation?.label}?</Dialog.Title>
			<Dialog.Description>
				The student will receive your decision and reason.
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (confirmation = null)}>
				Go back
			</Button>
			<Button
				variant="destructive"
				onclick={() => {
					const target = confirmation?.form;
					confirmation = null;

					if (target) {
						confirmedForm = target;
						target.requestSubmit();
						confirmedForm = null;
					}
				}}
			>
				{confirmation?.label}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

{#snippet dialogFailure(name: string)}
	{#if failedDecision === name && shownError !== null}
		<Alert.Root variant="destructive">
			<Alert.Title>Action not completed</Alert.Title>
			<Alert.Description>{shownError}</Alert.Description>
		</Alert.Root>
	{/if}
{/snippet}

<div class="flex flex-col gap-5">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h2 class="text-2xl leading-8 font-semibold">{application.studentName}</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				{application.postingTitle} · {application.companyName}{application.branchName ? ` · ${application.branchName}` : ""}
			</p>
			<div class="mt-2 flex flex-wrap items-center gap-2">
				<StatusBadge
					label={outcomeLabel(application.outcome)}
					tone={outcomeTone(application.outcome)}
				/>
				<StatusBadge
					label={application.readAt === null ? "Unread" : "Read"}
					tone={application.readAt === null ? "warning" : "neutral"}
				/>
				<span class="text-xs text-muted-foreground">Attempt {application.attemptNumber} · Submitted {formatPhilippineDateTime(application.submittedAt)}</span>
			</div>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{#if !application.accessRevoked}
				<Button
					href={`/company-representative/inbox?about=internship_application:${encodeURIComponent(application.applicationId)}`}
					variant="outline"
				>
					Open conversation
				</Button>
			{/if}
			<Button href={`/company-representative/applications?postingId=${encodeURIComponent(application.postingId)}`} variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
				Back to applications
			</Button>
		</div>
	</div>

	{#if shownError !== null}
		<Alert.Root variant="destructive">
			<Alert.Title>Action not completed</Alert.Title>
			<Alert.Description>{shownError}</Alert.Description>
		</Alert.Root>
	{:else if formMessage.length > 0}
		<Alert.Root role="status">
			<Alert.Title>Action recorded</Alert.Title>
			<Alert.Description>{formMessage}</Alert.Description>
		</Alert.Root>
	{/if}

	<Card>
		<CardHeader>
			<h3 class="text-base font-semibold">Review decision</h3>
		</CardHeader>
		<CardContent class="flex flex-col gap-3">
			{#if application.accessRevoked}
				<p class="text-sm text-muted-foreground">
					This attempt is closed. The summary and outcome stay visible, but contact details and files are no longer available.
				</p>
			{:else}
				<p class="text-sm text-muted-foreground">
					Opening this record only marked it read. Choose an explicit decision below. You can skip stages.
				</p>
			{/if}
			{#if application.rejectionReason}
				<Alert.Root variant="destructive">
					<Alert.Title>Rejection reason shown to the student</Alert.Title>
					<Alert.Description>{application.rejectionReason}</Alert.Description>
				</Alert.Root>
			{/if}
			{#if application.withdrawalReason}
				<Alert.Root>
					<Alert.Title>Student withdrawal reason (optional)</Alert.Title>
					<Alert.Description>{application.withdrawalReason}</Alert.Description>
				</Alert.Root>
			{/if}
			<div class="flex flex-wrap items-center gap-2">
				{#if canStartReview(application)}
					<form method="POST" action="?/startReview" use:enhance={enhanceDecision("startReview")}>
						<Button type="submit" variant="outline" disabled={pending !== null} aria-busy={pending === "startReview"}>
							{pending === "startReview" ? "Starting review…" : "Start review"}
						</Button>
					</form>
				{/if}
				{#if canShortlist(application)}
					<form method="POST" action="?/shortlist" use:enhance={enhanceDecision("shortlist")}>
						<Button type="submit" disabled={pending !== null} aria-busy={pending === "shortlist"}>
							{pending === "shortlist" ? "Shortlisting…" : "Shortlist"}
						</Button>
					</form>
				{/if}
				{#if canReject(application)}
					<Dialog.Root bind:open={rejectOpen}>
						<Dialog.Trigger>
							{#snippet child({ props })}
								<Button {...props} type="button" variant="destructive" disabled={pending !== null}>
									Reject application
								</Button>
							{/snippet}
						</Dialog.Trigger>
						<Dialog.Content class="max-w-md">
							<Dialog.Header>
								<Dialog.Title>Reject this application?</Dialog.Title>
								<Dialog.Description>
									Reject {application.studentName} for {application.postingTitle}? The student sees the reason. Contact details and files become unavailable immediately. This cannot be undone.
								</Dialog.Description>
							</Dialog.Header>
							<form method="POST" action="?/reject" class="mt-4 flex flex-col gap-4" use:enhance={enhanceDecision("reject")}>
{@render dialogFailure("reject")}
								<Field.Field data-invalid={rejectReasonError !== undefined}>
									<Field.FieldLabel for="reject-reason">Rejection reason</Field.FieldLabel>
									<Textarea
										id="reject-reason"
										name="reason"
										rows={3}
										maxlength={500}
										required
										bind:value={rejectReason}
										placeholder="Write a short, respectful reason related to the role."
									/>
									<p class="text-xs text-muted-foreground">
										Write at least 5 characters. Use factual, role-related wording.
									</p>
									{#if rejectReasonError}
										<Field.FieldError>{rejectReasonError}</Field.FieldError>
									{/if}
								</Field.Field>
								<div class="flex flex-wrap justify-end gap-2">
									<Dialog.Close>
										{#snippet child({ props })}
											<Button {...props} type="button" variant="outline" disabled={pending === "reject"}>
												Cancel
											</Button>
										{/snippet}
									</Dialog.Close>
									<Button type="submit" variant="destructive" disabled={pending === "reject"} aria-busy={pending === "reject"}>
										{#if pending === "reject"}
											<Spinner data-icon="inline-start" />
										{/if}
										{pending === "reject" ? "Rejecting…" : "Reject application"}
									</Button>
								</div>
							</form>
						</Dialog.Content>
					</Dialog.Root>
				{/if}
			</div>
		</CardContent>
	</Card>

	<Card>
		<CardHeader>
			<h3 class="text-base font-semibold">Internship offers</h3>
		</CardHeader>
		<CardContent class="flex flex-col gap-4">
			{#if offerContext.offers.length === 0}
				<p class="text-sm text-muted-foreground">No offer has been issued for this application.</p>
			{:else}
				<ul class="flex flex-col gap-3">
					{#each offerContext.offers as offer (offer.id)}
						<li class="rounded-lg border border-border bg-background p-3">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div>
									<p class="text-sm font-semibold text-foreground">
										Offer version {offer.versionNo}
										{#if offer.previousOfferId} · reissued{/if}
									</p>
									<p class="mt-1 text-xs text-muted-foreground">
										Sent {formatPhilippineDateTime(offer.createdAt)} · Deadline {formatPhilippineDateTime(offer.responseDeadline)}
									</p>
								</div>
								<StatusBadge label={offerStatusLabel(offer.status)} tone={offerStatusTone(offer.status)} />
							</div>
							<dl class="mt-3 grid gap-2 text-sm sm:grid-cols-2">
								<div>
									<dt class="text-xs text-muted-foreground">Applied location</dt>
									<dd class="mt-0.5 font-medium">{offer.appliedLocation}</dd>
								</div>
								<div>
									<dt class="text-xs text-muted-foreground">Offered location</dt>
									<dd class="mt-0.5 font-medium">
										{offer.offeredLocation}
										{offer.alternateLocation ? " (alternate branch requires separate student consent)" : ""}
									</dd>
								</div>
								{#if offer.senderNote}
									<div class="sm:col-span-2">
										<dt class="text-xs text-muted-foreground">Employer message</dt>
										<dd class="mt-0.5 whitespace-pre-line">{offer.senderNote}</dd>
									</div>
								{/if}
								{#if offer.withdrawnReason}
									<div class="sm:col-span-2">
										<dt class="text-xs text-muted-foreground">Withdrawal reason</dt>
										<dd class="mt-0.5">{offer.withdrawnReason}</dd>
									</div>
								{/if}
								{#if offer.declineReason}
									<div class="sm:col-span-2">
										<dt class="text-xs text-muted-foreground">Student decline reason</dt>
										<dd class="mt-0.5">{offer.declineReason}</dd>
									</div>
								{/if}
							</dl>
							<div class="mt-3 flex flex-wrap gap-2">
								{#if offer.companyPdfFileName}
									<Button href={`/company-representative/applications/${application.applicationId}/offers/${offer.id}/company-pdf`} variant="outline" size="sm" class="min-h-9">
										Download company PDF
									</Button>
								{/if}
								{#if offer.status === "pending"}
									<Button type="button" variant="destructive" size="sm" class="min-h-9" onclick={() => { withdrawOfferId = offer.id; withdrawReason = ""; withdrawOpen = true; }}>
										Withdraw offer
									</Button>
								{/if}
								{#if canReissueLatest && latestOffer?.id === offer.id}
									<Button type="button" variant="outline" size="sm" class="min-h-9" onclick={() => { reissueOfferId = offer.id; reissueOpen = true; }}>
										Reissue offer
									</Button>
								{/if}
							</div>
							{#if offer.extensionRequests.length > 0}
								<div class="mt-3 rounded-md border border-border p-3">
									<p class="text-xs font-semibold text-muted-foreground">Extension requests and conversation</p>
									<ul class="mt-2 flex flex-col gap-2">
										{#each offer.extensionRequests as request (request.id)}
											<li class="rounded-md border border-border p-2 text-sm">
												<p class="font-medium">
													Requested until {formatPhilippineDateTime(request.requestedUntil)} · {request.status}
												</p>
												{#if request.reason}
													<p class="mt-1 text-muted-foreground">Reason: {request.reason}</p>
												{/if}
												{#if request.decisionReason}
													<p class="mt-1 text-xs text-muted-foreground">{request.decisionReason}</p>
												{/if}
												{#if request.status === "pending"}
													<div class="mt-2 grid gap-2 sm:grid-cols-2">
														<form method="POST" action="?/approveExtension" class="flex flex-col gap-2" use:enhance={enhanceDecision("approveExtension")}>
															<input type="hidden" name="requestId" value={request.id} />
															<Field.Field>
																<Field.FieldLabel for={`approve-deadline-${request.id}`}>Approved deadline (optional)</Field.FieldLabel>
																<Input id={`approve-deadline-${request.id}`} name="approvedDeadline" type="datetime-local" value={manilaDateTimeInputValue(request.requestedUntil)} />
																{#if approveDeadlineError}
																	<Field.FieldError>{approveDeadlineError}</Field.FieldError>
																{/if}
															</Field.Field>
															<Field.Field>
																<Field.FieldLabel for={`approve-reason-${request.id}`}>Decision note (optional)</Field.FieldLabel>
																<Input id={`approve-reason-${request.id}`} name="reason" maxlength={500} />
																{#if approveReasonError}
																	<Field.FieldError>{approveReasonError}</Field.FieldError>
																{/if}
															</Field.Field>
															<Button type="submit" size="sm" class="min-h-9" disabled={pending !== null} aria-busy={pending === "approveExtension"}>
																{pending === "approveExtension" ? "Approving…" : "Approve extension"}
															</Button>
														</form>
														<form method="POST" action="?/denyExtension" class="flex flex-col gap-2" use:enhance={enhanceDecision("denyExtension")}>
															<input type="hidden" name="requestId" value={request.id} />
															<Field.Field>
																<Field.FieldLabel for={`deny-reason-${request.id}`}>Denial note (optional)</Field.FieldLabel>
																<Input id={`deny-reason-${request.id}`} name="reason" maxlength={500} />
																{#if denyReasonError}
																	<Field.FieldError>{denyReasonError}</Field.FieldError>
																{/if}
															</Field.Field>
															<Button type="submit" variant="outline" size="sm" class="min-h-9" disabled={pending !== null} aria-busy={pending === "denyExtension"}>
																{pending === "denyExtension" ? "Declining…" : "Decline extension"}
															</Button>
														</form>
													</div>
												{/if}
											</li>
										{/each}
									</ul>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}

			{#if offerContext.canIssueOffer}
				<div class="rounded-lg border border-border p-3">
					<h4 class="text-sm font-semibold">Issue an offer</h4>
					<p class="mt-1 text-sm text-muted-foreground">
						Preview terms: {offerContext.role} at {offerContext.companyName} · applied location {offerContext.appliedLocation}. The issued letter is generated from these immutable terms with the exact response deadline.
					</p>
					{#if offerContext.submittedTerms}
						<dl class="mt-3 grid gap-2 rounded-md bg-muted/40 p-3 text-sm sm:grid-cols-2">
							<div>
								<dt class="text-xs text-muted-foreground">Allowance</dt>
								<dd class="mt-0.5 font-medium">{offerContext.submittedTerms.allowanceContext.slice(0, 120)}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Schedule</dt>
								<dd class="mt-0.5 font-medium">{offerContext.submittedTerms.schedule ?? "Not stated"}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Expected start</dt>
								<dd class="mt-0.5 font-medium">{offerContext.submittedTerms.expectedStartDate ?? "Not stated"}</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Default deadline</dt>
								<dd class="mt-0.5 font-medium">{formatPhilippineDateTime(offerContext.defaultResponseDeadline)}</dd>
							</div>
						</dl>
					{/if}
					<form method="POST" action="?/issueOffer" enctype="multipart/form-data" class="mt-4 flex flex-col gap-4" use:enhance={enhanceDecision("issueOffer")}>
						{#if offerContext.branches.length > 0}
							<Field.Field>
								<Field.FieldLabel for="offer-branch">Offered workplace</Field.FieldLabel>
								<NativeSelect.Root id="offer-branch" name="branchId" class="w-full" bind:value={selectedBranchId}>
									{#each offerContext.branches as branch (branch.id)}
										<NativeSelect.Option value={branch.id}>
											{branch.address} · target {branch.target} · confirmed {branch.confirmedPlacements} · pending {branch.pendingOffers}{branch.isApplied ? " · applied branch" : " · alternate branch"}
										</NativeSelect.Option>
									{/each}
								</NativeSelect.Root>
								{#if issueBranchError}
									<Field.FieldError>{issueBranchError}</Field.FieldError>
								{/if}
								{#if selectedBranch?.exceedsTarget}
									<Alert.Root>
										<Alert.Title>Target warning</Alert.Title>
										<Alert.Description>
											Sending this offer projects {selectedBranch.projectedTotal} confirmed placements and valid pending offers against a target of {selectedBranch.target}. Pending offers reserve zero slots. You can still send the offer.
										</Alert.Description>
									</Alert.Root>
								{/if}
							</Field.Field>
						{/if}
						<div class="grid gap-4 sm:grid-cols-2">
							<Field.Field>
								<Field.FieldLabel for="offer-deadline">Response deadline (optional)</Field.FieldLabel>
								<Input id="offer-deadline" name="responseDeadline" type="datetime-local" value={manilaDateTimeInputValue(offerContext.defaultResponseDeadline)} />
								<p class="text-xs text-muted-foreground">Defaults to seven days from issue. Expiry applies at the exact deadline.</p>
								{#if issueDeadlineError}
									<Field.FieldError>{issueDeadlineError}</Field.FieldError>
								{/if}
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="offer-pdf">Company PDF (optional)</Field.FieldLabel>
								<Input id="offer-pdf" name="companyPdf" type="file" accept="application/pdf" />
								{#if issuePdfError}
									<Field.FieldError>{issuePdfError}</Field.FieldError>
								{/if}
							</Field.Field>
						</div>
						<Field.Field>
							<Field.FieldLabel for="offer-note">Employer message (optional)</Field.FieldLabel>
							<Textarea id="offer-note" name="senderNote" rows={3} maxlength={1000} />
							{#if issueSenderNoteError}
								<Field.FieldError>{issueSenderNoteError}</Field.FieldError>
							{/if}
						</Field.Field>
						<div>
							<Button type="submit" disabled={pending !== null} aria-busy={pending === "issueOffer"}>
								{#if pending === "issueOffer"}<Spinner data-icon="inline-start" />{/if}
								{pending === "issueOffer" ? "Sending offer…" : "Send offer"}
							</Button>
						</div>
					</form>
				</div>
			{:else if offerContext.issueBlockedReason}
				<p class="text-sm text-muted-foreground">A new offer cannot be issued while this application is in its current state or holds a pending offer.</p>
			{/if}
		</CardContent>
	</Card>

	<Dialog.Root bind:open={withdrawOpen}>
		<Dialog.Content class="max-w-md">
			<Dialog.Header>
				<Dialog.Title>Withdraw this offer?</Dialog.Title>
				<Dialog.Description>
					The student sees the withdrawal reason. The offer outcome stays in history and obsolete reminders are removed.
				</Dialog.Description>
			</Dialog.Header>
			<form method="POST" action="?/withdrawOffer" class="mt-4 flex flex-col gap-4" use:enhance={enhanceDecision("withdrawOffer")}>
{@render dialogFailure("withdrawOffer")}
				<input type="hidden" name="offerId" value={withdrawOfferId} />
				<Field.Field>
					<Field.FieldLabel for="withdraw-offer-reason">Withdrawal reason</Field.FieldLabel>
					<Textarea id="withdraw-offer-reason" name="reason" rows={3} maxlength={500} required minlength={5} bind:value={withdrawReason} />
{#if withdrawOfferReasonError}
									<Field.FieldError>{withdrawOfferReasonError}</Field.FieldError>
								{/if}
				</Field.Field>
				<div class="flex flex-wrap justify-end gap-2">
					<Button type="button" variant="outline" disabled={pending === "withdrawOffer"} onclick={() => (withdrawOpen = false)}>Cancel</Button>
					<Button type="submit" variant="destructive" disabled={pending === "withdrawOffer"} aria-busy={pending === "withdrawOffer"}>
						{pending === "withdrawOffer" ? "Withdrawing…" : "Withdraw offer"}
					</Button>
				</div>
			</form>
		</Dialog.Content>
	</Dialog.Root>

	<Dialog.Root bind:open={reissueOpen}>
		<Dialog.Content class="max-h-[85dvh] max-w-lg overflow-y-auto">
			<Dialog.Header>
				<Dialog.Title>Reissue as a new offer?</Dialog.Title>
				<Dialog.Description>
					A new offer version is created with new terms and deadline. The earlier offer and outcome stay in history.
				</Dialog.Description>
			</Dialog.Header>
			<form method="POST" action="?/reissueOffer" enctype="multipart/form-data" class="mt-4 flex flex-col gap-4" use:enhance={enhanceDecision("reissueOffer")}>
{@render dialogFailure("reissueOffer")}
				<input type="hidden" name="offerId" value={reissueOfferId} />
				{#if offerContext.branches.length > 0}
					<Field.Field>
						<Field.FieldLabel for="reissue-branch">Offered workplace</Field.FieldLabel>
						<NativeSelect.Root id="reissue-branch" name="branchId" class="w-full" bind:value={selectedBranchId}>
							{#each offerContext.branches as branch (branch.id)}
								<NativeSelect.Option value={branch.id}>
									{branch.address} · target {branch.target} · confirmed {branch.confirmedPlacements} · pending {branch.pendingOffers}
								</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
						{#if reissueBranchError}
							<Field.FieldError>{reissueBranchError}</Field.FieldError>
						{/if}
					</Field.Field>
				{/if}
				<Field.Field>
					<Field.FieldLabel for="reissue-deadline">Response deadline (optional)</Field.FieldLabel>
					<Input id="reissue-deadline" name="responseDeadline" type="datetime-local" />
								{#if reissueDeadlineError}
									<Field.FieldError>{reissueDeadlineError}</Field.FieldError>
								{/if}
					<p class="text-xs text-muted-foreground">Defaults to seven days from issue.</p>
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="reissue-reason">Reissue reason (optional)</Field.FieldLabel>
					<Textarea id="reissue-reason" name="reason" rows={2} maxlength={500} />
{#if reissueReasonError}
									<Field.FieldError>{reissueReasonError}</Field.FieldError>
								{/if}
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="reissue-note">Employer message (optional)</Field.FieldLabel>
					<Textarea id="reissue-note" name="senderNote" rows={2} maxlength={1000} />
{#if reissueSenderNoteError}
									<Field.FieldError>{reissueSenderNoteError}</Field.FieldError>
								{/if}
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="reissue-pdf">Company PDF (optional)</Field.FieldLabel>
					<Input id="reissue-pdf" name="companyPdf" type="file" accept="application/pdf" />
{#if reissuePdfError}
									<Field.FieldError>{reissuePdfError}</Field.FieldError>
								{/if}
				</Field.Field>
				<div class="flex flex-wrap justify-end gap-2">
					<Button type="button" variant="outline" disabled={pending === "reissueOffer"} onclick={() => (reissueOpen = false)}>Cancel</Button>
					<Button type="submit" disabled={pending === "reissueOffer"} aria-busy={pending === "reissueOffer"}>
						{pending === "reissueOffer" ? "Reissuing…" : "Reissue offer"}
					</Button>
				</div>
			</form>
		</Dialog.Content>
	</Dialog.Root>

	<Card>
		<CardHeader>
			<h3 class="text-base font-semibold">Interview rounds</h3>
			<p class="text-sm text-muted-foreground">
				Schedule individual rounds, answer reschedule requests and record actual attendance separately from RSVP. Times use Philippine time.
			</p>
		</CardHeader>
		<CardContent class="flex flex-col gap-5">
			{#if interviewError !== null}
				<Alert.Root variant="destructive">
					<Alert.Title>Interview action not completed</Alert.Title>
					<Alert.Description>{interviewError}</Alert.Description>
				</Alert.Root>
			{/if}
			{#if interviewMessage.length > 0}
				<Alert.Root role="status">
					<Alert.Title>Interview updated</Alert.Title>
					<Alert.Description>{interviewMessage}</Alert.Description>
				</Alert.Root>
			{/if}

			{#each interviewsFor() as round, index (round.id ?? `${round.roundNumber ?? index}-${round.scheduledAt}`)}
				<article class="rounded-lg border border-border bg-background p-4" aria-labelledby={`employer-interview-${round.id ?? index}`}>
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div>
							<h4 id={`employer-interview-${round.id ?? index}`} class="text-sm font-semibold">
								{round.title ?? `Round ${round.roundNumber ?? index + 1}`}
							</h4>
							<div class="mt-1 flex flex-wrap items-center gap-2">
								<StatusBadge label={roundStatusLabel(round)} tone={roundStatusTone(round)} />
								<span class="text-xs text-muted-foreground">
									{round.mode} · {formatPhilippineDateTime(round.scheduledAt)} · {round.durationMinutes ?? 30} min
								</span>
							</div>
						</div>
					</div>
					<dl class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
						<div>
							<dt class="text-xs text-muted-foreground">Original appointment</dt>
							<dd class="mt-0.5 font-medium">{formatPhilippineDateTime(round.originalStartsAt ?? round.scheduledAt)}</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">RSVP status</dt>
							<dd class="mt-0.5 font-medium">{round.confirmed ? `Confirmed ${round.confirmedAt ? formatPhilippineDateTime(round.confirmedAt) : ""}` : "Optional, not answered"}</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Actual attendance</dt>
							<dd class="mt-0.5 font-medium">
								{round.attendanceOutcome === "completed" ? "Completed" : round.attendanceOutcome === "absent" ? "Absent" : "Not recorded"}
								{#if round.attendanceRecordedAt}
									· {formatPhilippineDateTime(round.attendanceRecordedAt)}
								{/if}
							</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Schedule version</dt>
							<dd class="mt-0.5 font-medium">{round.scheduleVersion ?? 1}</dd>
						</div>
						{#if round.location}
							<div class="sm:col-span-2">
								<dt class="text-xs text-muted-foreground">Location</dt>
								<dd class="mt-0.5 text-sm whitespace-pre-line">{round.location}</dd>
							</div>
						{/if}
						{#if round.phoneContact}
							<div class="sm:col-span-2">
								<dt class="text-xs text-muted-foreground">Phone instructions</dt>
								<dd class="mt-0.5 text-sm whitespace-pre-line">{round.phoneContact}</dd>
							</div>
						{/if}
						{#if round.videoLink}
							<div class="sm:col-span-2">
								<dt class="text-xs text-muted-foreground">Video link</dt>
								<dd class="mt-0.5 text-sm break-all">{round.videoLink}</dd>
							</div>
						{/if}
						{#if round.instructions ?? round.notes}
							<div class="sm:col-span-2">
								<dt class="text-xs text-muted-foreground">Instructions</dt>
								<dd class="mt-0.5 text-sm whitespace-pre-line">{round.instructions ?? round.notes}</dd>
							</div>
						{/if}
						{#if round.attendanceNote}
							<div class="sm:col-span-2">
								<dt class="text-xs text-muted-foreground">Attendance note</dt>
								<dd class="mt-0.5 text-sm">{round.attendanceNote}</dd>
							</div>
						{/if}
					</dl>

					{#if round.overlapWarnings?.representativeConflict || round.overlapWarnings?.studentConflict}
						<Alert.Root class="mt-3">
							<Alert.Title>Overlap warning</Alert.Title>
							<Alert.Description>
								{#if round.overlapWarnings?.representativeConflict}
									Another interview in your company schedule overlaps this time.
								{/if}
								{#if round.overlapWarnings?.studentConflict}
									The student has another interview at an overlapping time.
								{/if}
								No unrelated appointment details are shown.
							</Alert.Description>
						</Alert.Root>
					{/if}

					{#if round.cancelled}
						<Alert.Root class="mt-3">
							<Alert.Title>Interview cancelled</Alert.Title>
							<Alert.Description>{round.cancelReason ?? "The upcoming interview was cancelled."}</Alert.Description>
						</Alert.Root>
					{/if}

					{#if round.rescheduleRequests.length > 0}
						<div class="mt-4">
							<h5 class="text-sm font-semibold">Reschedule requests</h5>
							<ul class="mt-2 flex flex-col gap-2">
								{#each round.rescheduleRequests as request, requestIndex (request.id ?? requestIndex)}
									<li class="rounded-lg border border-border bg-card p-3 text-sm">
										<p class="text-xs text-muted-foreground">
											{rescheduleStatusLabel(request.status)} · Requested {formatPhilippineDateTime(request.requestedAt)}
										</p>
										<p class="mt-1">{request.reason ?? "No reason recorded."}</p>
										{#if request.proposedStartsAt || request.alternativeStartsAt}
											<p class="mt-1 text-xs text-muted-foreground">
												Requested or proposed time: {formatPhilippineDateTime(request.alternativeStartsAt ?? request.proposedStartsAt)}
											</p>
										{/if}
										{#if request.decisionReason}
											<p class="mt-1 text-xs text-muted-foreground">Decision reason: {request.decisionReason}</p>
										{/if}
									</li>
								{/each}
							</ul>
						</div>
					{/if}

					{#each pendingRequestsOf(round) as request (request.id ?? request.proposedStartsAt ?? request.requestedAt)}
						{#if request.id}
							<div class="mt-3 grid gap-3 rounded-lg border border-border bg-card p-3">
								<form method="POST" action="?/approveReschedule" class="flex flex-wrap items-end gap-2" use:enhance={enhanceInterview("approve")}>
									<input type="hidden" name="requestId" value={request.id} />
									<Field.Field>
										<Field.FieldLabel for={`approve-time-${request.id}`}>Approved time (optional)</Field.FieldLabel>
										<Input id={`approve-time-${request.id}`} name="scheduledAt" type="datetime-local" />
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for={`approve-duration-${request.id}`}>Duration minutes (optional)</Field.FieldLabel>
										<Input id={`approve-duration-${request.id}`} name="durationMinutes" type="number" min={5} max={480} />
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for={`approve-reason-${request.id}`}>Decision reason (optional)</Field.FieldLabel>
										<Input id={`approve-reason-${request.id}`} name="reason" maxlength={500} />
									</Field.Field>
									<Button type="submit" disabled={interviewPending !== null} aria-busy={interviewPending === "approve"}>
										{interviewPending === "approve" ? "Approving…" : "Approve reschedule"}
									</Button>
								</form>
								<form method="POST" action="?/proposeAlternative" class="flex flex-wrap items-end gap-2" use:enhance={enhanceInterview("alternative")}>
									<input type="hidden" name="requestId" value={request.id} />
									<Field.Field>
										<Field.FieldLabel for={`alternative-time-${request.id}`}>Alternative time</Field.FieldLabel>
										<Input id={`alternative-time-${request.id}`} name="scheduledAt" type="datetime-local" required />
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for={`alternative-duration-${request.id}`}>Duration minutes (optional)</Field.FieldLabel>
										<Input id={`alternative-duration-${request.id}`} name="durationMinutes" type="number" min={5} max={480} />
									</Field.Field>
									<Button type="submit" variant="outline" disabled={interviewPending !== null} aria-busy={interviewPending === "alternative"}>
										{interviewPending === "alternative" ? "Proposing…" : "Propose alternative"}
									</Button>
								</form>
								<form method="POST" action="?/declineReschedule" class="flex flex-wrap items-end gap-2" use:enhance={enhanceInterview("decline")}>
									<input type="hidden" name="requestId" value={request.id} />
									<Field.Field>
										<Field.FieldLabel for={`decline-reason-${request.id}`}>Decline reason</Field.FieldLabel>
										<Input id={`decline-reason-${request.id}`} name="reason" required minlength={5} maxlength={500} />
									</Field.Field>
									<Button type="submit" variant="destructive" disabled={interviewPending !== null} aria-busy={interviewPending === "decline"}>
										{interviewPending === "decline" ? "Declining…" : "Decline reschedule"}
									</Button>
								</form>
							</div>
						{/if}
					{/each}

					{#if !round.cancelled && round.id}
						<div class="mt-3 grid gap-3 sm:grid-cols-2">
							{#if !round.attendanceOutcome}
								<form method="POST" action="?/recordAttendance" class="flex flex-wrap items-end gap-2" use:enhance={enhanceInterview("attendance")}>
									<input type="hidden" name="interviewId" value={round.id} />
									<Field.Field>
										<Field.FieldLabel for={`attendance-outcome-${round.id}`}>Actual attendance</Field.FieldLabel>
										<Select.Root type="single" name="outcome" bind:value={attendanceOutcome} items={[{ label: "Completed", value: "completed" }, { label: "Absent", value: "absent" }]}>
											<Select.Trigger id={`attendance-outcome-${round.id}`} class="w-full">
												<Select.Value placeholder="Choose outcome" />
											</Select.Trigger>
											<Select.Content>
												<Select.Item value="completed">Completed</Select.Item>
												<Select.Item value="absent">Absent</Select.Item>
											</Select.Content>
										</Select.Root>
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for={`attendance-note-${round.id}`}>Attendance note (optional)</Field.FieldLabel>
										<Input id={`attendance-note-${round.id}`} name="note" maxlength={500} />
									</Field.Field>
									<Button type="submit" variant="outline" disabled={interviewPending !== null} aria-busy={interviewPending === "attendance"}>
										{interviewPending === "attendance" ? "Recording…" : "Record attendance"}
									</Button>
								</form>
							{/if}
						</div>

						<details class="mt-3 rounded-lg border border-border bg-card p-3">
							<summary class="cursor-pointer text-sm font-medium">Change time or cancel this round</summary>
							<form method="POST" action="?/changeInterview" class="mt-3 grid gap-3 sm:grid-cols-2" use:enhance={enhanceInterview("change")}>
								<input type="hidden" name="interviewId" value={round.id} />
								<Field.Field>
									<Field.FieldLabel for={`change-time-${round.id}`}>New time (optional)</Field.FieldLabel>
									<Input id={`change-time-${round.id}`} name="scheduledAt" type="datetime-local" />
								</Field.Field>
								<Field.Field>
									<Field.FieldLabel for={`change-duration-${round.id}`}>Duration minutes (optional)</Field.FieldLabel>
									<Input id={`change-duration-${round.id}`} name="durationMinutes" type="number" min={5} max={480} />
								</Field.Field>
								<Field.Field>
									<Field.FieldLabel for={`change-title-${round.id}`}>Title (optional)</Field.FieldLabel>
									<Input id={`change-title-${round.id}`} name="title" maxlength={160} />
								</Field.Field>
								<Field.Field>
									<Field.FieldLabel for={`change-reason-${round.id}`}>Change reason</Field.FieldLabel>
									<Textarea id={`change-reason-${round.id}`} name="reason" rows={2} required minlength={5} maxlength={500} />
								</Field.Field>
								<div class="sm:col-span-2 flex flex-wrap gap-2">
									<Button type="submit" disabled={interviewPending !== null} aria-busy={interviewPending === "change"}>
										{interviewPending === "change" ? "Saving…" : "Save new time"}
									</Button>
								</div>
							</form>
							<form method="POST" action="?/cancelInterview" class="mt-3 flex flex-wrap items-end gap-2" use:enhance={enhanceInterview("cancel")}>
								<input type="hidden" name="interviewId" value={round.id} />
								<Field.Field>
									<Field.FieldLabel for={`cancel-reason-${round.id}`}>Cancellation reason</Field.FieldLabel>
									<Input id={`cancel-reason-${round.id}`} name="reason" required minlength={5} maxlength={500} />
								</Field.Field>
								<Button type="submit" variant="destructive" disabled={interviewPending !== null} aria-busy={interviewPending === "cancel"}>
									{interviewPending === "cancel" ? "Cancelling…" : "Cancel interview"}
								</Button>
							</form>
						</details>
					{/if}
				</article>
			{:else}
				<p class="text-sm text-muted-foreground">No interview rounds are scheduled yet.</p>
			{/each}

			{#if !application.accessRevoked}
				<details class="rounded-lg border border-border bg-card p-3" open={application.interview === null}>
					<summary class="cursor-pointer text-sm font-medium">Schedule another interview round</summary>
					<form method="POST" action="?/scheduleInterview" class="mt-3 grid gap-3 sm:grid-cols-2" use:enhance={enhanceInterview("schedule")}>
						<Field.Field>
							<Field.FieldLabel for="interview-mode">Mode</Field.FieldLabel>
							<Select.Root type="single" name="mode" bind:value={scheduleMode} items={[{ label: "Onsite", value: "onsite" }, { label: "Phone", value: "phone" }, { label: "Video", value: "video" }]}>
								<Select.Trigger id="interview-mode" class="w-full">
									<Select.Value placeholder="Choose mode" />
								</Select.Trigger>
								<Select.Content>
									<Select.Item value="onsite">Onsite</Select.Item>
									<Select.Item value="phone">Phone</Select.Item>
									<Select.Item value="video">Video</Select.Item>
								</Select.Content>
							</Select.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="interview-time">Interview time</Field.FieldLabel>
							<Input id="interview-time" name="scheduledAt" type="datetime-local" required />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="interview-duration">Duration minutes (optional, default 30)</Field.FieldLabel>
							<Input id="interview-duration" name="durationMinutes" type="number" min={5} max={480} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="interview-title">Round title (optional)</Field.FieldLabel>
							<Input id="interview-title" name="title" maxlength={160} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="interview-location">Onsite location (optional)</Field.FieldLabel>
							<Textarea id="interview-location" name="location" rows={2} maxlength={300} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="interview-phone">Phone contact or instructions (optional)</Field.FieldLabel>
							<Input id="interview-phone" name="phoneContact" maxlength={80} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="interview-video">Video meeting link (optional)</Field.FieldLabel>
							<Input id="interview-video" name="videoLink" maxlength={500} />
						</Field.Field>
						<Field.Field class="sm:col-span-2">
							<Field.FieldLabel for="interview-instructions">Instructions (optional)</Field.FieldLabel>
							<Textarea id="interview-instructions" name="instructions" rows={3} maxlength={2000} />
						</Field.Field>
						<div class="sm:col-span-2 flex flex-wrap gap-2">
							<Button type="submit" disabled={interviewPending !== null} aria-busy={interviewPending === "schedule"}>
								{interviewPending === "schedule" ? "Scheduling…" : "Schedule interview"}
							</Button>
						</div>
					</form>
				</details>
			{/if}
		</CardContent>
	</Card>

	{#if application.previousAttempts.length > 0}
		<Card>
			<CardHeader>
				<h3 class="text-base font-semibold">Previous attempts</h3>
			</CardHeader>
			<CardContent>
				<ul class="flex flex-col divide-y divide-border">
					{#each reasonEntry as attempt (attempt.applicationId)}
						<li class="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
							<div>
								<p class="text-sm font-medium">
									Attempt {attempt.attemptNumber} · {outcomeLabel(attempt.outcome)}
								</p>
								<p class="text-xs text-muted-foreground">
									Submitted {formatPhilippineDateTime(attempt.submittedAt)}
								</p>
								{#if attempt.rejectionReason}
									<p class="mt-1 text-sm text-muted-foreground">
										Rejection reason: {attempt.rejectionReason}
									</p>
								{/if}
								{#if attempt.withdrawalReason}
									<p class="mt-1 text-sm text-muted-foreground">
										Withdrawal reason: {attempt.withdrawalReason}
									</p>
								{/if}
							</div>
							<Button
								href={`/company-representative/applications/${attempt.applicationId}`}
								variant="outline"
								size="sm"
							>
								Open summary
							</Button>
						</li>
					{/each}
				</ul>
			</CardContent>
		</Card>
	{/if}

	<Card>
		<CardHeader>
			<h3 class="text-base font-semibold">Candidate facts</h3>
		</CardHeader>
		<CardContent>
			{#if application.accessRevoked}
				<p class="text-sm text-muted-foreground">
					Contact details, message, skills and submitted files were removed when this attempt ended.
				</p>
			{:else}
				<dl class="grid gap-3 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-xs text-muted-foreground">Authorized email</dt>
						<dd class="mt-0.5 break-all font-medium">{application.applicant.email ?? "Not shared"}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Authorized phone</dt>
						<dd class="mt-0.5 font-medium">{application.applicant.phone ?? "Not provided"}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Program and year</dt>
						<dd class="mt-0.5 font-medium">
							{application.applicant.programCode} · {application.applicant.programName} · Year {application.applicant.yearLevel}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Required hours</dt>
						<dd class="mt-0.5 font-medium">
							{application.applicant.requiredHours === null ? "Not stated" : `${application.applicant.requiredHours} hours`}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Section</dt>
						<dd class="mt-0.5 font-medium">{application.applicant.sectionName ?? "Not stated"}</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Student ID</dt>
						<dd class="mt-0.5 font-mono font-medium">{application.applicant.studentId ?? "Not recorded"}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-xs text-muted-foreground">
							Listed skills ({application.applicant.skills.length})
						</dt>
						<dd class="mt-1 text-sm">
							{#if application.applicant.skills.length === 0}
								No skills listed
							{:else}
								{application.applicant.skills.join(", ")}
							{/if}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Matched required skills</dt>
						<dd class="mt-1 text-sm">
							{application.applicant.matchedRequiredSkills.length === 0
								? "None matched"
								: application.applicant.matchedRequiredSkills.join(", ")}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Matched preferred skills</dt>
						<dd class="mt-1 text-sm">
							{application.applicant.matchedPreferredSkills.length === 0
								? "None matched"
								: application.applicant.matchedPreferredSkills.join(", ")}
						</dd>
					</div>
				</dl>
				<Separator class="my-4" />
				<h4 class="text-sm font-semibold">Application message</h4>
				{#if application.coverNote && application.coverNote.trim().length > 0}
					<p class="mt-2 text-sm leading-6 whitespace-pre-line">{application.coverNote}</p>
				{:else}
					<p class="mt-1 text-sm text-muted-foreground">No message was added.</p>
				{/if}
			{/if}
		</CardContent>
	</Card>

	{#if !application.accessRevoked}
		<Card>
			<CardHeader>
				<h3 class="text-base font-semibold">Submitted documents</h3>
			</CardHeader>
			<CardContent>
				<ul class="flex flex-col gap-3">
					{#each application.documents as document (document.id + document.kind)}
						<li class="rounded-lg border border-border bg-background p-3">
							<p class="flex items-center gap-2 text-sm font-medium">
								<HugeiconsIcon icon={File02Icon} class="size-4" aria-hidden="true" />
								{document.label}
							</p>
							<p class="mt-1 break-all text-sm">{document.fileName}</p>
							<p class="mt-0.5 text-xs text-muted-foreground">
								Uploaded {formatPhilippineDateTime(document.uploadedAt)}
							</p>
							<Button href={document.downloadHref} variant="outline" size="sm" class="mt-2 min-h-9">
								Download {document.label.toLowerCase()}
							</Button>
						</li>
					{:else}
						<li class="text-sm text-muted-foreground">No submitted documents are recorded.</li>
					{/each}
				</ul>
			</CardContent>
		</Card>
	{/if}

	{#if application.timeline.length > 0}
		<Card>
			<CardHeader>
				<h3 class="text-base font-semibold">Authorized history</h3>
			</CardHeader>
			<CardContent>
				<ol class="flex flex-col gap-3">
					{#each application.timeline as event, index (event.action + event.occurredAt + index)}
						<li class="rounded-lg border border-border bg-background p-3">
							<p class="text-sm font-medium">{event.title}</p>
							<p class="mt-1 text-xs text-muted-foreground">
								{formatPhilippineDateTime(event.occurredAt)} · {event.actorName ?? event.actorRole}
							</p>
							{#if event.detail}
								<p class="mt-1 text-sm text-muted-foreground">{event.detail}</p>
							{/if}
							{#if event.reason && event.reason !== event.detail}
								<p class="mt-1 text-sm text-muted-foreground">Reason: {event.reason}</p>
							{/if}
						</li>
					{/each}
				</ol>
			</CardContent>
		</Card>
	{/if}
</div>
