<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import type { MoaActionData, MoaPageView } from "./types.ts";

	interface Props {
		form: MoaActionData | undefined;
		placementSlug: string;
		view: MoaPageView;
	}

	let { form, placementSlug, view }: Props = $props();

	const kindOptions = [
		{ value: "revision", label: "Revision to school MOA terms" },
		{ value: "company_terms", label: "Company-authored MOA terms" },
	];

	let busy = $state(false);
	let kind = $state("revision");
	let agreementReference = $state("");
	let terms = $state("");
	let fileInput = $state<HTMLInputElement | null>(null);

	const submitted = $derived(form?.submitted);

	const submitError = $derived(
		form?.intent === "submit" ? form.error : undefined
	);

	const fieldErrors = $derived(
		form?.intent === "submit" ? (form.fieldErrors ?? {}) : {}
	);

	const kindError = $derived(fieldErrors["kind"]);
	const agreementReferenceError = $derived(fieldErrors["agreementReference"]);
	const termsError = $derived(fieldErrors["terms"]);
	const agreementFileError = $derived(fieldErrors["agreementFile"]);

	const statusToneOf = (statusKey: string) => {
		if (statusKey === "approved") {
			return "success" as const;
		}

		if (statusKey === "rejected") {
			return "danger" as const;
		}

		return "attention" as const;
	};
</script>

<div class="flex flex-col gap-6" data-placement-slug={placementSlug}>
	<section
		class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
		aria-labelledby="moa-placement-heading"
	>
		<div class="min-w-0">
			<h2 id="moa-placement-heading" class="text-lg font-semibold break-words">
				{view.companyName}
			</h2>
			<p class="mt-0.5 text-sm break-words text-foreground">
				{view.positionTitle}
			</p>
		</div>

		<Alert.Root
			class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink"
		>
			<HugeiconsIcon icon={TriangleAlertIcon} aria-hidden="true" />
			<Alert.Title>A proposal is a non-covering draft</Alert.Title>
			<Alert.Description class="break-words text-foreground/80">
				A proposed revision or company-authored terms stays non-covering until your
				adviser reviews it. Submitting a proposal does not grant attendance, recording
				access or official credit, and it does not cancel your placement.
			</Alert.Description>
		</Alert.Root>
	</section>

	<Card.Root>
		<Card.Header>
			<div class="min-w-0">
				<Card.Title class="text-lg">School MOA template first</Card.Title>
				<Card.Description>
					Start with the blank school MOA template. Use it as the default unless your
					company needs different terms. A signed and notarized agreement still needs
					adviser-confirmed MOA coverage.
				</Card.Description>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-3">
			{#if view.template !== null}
				<div
					class="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between"
				>
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-2">
							<p class="text-sm font-semibold text-foreground">
								Blank school MOA template
							</p>
							<StatusBadge label={`Version ${view.template.version}`} tone="neutral" />
						</div>
						<p class="mt-1 text-sm font-medium break-words text-foreground">
							{view.template.label}
						</p>
						<p class="mt-0.5 text-xs break-all text-muted-foreground">
							{view.template.fileName} · Version {view.template.version}
						</p>
					</div>
					<Button
						href={view.template.href}
						variant="outline"
						class="min-h-11 shrink-0"
						aria-label={`Open blank MOA template ${view.template.label}`}
					>
						<HugeiconsIcon icon={Download01Icon} class="size-4" aria-hidden="true" />
						Open blank MOA template
					</Button>
				</div>
				<p class="text-sm text-muted-foreground">
					The blank template stays available even after you propose changes.
				</p>
			{:else}
				<div
					role="status"
					class="flex items-start gap-3 rounded-lg border border-border bg-muted/30 px-4 py-4"
				>
					<HugeiconsIcon
						icon={InformationCircleIcon}
						class="mt-0.5 size-4 shrink-0 text-muted-foreground"
						aria-hidden="true"
					/>
					<div class="min-w-0">
						<p class="text-sm break-words text-muted-foreground">
							No blank school MOA template is published for your section yet. Check
							Forms and templates or ask your adviser.
						</p>
						<Button href="/student/templates" variant="outline" class="mt-3 min-h-11">
							Open forms and templates
						</Button>
					</div>
				</div>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<div class="min-w-0">
				<Card.Title class="text-lg">Propose a revision or company terms</Card.Title>
				<Card.Description>
					Propose edits to the school MOA or company-authored terms. Your adviser
					reviews every proposal before it can count as coverage.
				</Card.Description>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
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
					<Alert.Title>MOA proposal not submitted</Alert.Title>
					<Alert.Description>{submitError}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if !view.canSubmit}
				<Alert.Root
					class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink"
				>
					<HugeiconsIcon icon={LockIcon} aria-hidden="true" />
					<Alert.Title>Proposals are read-only</Alert.Title>
					<Alert.Description class="text-foreground/80">
						This placement is closed. You can still read past proposals and the blank
						template.
					</Alert.Description>
				</Alert.Root>
			{:else}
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
									kind = "revision";
									agreementReference = "";
									terms = "";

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
					<Field.FieldGroup class="gap-4">
						<Field.Field data-invalid={Boolean(kindError)}>
							<Field.FieldLabel for="moa-kind">Proposal type</Field.FieldLabel>
							<Select.Root
								type="single"
								name="kind"
								required
								items={[...kindOptions]}
								bind:value={kind}
							>
								<Select.Trigger
									id="moa-kind"
									class="min-h-11 w-full"
									aria-invalid={Boolean(kindError)}
								>
									<Select.Value placeholder="Choose a proposal type" />
								</Select.Trigger>
								<Select.Content>
									<Select.Group>
										{#each kindOptions as option (option.value)}
											<Select.Item value={option.value} label={option.label}>
												{option.label}
											</Select.Item>
										{/each}
									</Select.Group>
								</Select.Content>
							</Select.Root>
							{#if kindError}
								<Field.FieldError>{kindError}</Field.FieldError>
							{/if}
						</Field.Field>

						<Field.Field data-invalid={Boolean(agreementReferenceError)}>
							<Field.FieldLabel for="moa-agreement-reference">
								Agreement reference (optional)
							</Field.FieldLabel>
							<Input
								id="moa-agreement-reference"
								name="agreementReference"
								type="text"
								maxlength={160}
								bind:value={agreementReference}
								class="min-h-11"
								aria-invalid={Boolean(agreementReferenceError)}
								aria-describedby="moa-agreement-reference-help"
							/>
							<Field.FieldDescription id="moa-agreement-reference-help">
								Optional reference from your chosen MOA or company agreement.
							</Field.FieldDescription>
							{#if agreementReferenceError}
								<Field.FieldError>{agreementReferenceError}</Field.FieldError>
							{/if}
						</Field.Field>

						<Field.Field data-invalid={Boolean(termsError)}>
							<Field.FieldLabel for="moa-terms">
								Proposed terms or changes
							</Field.FieldLabel>
							<Textarea
								id="moa-terms"
								name="terms"
								rows={6}
								maxlength={4000}
								required
								bind:value={terms}
								class="min-h-11"
								aria-invalid={Boolean(termsError)}
								aria-describedby="moa-terms-help"
							/>
							<Field.FieldDescription id="moa-terms-help">
								Describe the edits to the school MOA or the company-authored terms. Your
								adviser reviews this text with any attached file.
							</Field.FieldDescription>
							{#if termsError}
								<Field.FieldError>{termsError}</Field.FieldError>
							{/if}
						</Field.Field>

						<Field.Field data-invalid={Boolean(agreementFileError)}>
							<Field.FieldLabel for="moa-agreement-file">
								Supporting agreement file (optional)
							</Field.FieldLabel>
							<Input
								id="moa-agreement-file"
								name="agreementFile"
								type="file"
								accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
								class="min-h-11"
								bind:ref={fileInput}
								aria-invalid={Boolean(agreementFileError)}
								aria-describedby="moa-agreement-file-help"
							/>
							<Field.FieldDescription id="moa-agreement-file-help">
								Optional PDF, JPG, or PNG up to 10 MB.
							</Field.FieldDescription>
							{#if agreementFileError}
								<Field.FieldError>{agreementFileError}</Field.FieldError>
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
								Submitting MOA proposal…
							{:else}
								<HugeiconsIcon
									icon={Upload01Icon}
									data-icon="inline-start"
									aria-hidden="true"
								/>
								Submit MOA proposal
							{/if}
						</Button>
					</div>
				</form>
			{/if}
		</Card.Content>
	</Card.Root>

	<section class="flex flex-col gap-4" aria-labelledby="moa-proposals-heading">
		<div class="flex flex-wrap items-start justify-between gap-2">
			<div class="min-w-0">
				<h2 id="moa-proposals-heading" class="text-lg font-semibold text-foreground">
					Submitted proposals
				</h2>
				<p class="mt-0.5 text-sm text-muted-foreground">
					Every proposal stays a non-covering draft until your adviser confirms coverage.
				</p>
			</div>
			<StatusBadge
				label={`${view.proposals.length} ${view.proposals.length === 1 ? "proposal" : "proposals"}`}
				tone="neutral"
			/>
		</div>

		{#if view.proposals.length === 0}
			<p
				class="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground"
			>
				No MOA proposals submitted yet. The blank school MOA template is the default.
			</p>
		{:else}
			<div class="flex flex-col gap-4">
				{#each view.proposals as proposal (proposal.key)}
					{@const hasDecision =
						proposal.statusKey !== "submitted" ||
						proposal.reviewedAt !== null ||
						proposal.reviewedByName !== null ||
						proposal.reviewReason !== null}
					<article
						class="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
					>
						<div class="min-w-0">
							<div class="flex flex-wrap items-center gap-2">
								<h3 class="text-base font-semibold break-words text-foreground">
									{proposal.kindLabel}
								</h3>
								<StatusBadge
									label={proposal.statusLabel}
									tone={statusToneOf(proposal.statusKey)}
								/>
								<StatusBadge label="Non-covering document" tone="neutral" />
							</div>
							<p class="mt-1 text-xs text-muted-foreground">
								Submitted {formatStudentDateTime(proposal.createdAt)}
							</p>
						</div>

						{#if proposal.agreementReference !== null}
							<p class="text-sm break-words text-foreground">
								<span class="text-muted-foreground">Agreement reference:</span>
								{proposal.agreementReference}
							</p>
						{/if}

						<div class="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
							<p
								class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
							>
								Proposed terms or changes
							</p>
							<p
								class="mt-1 text-sm break-words whitespace-pre-wrap text-foreground"
							>
								{proposal.terms}
							</p>
						</div>

						{#if proposal.documentFileName !== null}
							<p class="text-sm break-all text-foreground">
								<span class="text-muted-foreground">Supporting file:</span>
								{proposal.documentFileName}
							</p>
						{/if}

						{#if hasDecision}
							<div class="rounded-lg border border-border bg-muted/40 p-3">
								<p
									class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
								>
									Adviser decision
								</p>
								<dl class="mt-2 grid gap-3 sm:grid-cols-2">
									<div class="min-w-0">
										<dt class="text-xs text-muted-foreground">Reviewed by</dt>
										<dd class="mt-0.5 text-sm break-words text-foreground">
											{proposal.reviewedByName ?? "Your adviser"}
										</dd>
									</div>
									<div class="min-w-0">
										<dt class="text-xs text-muted-foreground">Reviewed at</dt>
										<dd class="mt-0.5 text-sm text-foreground">
											{formatStudentDateTime(proposal.reviewedAt)}
										</dd>
									</div>
								</dl>
								{#if proposal.reviewReason !== null}
									<div class="mt-3 rounded-lg border border-border bg-card px-3 py-2.5">
										<p class="text-xs font-medium text-muted-foreground">
											Review reason
										</p>
										<p
											class="mt-1 text-sm break-words whitespace-pre-wrap text-foreground"
										>
											{proposal.reviewReason}
										</p>
									</div>
								{/if}
							</div>
						{:else}
							<p class="text-sm text-muted-foreground">
								Awaiting adviser review. This draft does not grant coverage.
							</p>
						{/if}

						<p class="border-t border-border pt-3 text-xs break-words text-muted-foreground">
							This proposal is not MOA coverage. Coverage requires adviser confirmation of
							a signed, notarized agreement.
						</p>
					</article>
				{/each}
			</div>
		{/if}
	</section>
</div>
