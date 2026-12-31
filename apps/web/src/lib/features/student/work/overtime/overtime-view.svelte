<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import {
		formatStudentDate,
		formatStudentDateTime,
		formatStudentMinutes,
	} from "#lib/features/student/format.ts";

	import type {
		OvertimeActionData,
		OvertimePageView,
	} from "./types.ts";

	interface Props {
		form: OvertimeActionData | undefined;
		placementSlug: string;
		view: OvertimePageView;
	}

	let { form, placementSlug, view }: Props = $props();

	let busy = $state(false);
	let coveredFrom = $state("");
	let coveredUntil = $state("");
	let maxMinutes = $state("");
	let conditions = $state("");
	let fileInput = $state<HTMLInputElement | null>(null);

	const submitted = $derived(form?.submitted);

	const submitError = $derived(
		form?.intent === "submit" ? form.error : undefined
	);

	const fieldErrors = $derived(
		form?.intent === "submit" ? (form.fieldErrors ?? {}) : {}
	);

	const coveredFromError = $derived(fieldErrors["coveredFrom"]);
	const coveredUntilError = $derived(fieldErrors["coveredUntil"]);
	const maxMinutesError = $derived(fieldErrors["maxMinutes"]);
	const conditionsError = $derived(fieldErrors["conditions"]);
	const signedFileError = $derived(fieldErrors["signedFile"]);

	const statusLabelOf = (statusKey: string, label: string) =>
		statusKey === "pending" ? "Pending adviser review" : label;

	const statusToneOf = (statusKey: string) => {
		if (statusKey === "approved") {
			return "success" as const;
		}

		if (statusKey === "denied") {
			return "danger" as const;
		}

		return "attention" as const;
	};

	const coverageLabel = (coveredFromValue: string, coveredUntilValue: string | null) =>
		coveredUntilValue === null || coveredUntilValue.length === 0
			? `${formatStudentDate(coveredFromValue)} · Until further notice · Placement-wide coverage`
			: `${formatStudentDate(coveredFromValue)} to ${formatStudentDate(coveredUntilValue)}`;

	const limitLabel = (maxMinutesValue: number | null) =>
		maxMinutesValue === null
			? "No stated minute limit"
			: `${formatStudentMinutes(maxMinutesValue)} (${maxMinutesValue} minutes)`;
</script>

<div class="flex flex-col gap-6" data-placement-slug={placementSlug}>
	{#if submitted}
		<Alert.Root
			role="status"
			class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
		>
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{submitted.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">
				{submitted.text}
			</Alert.Description>
		</Alert.Root>
	{/if}

	{#if submitError}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Overtime letter not submitted</Alert.Title>
			<Alert.Description>{submitError}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if !view.canSubmit}
		<Alert.Root class="border-state-warning-ink/40 bg-state-warning-soft text-state-warning-ink">
			<HugeiconsIcon icon={LockIcon} aria-hidden="true" />
			<Alert.Title>Overtime letters are read-only</Alert.Title>
			<Alert.Description class="text-foreground/80">
				{view.blockedReason ?? "This placement is closed. Overtime letters are read-only."}
			</Alert.Description>
		</Alert.Root>
	{/if}

	<section class="flex flex-col gap-4" aria-labelledby="overtime-letters-heading">
		<div class="min-w-0">
			<h2 id="overtime-letters-heading" class="text-lg font-semibold text-foreground">
				Submitted letters
			</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">
				{view.companyName} · {view.positionTitle}
			</p>
		</div>

		{#if view.authorizations.length === 0}
			<p
				class="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground"
			>
				No overtime letters submitted yet. Submit a signed letter if your company approves
				work beyond the regular daily hours.
			</p>
		{:else}
			<div class="flex flex-col gap-4">
				{#each view.authorizations as authorization (authorization.key)}
					<article
						class="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
					>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="min-w-0">
								<p class="text-sm font-semibold text-foreground">Overtime letter</p>
								<p class="mt-0.5 text-sm break-words text-muted-foreground">
									{coverageLabel(authorization.coveredFrom, authorization.coveredUntil)}
								</p>
							</div>
							<StatusBadge
								label={statusLabelOf(
									authorization.statusKey,
									authorization.statusLabel
								)}
								tone={statusToneOf(authorization.statusKey)}
							/>
						</div>

						<dl class="grid gap-3 sm:grid-cols-2">
							<div class="min-w-0">
								<dt
									class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
								>
									Coverage
								</dt>
								<dd class="mt-1 text-sm break-words text-foreground">
									{coverageLabel(
										authorization.coveredFrom,
										authorization.coveredUntil
									)}
								</dd>
							</div>
							<div class="min-w-0">
								<dt
									class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
								>
									Maximum overtime
								</dt>
								<dd class="mt-1 text-sm break-words text-foreground">
									{limitLabel(authorization.maxMinutes)}
								</dd>
							</div>
							<div class="min-w-0">
								<dt
									class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
								>
									Submitted
								</dt>
								<dd class="mt-1 text-sm text-foreground">
									{formatStudentDateTime(authorization.submittedAt)}
								</dd>
							</div>
							{#if authorization.conditions !== null && authorization.conditions.trim().length > 0}
								<div class="min-w-0 sm:col-span-2">
									<dt
										class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
									>
										Conditions
									</dt>
									<dd class="mt-1 text-sm break-words whitespace-pre-wrap text-foreground">
										{authorization.conditions}
									</dd>
								</div>
							{/if}
						</dl>

						{#if authorization.decidedAt !== null || authorization.decidedByName !== null || authorization.decisionReason !== null}
							<div class="rounded-lg border border-border bg-muted/40 p-3">
								<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
									Adviser decision
								</p>
								<dl class="mt-2 grid gap-3 sm:grid-cols-2">
									<div class="min-w-0">
										<dt class="text-xs text-muted-foreground">Decided at</dt>
										<dd class="mt-0.5 text-sm text-foreground">
											{formatStudentDateTime(authorization.decidedAt)}
										</dd>
									</div>
									<div class="min-w-0">
										<dt class="text-xs text-muted-foreground">Decided by</dt>
										<dd class="mt-0.5 text-sm break-words text-foreground">
											{authorization.decidedByName ?? "Your adviser"}
										</dd>
									</div>
									<div class="min-w-0 sm:col-span-2">
										<dt class="text-xs text-muted-foreground">Reason</dt>
										<dd class="mt-0.5 text-sm break-words whitespace-pre-wrap text-foreground">
											{authorization.decisionReason ?? "No reason recorded."}
										</dd>
									</div>
								</dl>
							</div>
						{/if}

						{#if authorization.documentFileName !== null}
							<p class="text-sm break-all text-foreground">
								<span class="text-muted-foreground">Signed letter:</span>
								{authorization.documentFileName}
							</p>
						{/if}
					</article>
				{/each}
			</div>
		{/if}
	</section>

	{#if view.canSubmit}
		<Card.Root>
			<Card.Header>
				<div class="min-w-0">
					<Card.Title class="text-lg">Submit a signed overtime letter</Card.Title>
					<Card.Description>
						Upload a letter signed by your company or supervisor. It must state the covered
						dates or placement-wide coverage, and any minute limit or conditions. Pending
						excess stays uncredited until your adviser decides.
					</Card.Description>
				</div>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
					<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					<Alert.Title>How overtime credit works</Alert.Title>
					<Alert.Description class="text-foreground/80">
						Regular daily hours are verified first. Only approved overtime inside the letter's
						dates and limit can count as official credit. No official credit is added until
						your time records are approved.
					</Alert.Description>
				</Alert.Root>

				<form
					method="POST"
					action="?/submit"
					enctype="multipart/form-data"
					novalidate
					class="flex flex-col gap-4"
					use:enhance={() => {
						busy = true;

						return async ({ result, update }) => {
							try {
								await update({ reset: false });

								if (result.type === "success") {
									coveredFrom = "";
									coveredUntil = "";
									maxMinutes = "";
									conditions = "";

									if (fileInput) {
										fileInput.value = "";
									}
								}
							} finally {
								busy = false;
							}
						};
					}}
				>
					<input type="hidden" name="idempotencyKey" value={view.submissionKey} />

					<Field.FieldGroup>
						<div class="grid gap-4 sm:grid-cols-2">
							<Field.Field data-invalid={Boolean(coveredFromError)}>
								<Field.FieldLabel for="overtime-covered-from">
									Coverage start date
								</Field.FieldLabel>
								<Input
									id="overtime-covered-from"
									name="coveredFrom"
									type="date"
									required
									bind:value={coveredFrom}
									class="min-h-11"
									aria-invalid={Boolean(coveredFromError)}
									aria-describedby="overtime-covered-from-help"
								/>
								<Field.FieldDescription id="overtime-covered-from-help">
									The letter covers overtime from this date.
								</Field.FieldDescription>
								{#if coveredFromError}
									<Field.FieldError>{coveredFromError}</Field.FieldError>
								{/if}
							</Field.Field>

							<Field.Field data-invalid={Boolean(coveredUntilError)}>
								<Field.FieldLabel for="overtime-covered-until">
									Coverage end date (optional)
								</Field.FieldLabel>
								<Input
									id="overtime-covered-until"
									name="coveredUntil"
									type="date"
									bind:value={coveredUntil}
									class="min-h-11"
									aria-invalid={Boolean(coveredUntilError)}
									aria-describedby="overtime-covered-until-help"
								/>
								<Field.FieldDescription id="overtime-covered-until-help">
									Leave blank for placement-wide coverage.
								</Field.FieldDescription>
								{#if coveredUntilError}
									<Field.FieldError>{coveredUntilError}</Field.FieldError>
								{/if}
							</Field.Field>
						</div>

						<Field.Field data-invalid={Boolean(maxMinutesError)}>
							<Field.FieldLabel for="overtime-max-minutes">
								Maximum overtime minutes (optional)
							</Field.FieldLabel>
							<Input
								id="overtime-max-minutes"
								name="maxMinutes"
								type="number"
								min="1"
								step="1"
								inputmode="numeric"
								bind:value={maxMinutes}
								class="min-h-11 tabular-nums"
								aria-invalid={Boolean(maxMinutesError)}
								aria-describedby="overtime-max-minutes-help"
							/>
							<Field.FieldDescription id="overtime-max-minutes-help">
								Whole minutes. Leave blank if the letter states no limit.
							</Field.FieldDescription>
							{#if maxMinutesError}
								<Field.FieldError>{maxMinutesError}</Field.FieldError>
							{/if}
						</Field.Field>

						<Field.Field data-invalid={Boolean(conditionsError)}>
							<Field.FieldLabel for="overtime-conditions">
								Conditions or limits (optional)
							</Field.FieldLabel>
							<Textarea
								id="overtime-conditions"
								name="conditions"
								rows={3}
								maxlength={1000}
								bind:value={conditions}
								class="min-h-11"
								aria-invalid={Boolean(conditionsError)}
								aria-describedby="overtime-conditions-help"
							/>
							<Field.FieldDescription id="overtime-conditions-help">
								Include any conditions stated in the signed letter. Up to 1000 characters.
							</Field.FieldDescription>
							{#if conditionsError}
								<Field.FieldError>{conditionsError}</Field.FieldError>
							{/if}
						</Field.Field>

						<Field.Field data-invalid={Boolean(signedFileError)}>
							<Field.FieldLabel for="overtime-signed-file">
								Signed overtime letter PDF
							</Field.FieldLabel>
							<Input
								id="overtime-signed-file"
								name="signedFile"
								type="file"
								accept=".pdf,application/pdf"
								required
								class="min-h-11"
								bind:ref={fileInput}
								aria-invalid={Boolean(signedFileError)}
								aria-describedby="overtime-signed-file-help"
							/>
							<Field.FieldDescription id="overtime-signed-file-help">
								PDF only, up to 10 MB. The letter must be signed by your company or
								supervisor.
							</Field.FieldDescription>
							{#if signedFileError}
								<Field.FieldError>{signedFileError}</Field.FieldError>
							{/if}
						</Field.Field>
					</Field.FieldGroup>

					<div>
						<Button
							type="submit"
							class="min-h-11 w-full sm:w-auto"
							disabled={busy}
							aria-busy={busy}
						>
							{#if busy}
								<Spinner data-icon="inline-start" />
								Submitting overtime letter…
							{:else}
								<HugeiconsIcon icon={Upload01Icon} data-icon="inline-start" aria-hidden="true" />
								Submit overtime letter
							{/if}
						</Button>
					</div>
				</form>
			</Card.Content>
		</Card.Root>
	{/if}
</div>
