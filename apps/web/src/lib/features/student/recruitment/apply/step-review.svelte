<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import type {
		StudentApplicationRequirement,
		StudentApplyApplicant,
		StudentApplyBranch,
		StudentApplyPosting,
		StudentApplyRecipient,
		StudentDocumentRef
	} from "@catalyst-v2/core/applications";

	interface Props {
		applicant: StudentApplyApplicant;
		branch: StudentApplyBranch | null;
		branchError?: string | null;
		consentChecked?: boolean;
		consentText: string;
		coverNote: string;
		documents: readonly {
			document: StudentDocumentRef | null;
			requirement: StudentApplicationRequirement;
		}[];
		fieldErrors: Record<string, string>;
		onEdit: (step: 1 | 2 | 3) => void;
		posting: StudentApplyPosting;
		recipient: StudentApplyRecipient;
		sharingChecked?: boolean;
		sharingText: string;
	}

	let {
		applicant,
		branch,
		branchError = null,
		consentChecked = $bindable(false),
		consentText,
		coverNote,
		documents,
		fieldErrors,
		onEdit,
		posting,
		recipient,
		sharingChecked = $bindable(false),
		sharingText
	}: Props = $props();
</script>

<div class="flex flex-col gap-6">
	<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="review-recipient-heading">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<h2 id="review-recipient-heading" class="text-base font-semibold text-foreground">
					Recipient and selected workplace
				</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					The employer receives only the authorized information and exact document versions below.
				</p>
			</div>
			<Button type="button" variant="outline" size="sm" onclick={() => onEdit(1)}>Edit details</Button>
		</div>
		<div class="mt-4 rounded-lg border border-border bg-background p-3">
			<p class="text-[17px] leading-snug font-semibold text-foreground">{posting.title}</p>
			<p class="mt-0.5 text-sm font-medium text-foreground">{recipient.companyName}</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{recipient.representativeName ?? "Authorized company representative"} · {recipient.contactEmail} · {recipient.contactPhone}
			</p>
			<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
				<span class="inline-flex items-center gap-1">
					<HugeiconsIcon icon={MapPinIcon} class="size-3.5" aria-hidden="true" />
					{branch?.address ?? posting.location}
				</span>
				<span aria-hidden="true">·</span>
				<span>Target {branch?.target ?? "not stated"} · {posting.programLabel}</span>
			</p>
			{#if branchError}
				<p class="mt-2 flex items-start gap-1.5 text-sm text-destructive">
					<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{branchError}
				</p>
			{/if}
			{#if posting.branchBased && branch !== null && !branch.accepting}
				<p class="mt-2 flex items-start gap-1.5 text-sm text-destructive">
					<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					The selected workplace is not accepting applications.
				</p>
			{/if}
		</div>
	</section>

	<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="review-student-heading">
		<h2 id="review-student-heading" class="text-base font-semibold text-foreground">
			Authorized student information and contacts
		</h2>
		<dl class="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
			<div>
				<dt class="text-xs text-muted-foreground">Full name</dt>
				<dd class="mt-0.5 font-medium text-foreground">{applicant.fullName || "Not recorded"}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Student ID</dt>
				<dd class="mt-0.5 font-mono text-sm font-medium text-foreground">
					{applicant.studentId ?? "Not recorded"}
				</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Program and year</dt>
				<dd class="mt-0.5 font-medium text-foreground">
					{applicant.programAbbreviation} · Year {applicant.yearLevel}
				</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Section</dt>
				<dd class="mt-0.5 font-medium text-foreground">{applicant.sectionName ?? "Not stated"}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Authorized email</dt>
				<dd class="mt-0.5 font-medium break-all text-foreground">{applicant.email}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Authorized phone</dt>
				<dd class="mt-0.5 font-medium text-foreground">{applicant.phone ?? "Not provided"}</dd>
			</div>
		</dl>
		{#if applicant.relevantSkills.length > 0}
			<div class="mt-4">
				<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={UserGroupIcon} class="size-3.5" aria-hidden="true" />
					Relevant skills
				</p>
				<p class="mt-1 text-sm text-foreground">{applicant.relevantSkills.join(", ")}</p>
			</div>
		{/if}
		<p class="mt-3 text-xs text-muted-foreground">
			Residential address, private journal entries and unrelated files are never shared.
		</p>
	</section>

	<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="review-documents-heading">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 id="review-documents-heading" class="text-base font-semibold text-foreground">
					Required checklist and exact document versions
				</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					The employer reads the file versions shown here. Later library changes do not alter this submitted copy.
				</p>
			</div>
			<Button type="button" variant="outline" size="sm" onclick={() => onEdit(2)}>Change documents</Button>
		</div>

		<ul class="mt-4 flex flex-col gap-3">
			{#each documents as item (item.requirement.key)}
				<li class="rounded-lg border border-border bg-background p-3">
					<p class="flex items-center gap-2 text-sm font-medium text-foreground">
						<HugeiconsIcon icon={File02Icon} class="size-4" aria-hidden="true" />
						{item.requirement.label}
					</p>
					{#if item.requirement.instructions}
						<p class="mt-1 text-xs text-muted-foreground">{item.requirement.instructions}</p>
					{/if}
					{#if item.document}
						<p class="mt-1 break-all text-sm text-foreground">{item.document.fileName}</p>
						<p class="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
							<HugeiconsIcon icon={Clock01Icon} class="size-3.5" aria-hidden="true" />
							Uploaded {formatStudentDateTime(item.document.uploadedAt)}
						</p>
					{:else}
						<p class="mt-1 text-sm text-destructive">Choose this document in step 2.</p>
					{/if}
				</li>
			{/each}
		</ul>
		{#if fieldErrors["requirementFiles"]}
			<p class="mt-2 flex items-start gap-1.5 text-sm text-destructive">
				<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				{fieldErrors["requirementFiles"]}
			</p>
		{/if}
	</section>

	<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="review-message-heading">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<h2 id="review-message-heading" class="text-base font-semibold text-foreground">
				Optional message
			</h2>
			<Button type="button" variant="outline" size="sm" onclick={() => onEdit(1)}>Edit message</Button>
		</div>
		{#if coverNote.trim().length > 0}
			<p class="mt-3 text-sm leading-6 whitespace-pre-line text-foreground">{coverNote.trim()}</p>
		{:else}
			<p class="mt-2 text-sm text-muted-foreground">No message added.</p>
		{/if}
		{#if fieldErrors["coverNote"]}
			<p class="mt-2 flex items-start gap-1.5 text-sm text-destructive">
				<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				{fieldErrors["coverNote"]}
			</p>
		{/if}
	</section>

	<Separator />

	<Field.FieldSet>
		<Field.FieldLegend variant="legend">Consent and sharing</Field.FieldLegend>
		<Field.FieldDescription>
			Both confirmations are required. The school records the text and time in the application audit trail.
		</Field.FieldDescription>
		<Field.FieldGroup class="mt-2 gap-3">
			<Field.Field orientation="horizontal" class="items-start" data-invalid={Boolean(fieldErrors["consent"])}>
				<Checkbox
					id="apply-consent"
					bind:checked={consentChecked}
					aria-invalid={Boolean(fieldErrors["consent"])}
					aria-describedby="apply-consent-error"
				/>
				<Field.FieldLabel for="apply-consent" class="font-normal">
					{consentText}
				</Field.FieldLabel>
			</Field.Field>
			{#if fieldErrors["consent"]}
				<p id="apply-consent-error" class="flex items-start gap-1.5 text-sm text-destructive">
					<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{fieldErrors["consent"]}
				</p>
			{/if}
			<Field.Field orientation="horizontal" class="items-start" data-invalid={Boolean(fieldErrors["sharingAcknowledged"])}>
				<Checkbox
					id="apply-sharing"
					bind:checked={sharingChecked}
					aria-invalid={Boolean(fieldErrors["sharingAcknowledged"])}
					aria-describedby="apply-sharing-error"
				/>
				<Field.FieldLabel for="apply-sharing" class="font-normal">
					{sharingText}
				</Field.FieldLabel>
			</Field.Field>
			{#if fieldErrors["sharingAcknowledged"]}
				<p id="apply-sharing-error" class="flex items-start gap-1.5 text-sm text-destructive">
					<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
					{fieldErrors["sharingAcknowledged"]}
				</p>
			{/if}
		</Field.FieldGroup>
	</Field.FieldSet>

	<Alert.Root>
		<Alert.Title>What happens when you submit</Alert.Title>
		<Alert.Description>
			The school rechecks your enrollment, eligibility, selected branch, posting status and duplicate applications. The checklist must be complete. If any check fails, the submission is rejected with a reason and nothing is sent.
		</Alert.Description>
	</Alert.Root>
</div>
