<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import Money01Icon from "@hugeicons/core-free-icons/Money01Icon";
	import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import * as RadioGroup from "#lib/components/ui/radio-group/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import type {
		StudentApplyApplicant,
		StudentApplyBranch,
		StudentApplyPosting
	} from "@catalyst-v2/core/applications";

	import { allowanceSummary } from "#lib/features/student/recruitment/shared/format.ts";

	interface Props {
		applicant: StudentApplyApplicant;
		branchId?: string;
		branches?: readonly StudentApplyBranch[];
		coverNote?: string;
		error?: string | null;
		onChange?: () => void;
		posting: StudentApplyPosting;
	}

	let {
		applicant,
		branchId = $bindable(""),
		branches = [],
		coverNote = $bindable(""),
		error = null,
		onChange,
		posting
	}: Props = $props();

	const allowance = $derived(
		allowanceSummary(posting.allowanceCentavos, posting.allowanceContext)
	);

	const payLabel = $derived.by(() => {
		if (posting.allowanceCentavos === null) {
			return "Not stated";
		}

		if (posting.allowanceCentavos === 0) {
			return "Unpaid";
		}

		return `${allowance.label} · ${allowance.period}`;
	});
</script>

<div class="flex flex-col gap-6">
	<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="apply-role-summary-heading">
		<h2 id="apply-role-summary-heading" class="text-base font-semibold text-foreground">
			Role you are applying for
		</h2>
		<dl class="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
			<div>
				<dt class="text-xs text-muted-foreground">Employer</dt>
				<dd class="mt-0.5 font-medium text-foreground">{posting.companyName}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Position</dt>
				<dd class="mt-0.5 font-medium text-foreground">{posting.title}</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={MapPinIcon} class="size-3.5" aria-hidden="true" />
					Location
				</dt>
				<dd class="mt-0.5 font-medium text-foreground">{posting.location}</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={Money01Icon} class="size-3.5" aria-hidden="true" />
					Allowance
				</dt>
				<dd class="mt-0.5 font-medium text-foreground">{payLabel}</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={Clock01Icon} class="size-3.5" aria-hidden="true" />
					Schedule
				</dt>
				<dd class="mt-0.5 font-medium text-foreground">{posting.schedule ?? "Not stated"}</dd>
			</div>
			<div>
				<dt class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={Calendar03Icon} class="size-3.5" aria-hidden="true" />
					Apply by
				</dt>
				<dd class="mt-0.5 font-medium text-foreground">{formatStudentDate(branches.find((branch) => branch.id === branchId)?.cutoff?.slice(0, 10) ?? posting.deadline)}</dd>
			</div>
		</dl>
		<p class="mt-3 text-sm leading-5 text-muted-foreground">
			{posting.description}
		</p>
	</section>

	{#if posting.branchBased && branches.length > 0}
		<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="apply-branch-heading">
			<h2 id="apply-branch-heading" class="text-base font-semibold text-foreground">
				Selected workplace
			</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Choose one accepting workplace for this application. The school rechecks the branch intake at submission.
			</p>
			<RadioGroup.Root
				class="mt-4 gap-2"
				bind:value={branchId}
				onValueChange={() => onChange?.()}
			>
				{#each branches as branch (branch.id)}
					<Field.Field
						orientation="horizontal"
						class="items-start rounded-lg border border-border bg-background p-3"
					>
						<RadioGroup.Item
							id={`apply-branch-${branch.id}`}
							value={branch.id}
							disabled={!branch.accepting}
							class="mt-0.5"
						/>
						<Field.FieldLabel
							for={`apply-branch-${branch.id}`}
							class="min-w-0 flex-1 flex-col items-start gap-0.5 font-normal"
						>
							<span class="text-sm font-medium text-foreground">{branch.address}</span>
							<span class="text-xs text-muted-foreground">
								Target {branch.target} · {branch.accepting ? "Accepting applications" : "Closed"}
                {#if branch.accepting && branch.cutoff} through {formatStudentDate(branch.cutoff.slice(0, 10))} Philippine time{/if}
							</span>
						</Field.FieldLabel>
					</Field.Field>
				{/each}
			</RadioGroup.Root>
		</section>
	{/if}

	<section class="rounded-xl border border-border bg-card p-4" aria-labelledby="apply-applicant-heading">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 id="apply-applicant-heading" class="text-base font-semibold text-foreground">
				Your details
			</h2>
			<Badge variant="outline">Shared with this employer only</Badge>
		</div>
		<p class="mt-1 text-sm text-muted-foreground">
			These facts come from your student record. Ask the school to correct any protected detail before you apply.
		</p>
		<dl class="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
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
				<dt class="text-xs text-muted-foreground">Program</dt>
				<dd class="mt-0.5 font-medium text-foreground">
					{applicant.programAbbreviation} · {applicant.programName}
				</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Year level and section</dt>
				<dd class="mt-0.5 font-medium text-foreground">
					Year {applicant.yearLevel} · {applicant.sectionName ?? "Section not set"}
				</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Email</dt>
				<dd class="mt-0.5 font-medium break-all text-foreground">{applicant.email}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted-foreground">Phone</dt>
				<dd class="mt-0.5 font-medium text-foreground">{applicant.phone ?? "Not provided"}</dd>
			</div>
		</dl>
		{#if applicant.relevantSkills.length > 0}
			<div class="mt-4">
				<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<HugeiconsIcon icon={UserGroupIcon} class="size-3.5" aria-hidden="true" />
					Relevant skills
				</p>
				<div class="mt-2 flex flex-wrap gap-1.5">
					{#each applicant.relevantSkills as skill (skill)}
						<Badge variant="secondary">{skill}</Badge>
					{/each}
				</div>
			</div>
		{/if}
	</section>

	<section aria-labelledby="apply-message-heading">
		<h2 id="apply-message-heading" class="text-base font-semibold text-foreground">
			Message to the employer
		</h2>
		<p class="mt-1 text-sm text-muted-foreground">
			Optional. Explain why this role fits you. Your message is saved privately to your application draft.
		</p>
		<Field.FieldGroup class="mt-4">
			<Field.Field data-invalid={error !== null && error !== undefined}>
				<Field.FieldLabel for="apply-cover-note">Message to the employer (optional)</Field.FieldLabel>
				<Textarea
					id="apply-cover-note"
					name="coverNote"
					rows={5}
					maxlength={1000}
					placeholder="Share relevant experience, availability or motivation."
					bind:value={coverNote}
					aria-invalid={error !== null && error !== undefined}
					aria-describedby="apply-cover-note-help"
					oninput={() => onChange?.()}
				/>
				<Field.FieldDescription id="apply-cover-note-help">
					{coverNote.trim().length} of 1,000 characters. Included in the review before you submit.
				</Field.FieldDescription>
				{#if error}
					<Field.FieldError>
						<HugeiconsIcon icon={AlertCircleIcon} class="size-3.5" aria-hidden="true" />
						{error}
					</Field.FieldError>
				{/if}
			</Field.Field>
		</Field.FieldGroup>
		{#if posting.responsibilities || posting.qualifications}
			<Alert.Root class="mt-4">
				<Alert.Title>Role notes from the employer</Alert.Title>
				{#if posting.responsibilities}
					<Alert.Description>{posting.responsibilities}</Alert.Description>
				{/if}
				{#if posting.qualifications}
					<Alert.Description>{posting.qualifications}</Alert.Description>
				{/if}
			</Alert.Root>
		{/if}
	</section>
</div>
