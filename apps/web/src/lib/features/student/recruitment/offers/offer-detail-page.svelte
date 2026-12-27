<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import Money01Icon from "@hugeicons/core-free-icons/Money01Icon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import { enhance } from "$app/forms";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { onMount } from "svelte";
	import type { SubmitFunction } from "$app/forms";

	import {
		actionErrorOf,
		actionFieldErrorOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import {
		formatStudentDate,
		formatStudentDateTime
	} from "#lib/features/student/format.ts";

	import EmployerMark from "#lib/features/student/recruitment/shared/employer-mark.svelte";
	import {
		allowanceSummary,
		formatPhilippineDateTime,
		philippineTimeRemaining
	} from "#lib/features/student/recruitment/shared/format.ts";
	import type { OfferDetailPageData } from "./types.ts";
	import {
		manilaDateTimeInputValue,
		offerPayLabel,
		offerStatusLabel,
		offerStatusTone
	} from "./view.ts";

	interface Props {
		data: OfferDetailPageData;
	}

	let { data }: Props = $props();

	let nowMs = $state(Date.now());
	let acceptOpen = $state(false);
	let acceptAck = $state(false);
	let alternateAck = $state(false);
	let acceptBusy = $state(false);
	let acceptError = $state<string | null>(null);
	let acceptFieldError = $state<string | null>(null);
	let alternateFieldError = $state<string | null>(null);
	let declineOpen = $state(false);
	let declineBusy = $state(false);
	let declineError = $state<string | null>(null);
	let declineFieldError = $state<string | null>(null);
	let extensionBusy = $state(false);
	let extensionError = $state<string | null>(null);
	let extensionFieldError = $state<string | null>(null);
	const idPrefix = $props.id();
	const declineReasonId = `${idPrefix}-decline-reason`;
	const acceptAckId = `${idPrefix}-accept-ack`;
	const alternateAckId = `${idPrefix}-alternate-ack`;
	const extensionDeadlineId = `${idPrefix}-extension-deadline`;
	const extensionReasonId = `${idPrefix}-extension-reason`;

	onMount(() => {
		nowMs = Date.now();

		const timer = setInterval(() => {
			nowMs = Date.now();
		}, 30_000);

		return () => clearInterval(timer);
	});

	const acceptHandler: SubmitFunction = () => {
		acceptBusy = true;
		acceptError = null;
		acceptFieldError = null;
		alternateFieldError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				acceptBusy = false;
				acceptError =
					actionErrorOf(payload) ??
					"Could not accept the offer. Review the offer and try again.";
				acceptFieldError =
					actionFieldErrorOf(payload, "acknowledged") ?? null;
				alternateFieldError =
					actionFieldErrorOf(payload, "alternateBranchAcknowledged") ??
					null;

				return;
			}

			if (result.type === "error") {
				acceptBusy = false;
				acceptError = "Could not accept the offer. Try again.";

				return;
			}

			acceptBusy = false;
			acceptOpen = false;
			await update();
		};
	};

	const extensionHandler: SubmitFunction = () => {
		extensionBusy = true;
		extensionError = null;
		extensionFieldError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				extensionBusy = false;
				extensionError =
					actionErrorOf(payload) ??
					"Could not request an extension. Try again.";
				extensionFieldError =
					actionFieldErrorOf(payload, "requestedUntil") ??
					actionFieldErrorOf(payload, "reason") ??
					null;

				return;
			}

			if (result.type === "error") {
				extensionBusy = false;
				extensionError = "Could not request an extension. Try again.";

				return;
			}

			extensionBusy = false;
			await update();
		};
	};

	const declineHandler: SubmitFunction = () => {
		declineBusy = true;
		declineError = null;
		declineFieldError = null;

		return async ({ result, update }) => {
			if (result.type === "failure") {
				const payload = isActionRecord(result.data)
					? result.data
					: undefined;

				declineBusy = false;
				declineError =
					actionErrorOf(payload) ??
					"Could not decline the offer. Try again.";
				declineFieldError = actionFieldErrorOf(payload, "reason") ?? null;

				return;
			}

			if (result.type === "error") {
				declineBusy = false;
				declineError = "Could not decline the offer. Try again.";

				return;
			}

			declineBusy = false;
			declineOpen = false;
			await update();
		};
	};
</script>

{#if data.kind === "error"}
	<FeedbackState
		kind="error"
		title="We could not load this offer"
		description={data.message}
		href="/student/applications?tab=offers"
		actionLabel="Back to offers"
	/>
{:else}
	{@const offer = data.offer}
	{@const remaining = philippineTimeRemaining(offer.responseDeadline, nowMs)}
	{@const allowance = allowanceSummary(offer.allowanceCentavos, offer.allowanceContext)}
	{@const pending = offer.status === "pending"}
	{@const open = pending && !remaining.expired}
	{@const preview = offer.preview}
	<div class="flex flex-col gap-5">
		<PageHeader title="Offer details" description={`${offer.companyName} · ${offer.role}`}>
			<Button href="/student/applications?tab=offers" variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
				My applications
			</Button>
		</PageHeader>

		<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="offer-summary-heading">
			<div class="flex flex-wrap items-start gap-4">
				<EmployerMark large name={offer.companyName} />
				<div class="min-w-0 flex-1">
					<h2 id="offer-summary-heading" class="text-2xl leading-tight font-semibold text-foreground">
						{offer.role}
					</h2>
					<p class="mt-1 text-base font-medium text-foreground">{offer.companyName}</p>
					<p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
						<span class="inline-flex items-center gap-1">
							<HugeiconsIcon icon={MapPinIcon} class="size-4" aria-hidden="true" />
							{offer.offeredLocation}
						</span>
						<span aria-hidden="true">·</span>
						<span>{offer.workArrangement}</span>
						<span aria-hidden="true">·</span>
						<span>{offer.programLabel}</span>
					</p>
					<p class="mt-1 text-xs text-muted-foreground">
						Applied location: {offer.appliedLocation}
						{offer.alternateLocation ? " · Alternate location proposed" : ""}
					</p>
					<div class="mt-3 flex flex-wrap items-center gap-2">
						<StatusBadge label={offerStatusLabel(offer.status)} tone={offerStatusTone(offer.status)} />
						{#if pending}
							<span class="text-sm font-medium text-foreground" aria-live="polite">
								{remaining.expired ? "Deadline passed" : remaining.label}
							</span>
						{/if}
					</div>
				</div>
			</div>

			{#if pending && remaining.expired}
				<Alert.Root variant="destructive" class="mt-4">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>The response deadline passed</Alert.Title>
					<Alert.Description>
						This offer cannot be answered after its deadline. Reload the page so the school records the expired state.
					</Alert.Description>
					<Alert.Action>
						<Button href={`/student/offers/${offer.id}`} variant="outline" size="sm">Refresh offer</Button>
					</Alert.Action>
				</Alert.Root>
			{:else if !pending}
				<Alert.Root class="mt-4">
					<Alert.Title>This offer is closed</Alert.Title>
					<Alert.Description>
						The offer is {offerStatusLabel(offer.status).toLowerCase()}. History stays visible and no response is accepted.
						{#if offer.respondedAt}
							{#if offer.status === "expired"}
								Expired {formatStudentDateTime(offer.respondedAt)}.
							{:else if offer.status === "accepted" || offer.status === "declined"}
								Answered {formatStudentDateTime(offer.respondedAt)}.
							{:else}
								Withdrawn {formatStudentDateTime(offer.respondedAt)}.
							{/if}
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if offer.alternateLocation}
				<Alert.Root class="mt-4">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Alternate workplace proposed</Alert.Title>
					<Alert.Description>
						The company proposed {offer.offeredLocation} instead of your applied location {offer.appliedLocation}. Accepting requires separate express consent to the alternate location.
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if offer.companyPdf}
				<div class="mt-4">
					<Button href={offer.companyPdf.href} variant="outline" size="sm" class="min-h-9">
						<HugeiconsIcon icon={File02Icon} data-icon="inline-start" aria-hidden="true" />
						Download company PDF: {offer.companyPdf.fileName}
					</Button>
				</div>
			{/if}

			<dl class="mt-5 grid grid-cols-1 gap-4 rounded-lg border border-border bg-background p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
				<div>
					<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
						<HugeiconsIcon icon={Money01Icon} class="size-4" aria-hidden="true" />
						Allowance
					</dt>
					<dd class="mt-1 font-semibold text-foreground">
						{offerPayLabel(allowance, offer.allowanceCentavos)}
					</dd>
				</div>
				<div>
					<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
						<HugeiconsIcon icon={Clock01Icon} class="size-4" aria-hidden="true" />
						Schedule
					</dt>
					<dd class="mt-1 font-semibold text-foreground">{offer.schedule ?? "Not stated"}</dd>
				</div>
				<div>
					<dt class="text-xs text-muted-foreground">Offer version</dt>
					<dd class="mt-1 font-semibold text-foreground">Version {offer.versionNo}</dd>
				</div>
				<div>
					<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
						<HugeiconsIcon icon={Calendar03Icon} class="size-4" aria-hidden="true" />
						Expected start
					</dt>
					<dd class="mt-1 font-semibold text-foreground">
						{formatStudentDate(offer.expectedStartDate)}
					</dd>
				</div>
				<div class="sm:col-span-2 lg:col-span-3">
					<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
						<HugeiconsIcon icon={Calendar03Icon} class="size-4" aria-hidden="true" />
						Response deadline
					</dt>
					<dd class="mt-1 font-semibold text-foreground">
						{formatPhilippineDateTime(offer.responseDeadline)}
					</dd>
					{#if pending}
						<dd class="mt-0.5 text-xs text-muted-foreground" aria-live="polite">
							{remaining.expired ? "Expired" : remaining.label}
						</dd>
					{/if}
				</div>
			</dl>
		</section>

		<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="offer-role-heading">
			<h2 id="offer-role-heading" class="text-base font-semibold text-foreground">Role and requirements</h2>
			<div class="mt-4 flex flex-col gap-4">
				<div>
					<h3 class="text-sm font-semibold text-foreground">Duties</h3>
					<p class="mt-1 text-sm leading-6 whitespace-pre-line text-foreground/90">{offer.duties}</p>
				</div>
				{#if offer.description.trim().length > 0 && offer.description !== offer.duties}
					<div>
						<h3 class="text-sm font-semibold text-foreground">About the role</h3>
						<p class="mt-1 text-sm leading-6 whitespace-pre-line text-muted-foreground">{offer.description}</p>
					</div>
				{/if}
				<div>
					<h3 class="text-sm font-semibold text-foreground">Requirements</h3>
					{#if offer.qualifications}
						<p class="mt-1 text-sm leading-6 whitespace-pre-line text-foreground/90">{offer.qualifications}</p>
					{:else}
						<p class="mt-1 text-sm text-muted-foreground">No written qualification notes were added.</p>
					{/if}
					<div class="mt-3 grid gap-3 sm:grid-cols-2">
						<div>
							<p class="text-xs font-medium text-muted-foreground">Required skills</p>
							<div class="mt-2 flex flex-wrap gap-1.5">
								{#each offer.requiredSkills as skill (skill)}
									<Badge variant="secondary">{skill}</Badge>
								{:else}
									<p class="text-sm text-muted-foreground">None stated.</p>
								{/each}
							</div>
						</div>
						<div>
							<p class="text-xs font-medium text-muted-foreground">Preferred skills</p>
							<div class="mt-2 flex flex-wrap gap-1.5">
								{#each offer.preferredSkills as skill (skill)}
									<Badge variant="outline">{skill}</Badge>
								{:else}
									<p class="text-sm text-muted-foreground">None stated.</p>
								{/each}
							</div>
						</div>
					</div>
				</div>
				<Separator />
				<div>
					<h3 class="flex items-center gap-2 text-sm font-semibold text-foreground">
						<HugeiconsIcon icon={File02Icon} class="size-4" aria-hidden="true" />
						Employer message
					</h3>
					{#if offer.senderNote}
						<p class="mt-1 text-sm leading-6 whitespace-pre-line text-foreground/90">{offer.senderNote}</p>
					{:else}
						<p class="mt-1 text-sm text-muted-foreground">No employer message was added.</p>
					{/if}
				</div>
			</div>
		</section>

		<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="offer-letter-heading">
			<h2 id="offer-letter-heading" class="text-base font-semibold text-foreground">Issued offer letter</h2>
			<p class="mt-1 text-sm text-muted-foreground">{offer.letter.title}</p>
			<p class="mt-3 text-sm leading-6 whitespace-pre-line text-foreground/90">{offer.letter.body}</p>
			<p class="mt-3 text-xs text-muted-foreground">
				Generated {formatPhilippineDateTime(offer.letter.issuedAt)} for deadline {formatPhilippineDateTime(offer.letter.responseDeadline)}.
			</p>
		</section>

		{#if pending}
			<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="offer-extension-heading">
				<h2 id="offer-extension-heading" class="text-base font-semibold text-foreground">Request more time</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					The request is posted in the application conversation. The current deadline {formatPhilippineDateTime(offer.responseDeadline)} stays in force until the representative approves a new deadline before it expires.
				</p>
				{#if offer.extensionRequests.length > 0}
					<ul class="mt-3 flex flex-col gap-2">
						{#each offer.extensionRequests as request (request.id)}
							<li class="rounded-lg border border-border bg-background p-3 text-sm">
								<p class="font-medium">Requested until {formatPhilippineDateTime(request.requestedUntil)} · {request.status}</p>
								{#if request.reason}
									<p class="mt-1 text-muted-foreground">Reason: {request.reason}</p>
								{/if}
								{#if request.decisionReason}
									<p class="mt-1 text-xs text-muted-foreground">{request.decisionReason}</p>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
				<form method="POST" action="?/requestExtension" class="mt-4 flex flex-col gap-4" use:enhance={extensionHandler}>
					{#if extensionError}
						<Alert.Root variant="destructive">
							<Alert.Title>We could not request an extension</Alert.Title>
							<Alert.Description>{extensionError}</Alert.Description>
						</Alert.Root>
					{/if}
					<Field.Field data-invalid={extensionFieldError !== null}>
						<Field.FieldLabel for={extensionDeadlineId}>Requested deadline</Field.FieldLabel>
						<Input id={extensionDeadlineId} name="requestedUntil" type="datetime-local" required value={manilaDateTimeInputValue(offer.responseDeadline)} />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={extensionReasonId}>Reason (optional)</Field.FieldLabel>
						<Textarea id={extensionReasonId} name="reason" rows={2} maxlength={500} />
					</Field.Field>
					{#if extensionFieldError}
						<Field.FieldError>{extensionFieldError}</Field.FieldError>
					{/if}
					<div>
						<Button type="submit" variant="outline" disabled={extensionBusy} aria-busy={extensionBusy}>
							{extensionBusy ? "Requesting extension…" : "Request extension"}
						</Button>
					</div>
				</form>
			</section>
		{/if}

		<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="offer-response-heading">
			<h2 id="offer-response-heading" class="text-base font-semibold text-foreground">
				Your response
			</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Accepting confirms one placement and closes competing paths. Upcoming interviews to cancel · {preview.competingApplications.flatMap((item) => item.interviews).length}. Declining releases this offer and keeps the application available for another offer.
			</p>

			{#if pending}
				<dl class="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-border bg-background p-3 text-sm sm:grid-cols-3">
					<div>
						<dt class="text-xs text-muted-foreground">Competing applications</dt>
						<dd class="mt-0.5 font-semibold text-foreground">
							{preview.competingApplications.length}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Competing pending offers</dt>
						<dd class="mt-0.5 font-semibold text-foreground">
							{preview.competingOffers.length}
						</dd>
					</div>
					<div>
						<dt class="text-xs text-muted-foreground">Outstanding external requests</dt>
						<dd class="mt-0.5 font-semibold text-foreground">
							{preview.outstandingExternalRequests.length}
						</dd>
					</div>
				</dl>

				{#if preview.targetSummary}
					<dl class="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-border bg-background p-3 text-sm sm:grid-cols-3">
						<div>
							<dt class="text-xs text-muted-foreground">Confirmed placements at this branch</dt>
							<dd class="mt-0.5 font-semibold text-foreground">
								{preview.targetSummary.confirmedPlacements} of {preview.targetSummary.target}
							</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Other valid pending offers</dt>
							<dd class="mt-0.5 font-semibold text-foreground">
								{preview.targetSummary.pendingOffers}
							</dd>
						</div>
						<div>
							<dt class="text-xs text-muted-foreground">Projected after acceptance</dt>
							<dd class="mt-0.5 font-semibold text-foreground">
								{preview.targetSummary.projectedIfAccepted}
							</dd>
						</div>
					</dl>
					{#if preview.targetSummary.exceedsTarget}
						<Alert.Root class="mt-3">
							<Alert.Title>Target warning</Alert.Title>
							<Alert.Description>
								This acceptance would exceed the branch target of {preview.targetSummary.target}. The offer remains valid and can still be accepted.
							</Alert.Description>
						</Alert.Root>
					{/if}
				{/if}

				{#if preview.blockedReasons.length > 0}
					<Alert.Root variant="destructive" class="mt-4">
						<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
						<Alert.Title>You cannot accept this offer right now</Alert.Title>
						{#each preview.blockedReasons as reason (reason)}
							<Alert.Description>{reason}</Alert.Description>
						{/each}
					</Alert.Root>
				{/if}

				<div class="mt-4 flex flex-wrap items-center gap-2">
					<Dialog.Root bind:open={acceptOpen}>
						<Dialog.Trigger>
							{#snippet child({ props })}
								<Button {...props} type="button" class="min-h-9" disabled={!open || !preview.canAccept}>
									Accept offer
								</Button>
							{/snippet}
						</Dialog.Trigger>
						<Dialog.Content class="max-h-[85dvh] max-w-lg overflow-y-auto">
							<Dialog.Header>
								<Dialog.Title>Accept offer from {offer.companyName}?</Dialog.Title>
								<Dialog.Description>
									Accepting confirms one placement for {offer.role} at {offer.offeredLocation}. The school rechecks eligibility, company status and the single-placement rule.
								</Dialog.Description>
							</Dialog.Header>
							<form method="POST" action="?/acceptOffer" novalidate class="mt-4 flex flex-col gap-4" use:enhance={acceptHandler}>
								{#if acceptError}
									<Alert.Root variant="destructive">
										<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
										<Alert.Title>We could not accept the offer</Alert.Title>
										<Alert.Description>{acceptError}</Alert.Description>
									</Alert.Root>
								{/if}

								<div class="rounded-lg border border-border bg-background p-3 text-sm">
									<p class="font-medium text-foreground">Affected records with this acceptance</p>
									<dl class="mt-2 grid grid-cols-1 gap-2 text-sm">
										<div>
											<dt class="text-xs text-muted-foreground">
												Competing ongoing applications ({preview.competingApplications.length})
											</dt>
											<dd class="mt-0.5 text-foreground">
												{#if preview.competingApplications.length === 0}
													None
												{:else}
													<ul class="flex flex-col gap-0.5">
														{#each preview.competingApplications as item (item.slug)}
															<li>{item.role} at {item.companyName} ({item.status.replaceAll("_", " ")}){#each item.interviews as date (date)}<span class="block">Interview cancelled on acceptance · {formatPhilippineDateTime(date)}</span>{/each}</li>
														{/each}
													</ul>
												{/if}
											</dd>
										</div>
										<div>
											<dt class="text-xs text-muted-foreground">
												Pending offers on those applications ({preview.competingOffers.length})
											</dt>
											<dd class="mt-0.5 text-foreground">
												{#if preview.competingOffers.length === 0}
													None
												{:else}
													<ul class="flex flex-col gap-0.5">
														{#each preview.competingOffers as item (item.slug)}
															<li>{item.role} at {item.companyName} · due {formatPhilippineDateTime(item.responseDeadline)}</li>
														{/each}
													</ul>
												{/if}
											</dd>
										</div>
										<div>
											<dt class="text-xs text-muted-foreground">
												Outstanding external requests ({preview.outstandingExternalRequests.length})
											</dt>
											<dd class="mt-0.5 text-foreground">
												{#if preview.outstandingExternalRequests.length === 0}
													None
												{:else}
													<ul class="flex flex-col gap-0.5">
														{#each preview.outstandingExternalRequests as item (item.slug)}
															<li>{item.role} at {item.companyName} ({item.status.replaceAll("_", " ")})</li>
														{/each}
													</ul>
												{/if}
											</dd>
										</div>
									</dl>
								</div>

								<Field.Field data-invalid={acceptFieldError !== null}>
									<Field.Field orientation="horizontal" class="items-start">
										<Checkbox
											id={acceptAckId}
											bind:checked={acceptAck}
											aria-invalid={acceptFieldError !== null}
										/>
										<Field.FieldLabel for={acceptAckId} class="font-normal">
											I understand that accepting this offer creates one placement and closes my competing applications, cancels their upcoming interviews, withdraws their pending offers and closes my outstanding external requests.
										</Field.FieldLabel>
									</Field.Field>
									{#if acceptFieldError}
										<Field.FieldError>{acceptFieldError}</Field.FieldError>
									{/if}
								</Field.Field>

								{#if preview.requiresAlternateBranchConsent}
									<Field.Field data-invalid={alternateFieldError !== null}>
										<Field.Field orientation="horizontal" class="items-start">
											<Checkbox
												id={alternateAckId}
												bind:checked={alternateAck}
												aria-invalid={alternateFieldError !== null}
											/>
											<Field.FieldLabel for={alternateAckId} class="font-normal">
												{preview.alternateBranchConsentText ?? `I consent to the alternate location ${preview.offeredLocation} instead of my applied location ${preview.appliedLocation}.`}
											</Field.FieldLabel>
										</Field.Field>
										{#if alternateFieldError}
											<Field.FieldError>{alternateFieldError}</Field.FieldError>
										{/if}
									</Field.Field>
								{/if}

								<input type="hidden" name="acknowledged" value={acceptAck ? "true" : "false"} />
								<input type="hidden" name="alternateBranchAcknowledged" value={alternateAck ? "true" : "false"} />
								<div class="flex flex-wrap justify-end gap-2">
									<Dialog.Close>
										{#snippet child({ props })}
											<Button {...props} type="button" variant="outline" disabled={acceptBusy}>
												Cancel
											</Button>
										{/snippet}
									</Dialog.Close>
									<Button type="submit" disabled={acceptBusy || (preview.requiresAlternateBranchConsent && !alternateAck)} aria-busy={acceptBusy}>
										{#if acceptBusy}
											<Spinner data-icon="inline-start" />
										{:else}
											<HugeiconsIcon icon={Tick02Icon} data-icon="inline-start" aria-hidden="true" />
										{/if}
										{acceptBusy ? "Accepting offer…" : "Accept offer"}
									</Button>
								</div>
							</form>
						</Dialog.Content>
					</Dialog.Root>

					<AlertDialog.Root bind:open={declineOpen}>
						<AlertDialog.Trigger>
							{#snippet child({ props })}
								<Button {...props} type="button" variant="destructive" class="min-h-9" disabled={!open}>
									Decline offer
								</Button>
							{/snippet}
						</AlertDialog.Trigger>
						<AlertDialog.Content class="max-w-md">
							<AlertDialog.Header>
								<AlertDialog.Title>Decline this offer?</AlertDialog.Title>
								<AlertDialog.Description>
									This declines the offer from {offer.companyName} for {offer.role}. The offer is released and your application stays available for a later offer.
								</AlertDialog.Description>
							</AlertDialog.Header>
							<form method="POST" action="?/declineOffer" novalidate class="mt-4 flex flex-col gap-4" use:enhance={declineHandler}>
								{#if declineError}
									<Alert.Root variant="destructive">
										<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
										<Alert.Title>We could not decline the offer</Alert.Title>
										<Alert.Description>{declineError}</Alert.Description>
									</Alert.Root>
								{/if}
								<Field.Field data-invalid={declineFieldError !== null}>
									<Field.FieldLabel for={declineReasonId}>Reason for declining (optional)</Field.FieldLabel>
									<Textarea
										id={declineReasonId}
										name="reason"
										rows={3}
										maxlength={500}
										aria-invalid={declineFieldError !== null}
										placeholder="Share why you are declining this offer."
									/>
									{#if declineFieldError}
										<Field.FieldError>{declineFieldError}</Field.FieldError>
									{/if}
								</Field.Field>
								<div class="flex flex-wrap justify-end gap-2">
									<AlertDialog.Cancel type="button" variant="outline" disabled={declineBusy}>Keep offer</AlertDialog.Cancel>
									<Button type="submit" variant="destructive" disabled={declineBusy} aria-busy={declineBusy}>
										{#if declineBusy}
											<Spinner data-icon="inline-start" />
										{/if}
										{declineBusy ? "Declining offer…" : "Decline offer"}
									</Button>
								</div>
							</form>
						</AlertDialog.Content>
					</AlertDialog.Root>

					<Button href={`/student/applications/${offer.applicationId}`} variant="outline" class="min-h-9">
						View application
					</Button>
					<Button href={`/student/offers/compare?offers=${offer.id}`} variant="outline" class="min-h-9">
						Compare offers
					</Button>
				</div>
			{:else}
				<div class="mt-4 flex flex-wrap items-center gap-2">
					<Button href={offer.applicationHref} variant="outline" class="min-h-9">
						View application
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					</Button>
					<Button href={`/student/offers/compare?offers=${offer.id}`} variant="outline" class="min-h-9">
						Compare offers
					</Button>
				</div>
			{/if}
		</section>

		{#if offer.history.length > 1}
			<section class="rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="offer-history-heading">
				<h2 id="offer-history-heading" class="text-base font-semibold text-foreground">Offer history</h2>
				<ul class="mt-3 flex flex-col gap-2">
					{#each offer.history as item (item.id)}
						<li class="rounded-lg border border-border bg-background p-3 text-sm">
							<p class="font-medium">Version {item.versionNo} · {offerStatusLabel(item.status)}</p>
							<p class="mt-1 text-xs text-muted-foreground">
								Deadline {formatPhilippineDateTime(item.responseDeadline)} · Offered location {item.offeredLocation}
							</p>
							{#if item.withdrawnReason}
								<p class="mt-1">Withdrawal reason: {item.withdrawnReason}</p>
							{/if}
							{#if item.declineReason}
								<p class="mt-1">Decline reason: {item.declineReason}</p>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}
