<script lang="ts">
	import { enhance } from "$app/forms";
	import { toast } from "svelte-sonner";
	import {
		actionFieldErrorsOf,
		actionStringOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import {
		formatAdviserDate,
		formatAdviserDateTime,
		formatAdviserMinutes,
		requirementModes,
	} from "#lib/features/adviser/work-records.ts";

	import type { ActionData, PageData } from "./$types";

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busyKey = $state("");
	let notarizedConfirmed = $state(false);
	let releaseHoldKey = $state<string | null>(null);
	let toasted = { message: "" };

	const credit = $derived(data.summary?.credit ?? null);
	const placement = $derived(data.summary?.placement ?? null);

	const formRecord = $derived(isActionRecord(form) ? form : undefined);
	const formAction = $derived(actionStringOf(formRecord?.["action"]));

	const formError = $derived(
		actionStringOf(formRecord?.["error"]) || undefined
	);

	const formMessage = $derived(
		actionStringOf(formRecord?.["message"]) || undefined
	);

	const formTarget = $derived(actionStringOf(formRecord?.["target"]));
	const fieldErrors = $derived(actionFieldErrorsOf(formRecord));

	const actionMatches = (action: string, target?: string) =>
		formAction === action &&
		(target === undefined || formTarget === target);

	const actionError = (action: string, target?: string) =>
		actionMatches(action, target) ? formError : undefined;

	const actionMessage = (action: string, target?: string) =>
		actionMatches(action, target) ? formMessage : undefined;

	const fieldError = (action: string, target: string | undefined, name: string) =>
		formAction === action &&
		(target === undefined || formTarget === target)
			? fieldErrors[name]
			: undefined;

	const releaseHold = $derived(
		releaseHoldKey === null
			? null
			: (data.holds.find((hold) => hold.key === releaseHoldKey) ?? null)
	);

	const approvedProposals = $derived(
		data.moaProposals.filter((proposal) => proposal.statusKey === "approved")
	);

	const startForm = (key: string) => {
		busyKey = key;
	};

	const stopForm = () => {
		busyKey = "";
	};

	$effect(() => {
		if (
			formAction === "releaseHold" &&
			formMessage !== undefined &&
			formMessage.length > 0 &&
			toasted.message !== formMessage
		) {
			toasted.message = formMessage;
			toast.success(formMessage);
		}
	});
</script>

<svelte:head>
	<title>{placement?.studentName ?? "Placement"} · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold">
				{placement?.studentName ?? "Placement workspace"}
			</h1>
			{#if placement}
				<p class="mt-1 text-sm text-muted-foreground">
					{placement.companyName} · {placement.positionTitle} · {placement.programName}
					{placement.officialStartDate
						? ` · Official start ${formatAdviserDate(placement.officialStartDate)}`
						: ""}
				</p>
				<div class="mt-2">
					<StatusBadge label={placement.statusLabel} />
				</div>
			{/if}
		</div>
		<Button href={`/adviser/placements/${encodeURIComponent(data.placementSlug)}/narrative`} variant="outline">Review Narrative</Button>
<Button href={`/adviser/placements/${encodeURIComponent(data.placementSlug)}/completion`}>Review completion</Button>
		<Button href="/adviser/placements" variant="outline">Back to placements</Button>
	</div>

	{#if data.error}
		<div
			role="alert"
			class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-4 text-sm"
		>
			<p>{data.error}</p>
			<Button
				href={`/adviser/placements/${encodeURIComponent(data.placementSlug)}`}
				variant="outline"
				size="sm"
			>
				Try again
			</Button>
		</div>
	{:else if credit !== null && placement !== null}
        <Button href={`/adviser/placements/${encodeURIComponent(data.placementSlug)}/pef`} variant="outline">Performance evaluation</Button>
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Credit summary</Card.Title>
				<Card.Description>
					{placement.statusLabel} · recording {data.summary?.canRecord
						? "open"
						: "blocked"}
				</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-3 text-sm sm:grid-cols-3">
				<p>Actual: <strong>{formatAdviserMinutes(credit.actualMinutes)}</strong></p>
				<p>Verified: <strong>{formatAdviserMinutes(credit.verifiedMinutes)}</strong></p>
				<p>Official credit: <strong>{formatAdviserMinutes(credit.officialMinutes)}</strong></p>
				<p>
					Pending overtime: <strong>{formatAdviserMinutes(
							credit.pendingOvertimeMinutes
						)}</strong>
				</p>
				<p>
					Authorized overtime: <strong>{formatAdviserMinutes(
							credit.authorizedOvertimeMinutes
						)}</strong>
				</p>
				<p>Remaining: <strong>{formatAdviserMinutes(credit.remainingMinutes)}</strong></p>
				{#if credit.progressPercent !== null}
					<p>Progress: <strong>{credit.progressPercent}%</strong></p>
					<p>Credit above target: <strong>{formatAdviserMinutes(credit.excessMinutes)}</strong></p>
				{/if}
				{#if credit.creditWithheldMinutes > 0}
					<p>
						Credit withheld: <strong>{formatAdviserMinutes(
								credit.creditWithheldMinutes
							)}</strong>
					</p>
				{/if}
				{#if data.summary?.blockedReason}
					<p class="text-muted-foreground sm:col-span-3">
						{data.summary.blockedReason}
					</p>
				{/if}
			</Card.Content>
		</Card.Root>

    {#if data.certificate}
      {@const receipt = data.certificate}
      <Card.Root>
        <Card.Header>
          <Card.Title class="text-lg">Certificate of Completion</Card.Title>
          <Card.Description>Record the company-issued paper certificate delivered by the student. Certified hours do not change official credit.</Card.Description>
        </Card.Header>
        <Card.Content class="grid gap-4 text-sm">
          {#if receipt.certifiedHours !== null}
            <p><strong>{receipt.certifiedHours} certified hours</strong> · {receipt.satisfied ? "Requirement satisfied" : "Below the required hours. Request a corrected certificate."}</p>
          {/if}
          {#if receipt.canReceive}
            <form method="POST" action="?/recordCertificate" novalidate class="grid gap-4" use:enhance={() => {
              startForm("recordCertificate");
              return async ({update}) => {
                try { await update(); } finally { stopForm(); }
              };
            }}>
              <Field.Field class="max-w-xs" data-invalid={Boolean(fieldError("recordCertificate", undefined, "certifiedHours"))}>
                <Field.FieldLabel for="certified-hours">Certified hours</Field.FieldLabel>
                <Input type="number" id="certified-hours" name="certifiedHours" min="1" step="1" required aria-invalid={Boolean(fieldError("recordCertificate", undefined, "certifiedHours"))}/>
                <Field.FieldDescription>At least {receipt.requiredHours} hours are required.</Field.FieldDescription>
                {#if fieldError("recordCertificate", undefined, "certifiedHours")}
                  <Field.FieldError>{fieldError("recordCertificate", undefined, "certifiedHours")}</Field.FieldError>
                {/if}
              </Field.Field>
              <Field.Field data-invalid={Boolean(fieldError("recordCertificate", undefined, "physicalReceipt"))}>
                <div class="flex items-center gap-2">
                  <Checkbox id="physical-receipt" name="physicalReceipt" value="yes" required />
                  <Field.FieldLabel for="physical-receipt">I received the physical certificate from the student</Field.FieldLabel>
                </div>
                {#if fieldError("recordCertificate", undefined, "physicalReceipt")}
                  <Field.FieldError>{fieldError("recordCertificate", undefined, "physicalReceipt")}</Field.FieldError>
                {/if}
              </Field.Field>
              <Button type="submit" class="justify-self-start" disabled={busyKey !== ""} aria-busy={busyKey === "recordCertificate"}>{busyKey === "recordCertificate" ? "Recording receipt…" : "Record receipt"}</Button>
            </form>
          {:else if receipt.certifiedHours === null}
            <p>Receipt requires an open placement with {receipt.requiredHours} official hours.</p>
          {/if}
          {#if actionError("recordCertificate")}<p role="alert" class="text-destructive">{actionError("recordCertificate")}</p>{/if}
          {#if actionMessage("recordCertificate")}<p role="status">{actionMessage("recordCertificate")}</p>{/if}
        </Card.Content>
      </Card.Root>
    {/if}

    <Card.Root>
      <Card.Header>
        <Card.Title class="text-lg">MOA proposals</Card.Title>
				<Card.Description>
					Review proposed revisions or company-authored MOA terms. A proposal stays
					non-covering until you confirm coverage dates.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if data.moaProposals.length === 0}
					<p class="text-sm text-muted-foreground">No MOA proposals submitted.</p>
				{:else}
					<div class="flex flex-col gap-3">
						{#each data.moaProposals as proposal (proposal.key)}
							<article class="rounded-lg border border-border p-3 text-sm">
								<div class="flex flex-wrap items-start justify-between gap-2">
									<div class="min-w-0">
										<p class="font-medium">{proposal.kindLabel}</p>
										<p class="mt-0.5 text-xs text-muted-foreground">
											Submitted {formatAdviserDateTime(proposal.createdAt)}
											{proposal.agreementReference
												? ` · Agreement ${proposal.agreementReference}`
												: ""}
											{proposal.hasDocument ? " · Supporting file attached" : ""}
										</p>
									</div>
									<StatusBadge label={proposal.statusLabel} />
								</div>
								<p class="mt-2 whitespace-pre-wrap break-words text-foreground">
									{proposal.terms}
								</p>
								{#if proposal.reviewReason}
									<p class="mt-2 text-xs text-muted-foreground">
										Review reason: {proposal.reviewReason}
									</p>
								{/if}
								{#if proposal.reviewedAt}
									<p class="mt-1 text-xs text-muted-foreground">
										Reviewed {formatAdviserDateTime(proposal.reviewedAt)}
										{proposal.reviewedByName
											? ` by ${proposal.reviewedByName}`
											: ""}
									</p>
								{/if}

								{#if actionError("reviewMoaProposal", proposal.key)}
									<p
										role="alert"
										class="mt-2 rounded-md border border-destructive/40 p-2 text-sm"
									>
										{actionError("reviewMoaProposal", proposal.key)}
									</p>
								{/if}
								{#if actionMessage("reviewMoaProposal", proposal.key)}
									<p
										role="status"
										class="mt-2 rounded-md border border-success/40 bg-success-surface p-2 text-sm"
									>
										{actionMessage("reviewMoaProposal", proposal.key)}
									</p>
								{/if}

								{#if proposal.statusKey === "submitted"}
									<div class="mt-3 flex flex-col gap-3">
										<form
											method="POST"
											action="?/reviewMoaProposal"
											novalidate
											use:enhance={() => {
												startForm(`proposal-approve-${proposal.key}`);
												return async ({ update }) => {
													try {
														await update({ reset: false });
													} finally {
														stopForm();
													}
												};
											}}
										>
											<input type="hidden" name="proposalSlug" value={proposal.key} />
											<input type="hidden" name="decision" value="approve" />
											<Button
												type="submit"
												size="sm"
												disabled={busyKey !== ""}
												aria-busy={busyKey === `proposal-approve-${proposal.key}`}
											>
												{busyKey === `proposal-approve-${proposal.key}`
													? "Approving proposal…"
													: "Approve proposal"}
											</Button>
										</form>
										<form
											method="POST"
											action="?/reviewMoaProposal"
											novalidate
											class="flex flex-wrap items-end gap-2"
											use:enhance={() => {
												startForm(`proposal-reject-${proposal.key}`);
												return async ({ update }) => {
													try {
														await update({ reset: false });
													} finally {
														stopForm();
													}
												};
											}}
										>
											<input type="hidden" name="proposalSlug" value={proposal.key} />
											<input type="hidden" name="decision" value="reject" />
											<Field.Field
												class="min-w-64 flex-1"
												data-invalid={Boolean(
													fieldError("reviewMoaProposal", proposal.key, "reason")
												)}
											>
												<Field.FieldLabel for={`proposal-reason-${proposal.key}`}>
													Rejection reason
												</Field.FieldLabel>
												<Input
													id={`proposal-reason-${proposal.key}`}
													name="reason"
													placeholder="Explain why the terms were rejected"
													aria-invalid={Boolean(
														fieldError("reviewMoaProposal", proposal.key, "reason")
													)}
												/>
												{#if fieldError("reviewMoaProposal", proposal.key, "reason")}
													<Field.FieldError>
														{fieldError("reviewMoaProposal", proposal.key, "reason")}
													</Field.FieldError>
												{/if}
											</Field.Field>
											<Button
												type="submit"
												size="sm"
												variant="outline"
												disabled={busyKey !== ""}
												aria-busy={busyKey === `proposal-reject-${proposal.key}`}
											>
												{busyKey === `proposal-reject-${proposal.key}`
													? "Rejecting proposal…"
													: "Reject proposal"}
											</Button>
										</form>
									</div>
								{/if}
							</article>
						{/each}
					</div>
				{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">MOA coverage</Card.Title>
				<Card.Description>
					Confirm notarized coverage for a start date. Ordinary expiry does not interrupt
					a placement already covered at its start.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if actionMessage("confirmCoverage")}
					<p
						role="status"
						class="rounded-md border border-success/40 bg-success-surface p-3 text-sm"
					>
						{actionMessage("confirmCoverage")}
					</p>
				{/if}
				<ul class="flex flex-col gap-1 text-sm">
					{#each data.coverages as coverage (coverage.key)}
						<li class="break-words">
							{coverage.agreementReference ?? "Linked document"} ·
							{formatAdviserDate(coverage.coveredFrom)} to
							{coverage.coveredUntil === null
								? "no fixed expiry"
								: formatAdviserDate(coverage.coveredUntil)} ·
							{coverage.notarized ? "notarized" : "not notarized"} ·
							{coverage.statusLabel} · {coverage.coveredWorkplace ?? "All assigned workplaces"}
							{#if coverage.notes}
								· {coverage.notes}
							{/if}
						</li>
					{:else}
						<li class="text-muted-foreground">No coverage recorded.</li>
					{/each}
				</ul>

				{#if actionError("confirmCoverage")}
					<p
						role="alert"
						class="rounded-md border border-destructive/40 p-3 text-sm"
					>
						{actionError("confirmCoverage")}
					</p>
				{/if}

				<form
					method="POST"
					action="?/confirmCoverage"
					novalidate
					class="grid gap-3 sm:grid-cols-2"
					use:enhance={() => {
						startForm("confirmCoverage");
						return async ({ update }) => {
							try {
								await update({ reset: false });
							} finally {
								stopForm();
							}
						};
					}}
				>
					<Field.Field data-invalid={Boolean(fieldError("confirmCoverage", undefined, "agreementReference"))}>
						<Field.FieldLabel for="coverage-reference">
							Agreement reference (optional)
						</Field.FieldLabel>
						<Input id="coverage-reference" name="agreementReference" />
						{#if fieldError("confirmCoverage", undefined, "agreementReference")}
							<Field.FieldError>
								{fieldError("confirmCoverage", undefined, "agreementReference")}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(fieldError("confirmCoverage", undefined, "documentId"))}>
						<Field.FieldLabel for="coverage-document">
							Supporting document reference (optional)
						</Field.FieldLabel>
						<Input id="coverage-document" name="documentId" />
						{#if fieldError("confirmCoverage", undefined, "documentId")}
							<Field.FieldError>
								{fieldError("confirmCoverage", undefined, "documentId")}
							</Field.FieldError>
						{/if}
					</Field.Field>

					{#if approvedProposals.length > 0}
						<Field.Field
							class="sm:col-span-2"
							data-invalid={Boolean(
								fieldError("confirmCoverage", undefined, "proposalId")
							)}
						>
							<Field.FieldLabel for="coverage-proposal">
								Link reviewed MOA proposal (optional)
							</Field.FieldLabel>
							<NativeSelect.Root
								id="coverage-proposal"
								name="proposalId"
								class="w-full"
								value=""
							>
								<NativeSelect.Option value="">No linked proposal</NativeSelect.Option>
								{#each approvedProposals as proposal (proposal.key)}
									<NativeSelect.Option value={proposal.key}>
										{proposal.kindLabel} · submitted
										{formatAdviserDate(proposal.createdAt)}
									</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
							{#if fieldError("confirmCoverage", undefined, "proposalId")}
								<Field.FieldError>
									{fieldError("confirmCoverage", undefined, "proposalId")}
								</Field.FieldError>
							{/if}
						</Field.Field>
					{/if}

					<Field.Field data-invalid={Boolean(fieldError("confirmCoverage", undefined, "coveredFrom"))}>
						<Field.FieldLabel for="coverage-from">Covered from</Field.FieldLabel>
						<Input id="coverage-from" name="coveredFrom" type="date" />
						{#if fieldError("confirmCoverage", undefined, "coveredFrom")}
							<Field.FieldError>
								{fieldError("confirmCoverage", undefined, "coveredFrom")}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(fieldError("confirmCoverage", undefined, "coveredUntil"))}>
						<Field.FieldLabel for="coverage-until">Covered until (optional)</Field.FieldLabel>
						<Input id="coverage-until" name="coveredUntil" type="date" />
						{#if fieldError("confirmCoverage", undefined, "coveredUntil")}
							<Field.FieldError>
								{fieldError("confirmCoverage", undefined, "coveredUntil")}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field class="sm:col-span-2" data-invalid={Boolean(fieldError("confirmCoverage", undefined, "notes"))}>
						<Field.FieldLabel for="coverage-notes">Notes (optional)</Field.FieldLabel>
						<Textarea id="coverage-notes" name="notes" rows={2} />
						{#if fieldError("confirmCoverage", undefined, "notes")}
							<Field.FieldError>
								{fieldError("confirmCoverage", undefined, "notes")}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field
						class="sm:col-span-2"
						data-invalid={Boolean(fieldError("confirmCoverage", undefined, "notarized"))}
					>
						<Field.FieldLabel for="coverage-notarized">Notarized</Field.FieldLabel>
						<Checkbox
							id="coverage-notarized"
							name="notarized"
							value="on"
							bind:checked={notarizedConfirmed}
						/>
						{#if fieldError("confirmCoverage", undefined, "notarized")}
							<Field.FieldError>
								{fieldError("confirmCoverage", undefined, "notarized")}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<div class="sm:col-span-2">
						<Button type="submit" disabled={busyKey !== ""} aria-busy={busyKey === "confirmCoverage"}>
							{busyKey === "confirmCoverage"
								? "Confirming coverage…"
								: "Confirm MOA coverage"}
						</Button>
					</div>
				</form>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Initial requirements</Card.Title>
				<Card.Description>
					Review the five initial items. Configure each item as physical, digital, both
					or either.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				{#each data.requirements as item (item.slug)}
					<div class="rounded-lg border border-border p-3" data-requirement-slug={item.slug}>
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div>
								<p class="text-sm font-medium">{item.name}</p>
								<p class="mt-1 text-xs text-muted-foreground">
									{item.submissionModeLabel} · {item.late ? "Late" : "On time"}
								</p>
							</div>
							<StatusBadge label={item.statusLabel} tone={item.statusTone} />
						</div>

						{#if actionError("configureMode", item.slug) || actionError("reviewRequirement", item.slug) || actionError("recordReceipt", item.slug)}
							<p
								role="alert"
								class="mt-2 rounded-md border border-destructive/40 p-2 text-sm"
							>
								{actionError("configureMode", item.slug) ??
									actionError("reviewRequirement", item.slug) ??
									actionError("recordReceipt", item.slug)}
							</p>
						{/if}
						{#if actionMessage("configureMode", item.slug) || actionMessage("reviewRequirement", item.slug) || actionMessage("recordReceipt", item.slug)}
							<p
								role="status"
								class="mt-2 rounded-md border border-success/40 bg-success-surface p-2 text-sm"
							>
								{actionMessage("configureMode", item.slug) ??
									actionMessage("reviewRequirement", item.slug) ??
									actionMessage("recordReceipt", item.slug)}
							</p>
						{/if}

						<div class="mt-3 flex flex-wrap items-end gap-3">
							<form
								method="POST"
								action="?/configureMode"
								novalidate
								class="flex flex-wrap items-end gap-2"
								use:enhance={() => {
									startForm(`mode-${item.slug}`);
									return async ({ update }) => {
										try {
											await update({ reset: false });
										} finally {
											stopForm();
										}
									};
								}}
							>
								<input type="hidden" name="requirementSlug" value={item.slug} />
								<Field.Field data-invalid={Boolean(fieldError("configureMode", item.slug, "mode"))}>
									<Field.FieldLabel class="text-xs" for={`mode-${item.slug}`}>
										Submission mode
									</Field.FieldLabel>
									<NativeSelect.Root
										id={`mode-${item.slug}`}
										name="mode"
										value={item.submissionMode}
										size="sm"
										aria-invalid={Boolean(fieldError("configureMode", item.slug, "mode"))}
									>
										{#each requirementModes as option (option.value)}
											<NativeSelect.Option value={option.value}>
												{option.label}
											</NativeSelect.Option>
										{/each}
									</NativeSelect.Root>
									{#if fieldError("configureMode", item.slug, "mode")}
										<Field.FieldError>
											{fieldError("configureMode", item.slug, "mode")}
										</Field.FieldError>
									{/if}
								</Field.Field>
								<Button
									type="submit"
									size="sm"
									variant="outline"
									disabled={busyKey !== ""}
									aria-busy={busyKey === `mode-${item.slug}`}
								>
									{busyKey === `mode-${item.slug}` ? "Saving mode…" : "Save mode"}
								</Button>
							</form>
						</div>

						{#if item.canReview}
							<div class="mt-3 flex flex-wrap items-end gap-2">
								<form
									method="POST"
									action="?/reviewRequirement"
									novalidate
									use:enhance={() => {
										startForm(`approve-requirement-${item.slug}`);
										return async ({ update }) => {
											try {
												await update({ reset: false });
											} finally {
												stopForm();
											}
										};
									}}
								>
									<input type="hidden" name="requirementSlug" value={item.slug} />
									<input type="hidden" name="decision" value="approve" />
									<Button
										type="submit"
										size="sm"
										disabled={busyKey !== ""}
										aria-busy={busyKey === `approve-requirement-${item.slug}`}
									>
										{busyKey === `approve-requirement-${item.slug}`
											? "Approving…"
											: "Approve"}
									</Button>
								</form>
								<form
									method="POST"
									action="?/reviewRequirement"
									novalidate
									class="flex flex-wrap items-end gap-2"
									use:enhance={() => {
										startForm(`return-requirement-${item.slug}`);
										return async ({ update }) => {
											try {
												await update({ reset: false });
											} finally {
												stopForm();
											}
										};
									}}
								>
									<input type="hidden" name="requirementSlug" value={item.slug} />
									<input type="hidden" name="decision" value="return" />
									<Field.Field
										data-invalid={Boolean(fieldError("reviewRequirement", item.slug, "reason"))}
									>
										<Field.FieldLabel for={`requirement-return-${item.slug}`}>
											Return reason
										</Field.FieldLabel>
										<Input
											id={`requirement-return-${item.slug}`}
											name="reason"
											placeholder="Reason of at least five characters"
											aria-invalid={Boolean(
												fieldError("reviewRequirement", item.slug, "reason")
											)}
										/>
										{#if fieldError("reviewRequirement", item.slug, "reason")}
											<Field.FieldError>
												{fieldError("reviewRequirement", item.slug, "reason")}
											</Field.FieldError>
										{/if}
									</Field.Field>
									<Button
										type="submit"
										size="sm"
										variant="outline"
										disabled={busyKey !== ""}
										aria-busy={busyKey === `return-requirement-${item.slug}`}
									>
										{busyKey === `return-requirement-${item.slug}`
											? "Returning…"
											: "Return"}
									</Button>
								</form>
							</div>
						{/if}

						{#if item.canRecordReceipt}
							<form
								method="POST"
								action="?/recordReceipt"
								novalidate
								class="mt-3 flex flex-wrap items-end gap-2"
								use:enhance={() => {
									startForm(`receipt-${item.slug}`);
									return async ({ update }) => {
										try {
											await update({ reset: false });
										} finally {
											stopForm();
										}
									};
								}}
							>
								<input type="hidden" name="requirementSlug" value={item.slug} />
								<Field.Field
									class="min-w-56 flex-1"
									data-invalid={Boolean(fieldError("recordReceipt", item.slug, "note"))}
								>
									<Field.FieldLabel for={`receipt-note-${item.slug}`}>
										Physical receipt note (optional)
									</Field.FieldLabel>
									<Input
										id={`receipt-note-${item.slug}`}
										name="note"
										placeholder="Receipt note (optional)"
										aria-invalid={Boolean(
											fieldError("recordReceipt", item.slug, "note")
										)}
									/>
									{#if fieldError("recordReceipt", item.slug, "note")}
										<Field.FieldError>
											{fieldError("recordReceipt", item.slug, "note")}
										</Field.FieldError>
									{/if}
								</Field.Field>
								<Button
									type="submit"
									size="sm"
									variant="outline"
									disabled={busyKey !== ""}
									aria-busy={busyKey === `receipt-${item.slug}`}
								>
									{busyKey === `receipt-${item.slug}`
										? "Recording receipt…"
										: "Record physical receipt"}
								</Button>
							</form>
						{/if}
					</div>
				{:else}
					<p class="text-sm text-muted-foreground">No requirements are assigned yet.</p>
				{/each}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Formal holds</Card.Title>
				<Card.Description>
					Holds block attendance only on restricted dates. Use a school or company
					restriction, never ordinary absence.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if actionMessage("createHold")}
					<p
						role="status"
						class="rounded-md border border-success/40 bg-success-surface p-3 text-sm"
					>
						{actionMessage("createHold")}
					</p>
				{/if}
				<ul class="flex flex-col gap-1 text-sm">
					{#each data.holds as hold (hold.key)}
						<li class="break-words">
							{hold.sourceLabel} · {formatAdviserDate(hold.startsOn)} to
							{hold.endsOn === null ? "until released" : formatAdviserDate(hold.endsOn)}
							· {hold.statusLabel} · {hold.reason}
							{#if hold.releaseReason}
								<p class="text-xs text-muted-foreground">
									Release reason: {hold.releaseReason}
								</p>
							{/if}
							{#if actionMessage("releaseHold", hold.key)}
								<p
									role="status"
									class="mt-1 rounded-md border border-success/40 bg-success-surface p-2 text-sm"
								>
									{actionMessage("releaseHold", hold.key)}
								</p>
							{/if}
							{#if actionError("releaseHold", hold.key)}
								<p
									role="alert"
									class="mt-1 rounded-md border border-destructive/40 p-2 text-sm"
								>
									{actionError("releaseHold", hold.key)}
								</p>
							{/if}
							{#if hold.isActive}
								<Button
									type="button"
									size="sm"
									variant="outline"
									class="mt-2"
									onclick={() => {
										releaseHoldKey = hold.key;
									}}
								>
									Release hold
								</Button>
							{/if}
						</li>
					{:else}
						<li class="text-muted-foreground">No holds recorded.</li>
					{/each}
				</ul>

				{#if actionError("createHold")}
					<p
						role="alert"
						class="rounded-md border border-destructive/40 p-3 text-sm"
					>
						{actionError("createHold")}
					</p>
				{/if}

				<form
					method="POST"
					action="?/createHold"
					novalidate
					class="grid gap-3 sm:grid-cols-2"
					use:enhance={() => {
						startForm("createHold");
						return async ({ update }) => {
							try {
								await update({ reset: false });
							} finally {
								stopForm();
							}
						};
					}}
				>
					<Field.Field data-invalid={Boolean(fieldError("createHold", undefined, "source"))}>
						<Field.FieldLabel for="hold-source">Source</Field.FieldLabel>
						<NativeSelect.Root id="hold-source" name="source" value="school" class="w-full">
							<NativeSelect.Option value="school">School restriction</NativeSelect.Option>
							<NativeSelect.Option value="company">Company restriction</NativeSelect.Option>
						</NativeSelect.Root>
						{#if fieldError("createHold", undefined, "source")}
							<Field.FieldError>
								{fieldError("createHold", undefined, "source")}
							</Field.FieldError>
						{/if}
					</Field.Field>
					<Field.Field data-invalid={Boolean(fieldError("createHold", undefined, "startsOn"))}>
						<Field.FieldLabel for="hold-start">Starts on</Field.FieldLabel>
						<Input id="hold-start" name="startsOn" type="date" />
						{#if fieldError("createHold", undefined, "startsOn")}
							<Field.FieldError>
								{fieldError("createHold", undefined, "startsOn")}
							</Field.FieldError>
						{/if}
					</Field.Field>
					<Field.Field data-invalid={Boolean(fieldError("createHold", undefined, "endsOn"))}>
						<Field.FieldLabel for="hold-end">Ends on (optional)</Field.FieldLabel>
						<Input id="hold-end" name="endsOn" type="date" />
						{#if fieldError("createHold", undefined, "endsOn")}
							<Field.FieldError>
								{fieldError("createHold", undefined, "endsOn")}
							</Field.FieldError>
						{/if}
					</Field.Field>
					<Field.Field
						class="sm:col-span-2"
						data-invalid={Boolean(fieldError("createHold", undefined, "reason"))}
					>
						<Field.FieldLabel for="hold-reason">Reason</Field.FieldLabel>
						<Textarea id="hold-reason" name="reason" rows={2} />
						{#if fieldError("createHold", undefined, "reason")}
							<Field.FieldError>
								{fieldError("createHold", undefined, "reason")}
							</Field.FieldError>
						{/if}
					</Field.Field>
					<div class="sm:col-span-2">
						<Button
							type="submit"
							disabled={busyKey !== ""}
							aria-busy={busyKey === "createHold"}
						>
							{busyKey === "createHold" ? "Recording hold…" : "Record formal hold"}
						</Button>
					</div>
				</form>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Overtime authorizations</Card.Title>
				<Card.Description>
					Authorize only the dates and limits stated in the signed letter.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				{#each data.overtime as authorization (authorization.key)}
					<div class="rounded-lg border border-border p-3 text-sm">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div>
								<p class="font-medium">
									{formatAdviserDate(authorization.coveredFrom)} to
									{authorization.coveredUntil === null
										? "placement coverage"
										: formatAdviserDate(authorization.coveredUntil)} · limit
									{authorization.maxMinutes === null
										? "not stated"
										: `${authorization.maxMinutes} min`}
								</p>
								{#if authorization.conditions}
									<p class="text-muted-foreground">{authorization.conditions}</p>
								{/if}
								{#if authorization.decisionReason}
									<p class="text-muted-foreground">
										Decision reason: {authorization.decisionReason}
									</p>
								{/if}
								<p class="text-xs text-muted-foreground">
									Submitted {formatAdviserDateTime(authorization.submittedAt)}
								</p>
								{#if authorization.decidedAt}
									<p class="text-xs text-muted-foreground">
										Decided {formatAdviserDateTime(authorization.decidedAt)}
										{authorization.decidedByName
											? ` by ${authorization.decidedByName}`
											: ""}
									</p>
								{/if}
								{#if authorization.documentFileName}
									<p class="text-xs text-muted-foreground">
										Signed letter: {authorization.documentFileName}
									</p>
								{/if}
							</div>
							<StatusBadge label={authorization.statusLabel} />
						</div>

						{#if actionError("decideOvertime", authorization.key)}
							<p
								role="alert"
								class="mt-2 rounded-md border border-destructive/40 p-2 text-sm"
							>
								{actionError("decideOvertime", authorization.key)}
							</p>
						{/if}
						{#if actionMessage("decideOvertime", authorization.key)}
							<p
								role="status"
								class="mt-2 rounded-md border border-success/40 bg-success-surface p-2 text-sm"
							>
								{actionMessage("decideOvertime", authorization.key)}
							</p>
						{/if}

						{#if authorization.statusKey === "pending"}
							<div class="mt-3 flex flex-col gap-3">
								<form
									method="POST"
									action="?/decideOvertime"
									novalidate
									use:enhance={() => {
										startForm(`overtime-approve-${authorization.key}`);
										return async ({ update }) => {
											try {
												await update({ reset: false });
											} finally {
												stopForm();
											}
										};
									}}
								>
									<input
										type="hidden"
										name="authorizationId"
										value={authorization.key}
									/>
									<input type="hidden" name="decision" value="approve" />
									<Button
										type="submit"
										size="sm"
										disabled={busyKey !== ""}
										aria-busy={busyKey === `overtime-approve-${authorization.key}`}
									>
										{busyKey === `overtime-approve-${authorization.key}`
											? "Approving overtime…"
											: "Approve overtime"}
									</Button>
								</form>
								<form
									method="POST"
									action="?/decideOvertime"
									novalidate
									class="flex flex-wrap items-end gap-2"
									use:enhance={() => {
										startForm(`overtime-deny-${authorization.key}`);
										return async ({ update }) => {
											try {
												await update({ reset: false });
											} finally {
												stopForm();
											}
										};
									}}
								>
									<input
										type="hidden"
										name="authorizationId"
										value={authorization.key}
									/>
									<input type="hidden" name="decision" value="deny" />
									<Field.Field
										class="min-w-56 flex-1"
										data-invalid={Boolean(
											fieldError("decideOvertime", authorization.key, "reason")
										)}
									>
										<Field.FieldLabel for={`overtime-deny-${authorization.key}`}>
											Denial reason
										</Field.FieldLabel>
										<Input
											id={`overtime-deny-${authorization.key}`}
											name="reason"
											placeholder="Reason of at least five characters"
											aria-invalid={Boolean(
												fieldError("decideOvertime", authorization.key, "reason")
											)}
										/>
										{#if fieldError("decideOvertime", authorization.key, "reason")}
											<Field.FieldError>
												{fieldError("decideOvertime", authorization.key, "reason")}
											</Field.FieldError>
										{/if}
									</Field.Field>
									<Button
										type="submit"
										size="sm"
										variant="outline"
										disabled={busyKey !== ""}
										aria-busy={busyKey === `overtime-deny-${authorization.key}`}
									>
										{busyKey === `overtime-deny-${authorization.key}`
											? "Denying overtime…"
											: "Deny overtime"}
									</Button>
								</form>
							</div>
						{/if}
					</div>
				{:else}
					<p class="text-sm text-muted-foreground">No overtime letters submitted.</p>
				{/each}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Individual time records</Card.Title>
				<Card.Description>
					Review submitted attendance records. Approve, return with a reason, or correct
					the recorded details.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				{#if data.timeRecords.length === 0}
					<p class="text-sm text-muted-foreground">
						No submitted time records are waiting for review.
					</p>
				{:else}
					{#each data.timeRecords as record (record.key)}
						<article class="rounded-lg border border-border p-3 text-sm">
							<div class="flex flex-wrap items-start justify-between gap-2">
								<div>
									<p class="font-medium">
										{formatAdviserDate(record.workDate)} ·
										{record.timeIn}–{record.timeOut} · break
										{record.breakMinutes} min
									</p>
									<p class="text-xs text-muted-foreground">
										Rendered {formatAdviserMinutes(record.renderedMinutes)}
										{#if record.excessMinutes > 0}
											· excess {formatAdviserMinutes(record.excessMinutes)}
										{/if}
										{#if record.reviewedAt}
											· reviewed {formatAdviserDateTime(record.reviewedAt)}
										{/if}
									</p>
									{#if record.reviewReason}
										<p class="text-xs text-muted-foreground">
											Reason: {record.reviewReason}
										</p>
									{/if}
								</div>
								<StatusBadge label={record.statusLabel} />
							</div>

							{#if actionError("reviewTimeRecord", record.key)}
								<p
									role="alert"
									class="mt-2 rounded-md border border-destructive/40 p-2 text-sm"
								>
									{actionError("reviewTimeRecord", record.key)}
								</p>
							{/if}
							{#if actionMessage("reviewTimeRecord", record.key)}
								<p
									role="status"
									class="mt-2 rounded-md border border-success/40 bg-success-surface p-2 text-sm"
								>
									{actionMessage("reviewTimeRecord", record.key)}
								</p>
							{/if}

							{#if record.canReview}
								<div class="mt-3 flex flex-col gap-3">
									<form
										method="POST"
										action="?/reviewTimeRecord"
										novalidate
										use:enhance={() => {
											startForm(`time-approve-${record.key}`);
											return async ({ update }) => {
												try {
													await update({ reset: false });
												} finally {
													stopForm();
												}
											};
										}}
									>
										<input type="hidden" name="slug" value={record.key} />
										<input type="hidden" name="decision" value="approve" />
										<Button
											type="submit"
											size="sm"
											disabled={busyKey !== ""}
											aria-busy={busyKey === `time-approve-${record.key}`}
										>
											{busyKey === `time-approve-${record.key}`
												? "Approving time record…"
												: "Approve time record"}
										</Button>
									</form>
									<form
										method="POST"
										action="?/reviewTimeRecord"
										novalidate
										class="flex flex-wrap items-end gap-2"
										use:enhance={() => {
											startForm(`time-return-${record.key}`);
											return async ({ update }) => {
												try {
													await update({ reset: false });
												} finally {
													stopForm();
												}
											};
										}}
									>
										<input type="hidden" name="slug" value={record.key} />
										<input type="hidden" name="decision" value="return" />
										<Field.Field
											class="min-w-56 flex-1"
											data-invalid={Boolean(
												fieldError("reviewTimeRecord", record.key, "reason")
											)}
										>
											<Field.FieldLabel for={`time-return-${record.key}`}>
												Return reason
											</Field.FieldLabel>
											<Input
												id={`time-return-${record.key}`}
												name="reason"
												placeholder="Reason of at least five characters"
												aria-invalid={Boolean(
													fieldError("reviewTimeRecord", record.key, "reason")
												)}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "reason")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "reason")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<Button
											type="submit"
											size="sm"
											variant="outline"
											disabled={busyKey !== ""}
											aria-busy={busyKey === `time-return-${record.key}`}
										>
											{busyKey === `time-return-${record.key}`
												? "Returning time record…"
												: "Return time record"}
										</Button>
									</form>
									<form
										method="POST"
										action="?/reviewTimeRecord"
										novalidate
										class="grid gap-2 rounded-md border border-border p-2 sm:grid-cols-3"
										use:enhance={() => {
											startForm(`time-correct-${record.key}`);
											return async ({ update }) => {
												try {
													await update({ reset: false });
												} finally {
													stopForm();
												}
											};
										}}
									>
										<input type="hidden" name="slug" value={record.key} />
										<input type="hidden" name="decision" value="correct" />
										<Field.Field data-invalid={Boolean(fieldError("reviewTimeRecord", record.key, "workDate"))}>
											<Field.FieldLabel for={`time-date-${record.key}`}>
												Work date
											</Field.FieldLabel>
											<Input
												id={`time-date-${record.key}`}
												name="workDate"
												type="date"
												value={record.workDate}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "workDate")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "workDate")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<Field.Field data-invalid={Boolean(fieldError("reviewTimeRecord", record.key, "timeIn"))}>
											<Field.FieldLabel for={`time-in-${record.key}`}>
												Time in
											</Field.FieldLabel>
											<Input
												id={`time-in-${record.key}`}
												name="timeIn"
												type="time"
												value={record.timeIn}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "timeIn")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "timeIn")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<Field.Field data-invalid={Boolean(fieldError("reviewTimeRecord", record.key, "timeOut"))}>
											<Field.FieldLabel for={`time-out-${record.key}`}>
												Time out
											</Field.FieldLabel>
											<Input
												id={`time-out-${record.key}`}
												name="timeOut"
												type="time"
												value={record.timeOut}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "timeOut")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "timeOut")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<Field.Field data-invalid={Boolean(fieldError("reviewTimeRecord", record.key, "breakMinutes"))}>
											<Field.FieldLabel for={`time-break-${record.key}`}>
												Break minutes
											</Field.FieldLabel>
											<Input
												id={`time-break-${record.key}`}
												name="breakMinutes"
												type="number"
												min="0"
												step="1"
												value={record.breakMinutes}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "breakMinutes")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "breakMinutes")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<Field.Field data-invalid={Boolean(fieldError("reviewTimeRecord", record.key, "renderedMinutes"))}>
											<Field.FieldLabel for={`time-rendered-${record.key}`}>
												Rendered minutes
											</Field.FieldLabel>
											<Input
												id={`time-rendered-${record.key}`}
												name="renderedMinutes"
												type="number"
												min="0"
												max="1440"
												step="1"
												value={record.renderedMinutes}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "renderedMinutes")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "renderedMinutes")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<Field.Field
											class="sm:col-span-2"
											data-invalid={Boolean(fieldError("reviewTimeRecord", record.key, "reason"))}
										>
											<Field.FieldLabel for={`time-correct-reason-${record.key}`}>
												Correction reason (optional)
											</Field.FieldLabel>
											<Input
												id={`time-correct-reason-${record.key}`}
												name="reason"
												aria-invalid={Boolean(
													fieldError("reviewTimeRecord", record.key, "reason")
												)}
											/>
											{#if fieldError("reviewTimeRecord", record.key, "reason")}
												<Field.FieldError>
													{fieldError("reviewTimeRecord", record.key, "reason")}
												</Field.FieldError>
											{/if}
										</Field.Field>
										<div class="sm:col-span-3">
											<Button
												type="submit"
												size="sm"
												variant="outline"
												disabled={busyKey !== ""}
												aria-busy={busyKey === `time-correct-${record.key}`}
											>
												{busyKey === `time-correct-${record.key}`
													? "Saving correction…"
													: "Save correction"}
											</Button>
										</div>
									</form>
								</div>
							{/if}
						</article>
					{/each}
				{/if}
			</Card.Content>
		</Card.Root>

		<Dialog.Root
			open={releaseHold !== null}
			onOpenChange={(open) => {
				if (!open) {
					releaseHoldKey = null;
				}
			}}
		>
			<Dialog.Content class="max-w-md">
				<Dialog.Header>
					<Dialog.Title>Release this hold?</Dialog.Title>
					<Dialog.Description>
						{releaseHold
							? `Release the ${releaseHold.sourceLabel} hold that started on ${formatAdviserDate(releaseHold.startsOn)}. Attendance opens again on those dates unless another hold applies.`
							: ""}
					</Dialog.Description>
				</Dialog.Header>
				{#if releaseHold}
					<form
						method="POST"
						action="?/releaseHold"
						novalidate
						class="mt-4 flex flex-col gap-4"
						use:enhance={() => {
							startForm(`release-hold-${releaseHold.key}`);
							return async ({ result, update }) => {
								try {
									await update({ reset: false });

									if (result.type === "success") {
										releaseHoldKey = null;
									}
								} finally {
									stopForm();
								}
							};
						}}
					>
						<input type="hidden" name="holdId" value={releaseHold.key} />
						{#if actionError("releaseHold", releaseHold.key)}
							<p
								role="alert"
								class="rounded-md border border-destructive/40 p-3 text-sm"
							>
								{actionError("releaseHold", releaseHold.key)}
							</p>
						{/if}
						<Field.Field
							data-invalid={Boolean(fieldError("releaseHold", releaseHold.key, "reason"))}
						>
							<Field.FieldLabel for="release-hold-reason">
								Release reason
							</Field.FieldLabel>
							<Textarea id="release-hold-reason" name="reason" rows={3} />
							{#if fieldError("releaseHold", releaseHold.key, "reason")}
								<Field.FieldError>
									{fieldError("releaseHold", releaseHold.key, "reason")}
								</Field.FieldError>
							{/if}
						</Field.Field>
						<div class="flex justify-end gap-2">
							<Dialog.Close>
								{#snippet child({ props })}
									<Button
										type="button"
										variant="outline"
										disabled={busyKey === `release-hold-${releaseHold.key}`}
										{...props}
									>
										Cancel
									</Button>
								{/snippet}
							</Dialog.Close>
							<Button
								type="submit"
								disabled={busyKey !== ""}
								aria-busy={busyKey === `release-hold-${releaseHold.key}`}
							>
								{busyKey === `release-hold-${releaseHold.key}`
									? "Releasing hold…"
									: "Release hold"}
							</Button>
						</div>
					</form>
				{/if}
			</Dialog.Content>
		</Dialog.Root>
	{/if}
</div>
