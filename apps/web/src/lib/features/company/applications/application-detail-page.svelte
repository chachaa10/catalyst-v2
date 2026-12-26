<script lang="ts">
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import {
		actionDataOf,
		actionErrorOf,
		actionFieldErrorOf,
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
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import { formatPhilippineDateTime } from "#lib/features/student/recruitment/shared/format.ts";

	import type { ApplicationDetailPageData } from "./types.ts";
	import {
		canReject,
		canShortlist,
		canStartReview,
		outcomeLabel,
		outcomeTone,
	} from "./view.ts";

	interface Props {
		data: ApplicationDetailPageData;
		form?: unknown;
	}

	let { data, form }: Props = $props();

	let pending = $state<string | null>(null);
	let localError = $state<string | null>(null);
	let rejectOpen = $state(false);
	let rejectReason = $state("");

	const application = $derived(data.application);
	const formRecord = $derived(isActionRecord(form) ? form : undefined);
	const formError = $derived(actionErrorOf(formRecord));
	const shownError = $derived(localError ?? formError ?? null);

	const formMessage = $derived(
		isString(formRecord?.["message"]) ? formRecord["message"] : ""
	);

	const rejectReasonError = $derived(actionFieldErrorOf(formRecord, "reason"));

	const enhanceDecision: (name: string) => SubmitFunction =
		(name) => () => {
			pending = name;
			localError = null;

			return async ({ result, update }) => {
				if (result.type === "failure" || result.type === "error") {
					const payload =
						result.type === "failure" && isActionRecord(result.data)
							? actionDataOf(result.data)
							: undefined;

					pending = null;
					localError =
						actionErrorOf(payload) ??
						"Could not save the review decision. Try again.";

					return;
				}

				pending = null;
				rejectOpen = false;
				rejectReason = "";
				await update({ reset: false });
			};
		};

	const reasonEntry = $derived(
		application.previousAttempts.toSorted(
			(left, right) => right.attemptNumber - left.attemptNumber
		)
	);
</script>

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
			<Alert.Title>Decision recorded</Alert.Title>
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
