<script lang="ts">
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import { resolve } from "$app/paths";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import {
		companyOptionsFrom,
		evidenceApplicabilityLabel,
		evidenceApplicabilityOptions,
		evidenceFormatLabel,
		evidenceFormatOptions,
		evidencePreviewHref,
		evidenceStatusLabel,
		ruleOptionsFrom,
	} from "#lib/features/company/evidence/presentation.ts";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let pending = $state("");
	let required = $state(true);
	let trackExpiry = $state(true);

	const desk = $derived(data.desk);
	const review = $derived(data.review);
	const formatOptions = evidenceFormatOptions;
	const applicabilityOptions = evidenceApplicabilityOptions;
	const companyOptions = $derived(companyOptionsFrom(desk.companies));
	const ruleOptions = $derived(ruleOptionsFrom(desk.ruleOptions));

	const previewUrl = $derived(
		review === null
			? ""
			: evidencePreviewHref(
					resolve("auditor/evidence/preview"),
					review.reference,
					review.submission.revision
				)
	);

	const runAction: (name: string) => SubmitFunction =
		(name) =>
		() => {
			pending = name;

			return async ({ update }) => {
				const outcome = await settle(() => update({ reset: false }));
				pending = "";

				if (!outcome.ok) {
					toast.error("The evidence action could not be completed. Try again.");
				}
			};
		};
</script>

<svelte:head>
	<title>Evidence renewals · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<section class="grid min-w-0 gap-6 wrap-anywhere">
		<div class="grid gap-1">
			<h2 class="text-xl font-semibold">Evidence renewals</h2>
			<p class="text-sm text-muted-foreground">
				Publish versioned checklist definitions with a recorded justification,
				send separate compliance requests to existing companies and decide
				renewals through the shared queue.
			</p>
		</div>

		{#if form?.error}
			<p role="alert" class="text-sm text-state-danger-ink">{form.error}</p>
			{#if "fieldErrors" in form && form.fieldErrors}
				<ul role="alert" class="list-disc pl-5 text-sm text-state-danger-ink">
					{#each Object.entries(form.fieldErrors) as [field, text] (field)}
						<li>{text}</li>
					{/each}
				</ul>
			{/if}
		{:else if form?.message}
			<p role={form.ok ? "status" : "alert"}>{form.message}</p>
		{/if}

		{#if review}
			<section
				aria-labelledby="review-heading"
				class="grid min-w-0 gap-4 rounded-lg border p-4"
			>
				<div class="grid gap-1">
					<h3 id="review-heading" class="text-lg font-semibold">
						Review renewal · {review.reference}
					</h3>
					<p class="text-sm text-muted-foreground">
						{review.companyName} · {review.rule.name} version
						{review.submission.ruleVersion} · Submitted {review.submitted}
					</p>
					<p class="text-sm">
						Declared expiry: {review.submission.expiry || "No expiry"} ·
						Checklist version used for this submission:
						{review.submission.ruleVersion}
					</p>
				</div>

				{#if review.history.length > 0}
					<div class="grid gap-1 text-sm">
						<h4 class="font-semibold">Correction history</h4>
						{#each review.history as entry (entry.revision)}
							<p>
								Revision {entry.revision} returned: {entry.feedback}
							</p>
						{/each}
					</div>
				{/if}

				<div class="grid min-w-0 gap-4 lg:grid-cols-2">
					<figure class="grid gap-2">
						<figcaption class="text-sm font-medium">
							Evidence preview for {review.rule.name}
						</figcaption>
						<img
							class="max-h-96 w-full rounded border object-contain"
							src={previewUrl}
							alt={`Evidence preview for ${review.rule.name}`}
						/>
						<p class="text-xs text-muted-foreground">
							Preview only. Original files and downloads are unavailable.
						</p>
					</figure>

					<div class="grid gap-3 text-sm">
						<p><strong>Instructions:</strong> {review.rule.instructions}</p>
						<p>
							<strong>Allowed formats:</strong>
							{evidenceFormatLabel(review.rule.formats)} · <strong>Size limit:</strong>
							{review.rule.maxKb} KB
						</p>
						<p>
							<strong>Correction instructions:</strong>
							{review.rule.correctionInstructions}
						</p>
						{#if review.rule.alternatives}
							<p><strong>Alternatives:</strong> {review.rule.alternatives}</p>
						{/if}
					</div>
				</div>

				<form
					method="POST"
					action="?/approve"
					class="grid gap-2"
					use:enhance={runAction("approve")}
				>
					<Input type="hidden" name="id" value={review.obligationId} />
					<Input type="hidden" name="version" value={review.obligationVersion} />
					<Input
						type="hidden"
						name="submissionRevision"
						value={review.submission.revision}
					/>
					<Button
						type="submit"
						disabled={pending !== ""}
						aria-busy={pending === "approve"}
					>
						{pending === "approve" ? "Approving…" : "Approve evidence"}
					</Button>
				</form>

				<form
					method="POST"
					action="?/correction"
					class="grid gap-2"
					use:enhance={runAction("correction")}
				>
					<Input type="hidden" name="id" value={review.obligationId} />
					<Input type="hidden" name="version" value={review.obligationVersion} />
					<Input
						type="hidden"
						name="submissionRevision"
						value={review.submission.revision}
					/>
					<Label for="feedback">Feedback for correction</Label>
					<Textarea id="feedback" name="feedback" required />
					<Button
						type="submit"
						variant="outline"
						disabled={pending !== ""}
						aria-busy={pending === "correction"}
					>
						{pending === "correction" ? "Returning…" : "Return for correction"}
					</Button>
				</form>

				<div class="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
					<form
						method="POST"
						action={`?/note&reference=${encodeURIComponent(review?.reference ?? "")}`}
						class="grid gap-2"
						use:enhance={runAction("note")}
					>
						<Input type="hidden" name="reference" value={review.reference} />
						<Label for="renewal-note">Internal note (not shown to applicant)</Label>
						<Textarea id="renewal-note" name="text" maxlength={4000} required />
						<Button
							type="submit"
							variant="outline"
							disabled={pending !== ""}
							aria-busy={pending === "note"}
						>
							{pending === "note" ? "Saving…" : "Save internal note"}
						</Button>
					</form>
					<form
						method="POST"
						action={`?/clarify&reference=${encodeURIComponent(review?.reference ?? "")}`}
						class="grid gap-2"
						use:enhance={runAction("clarify")}
					>
						<Input type="hidden" name="reference" value={review.reference} />
						<Label for="renewal-clarify">Clarification to representative</Label>
						<Textarea id="renewal-clarify" name="text" maxlength={1000} required />
						<Button
							type="submit"
							variant="outline"
							disabled={pending !== ""}
							aria-busy={pending === "clarify"}
						>
							{pending === "clarify" ? "Sending…" : "Send clarification"}
						</Button>
					</form>
				</div>
			</section>
		{/if}

		<section aria-labelledby="publish-heading" class="grid min-w-0 gap-4">
			<h3 id="publish-heading" class="text-lg font-semibold">
				Publish a checklist version
			</h3>
			<form
				method="POST"
				action="?/define"
				class="grid min-w-0 gap-4 md:grid-cols-2"
				use:enhance={runAction("define")}
			>
				<div class="grid gap-2">
					<Label for="name">Requirement name</Label>
					<Input id="name" name="name" required maxlength={120} />
				</div>
				<div class="grid gap-2">
					<Label for="organizationTypes">Organization types (optional)</Label>
					<Input
						id="organizationTypes"
						name="organizationTypes"
						placeholder="* or Corporation, Partnership"
						maxlength={300}
					/>
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="instructions">Submission instructions</Label>
					<Textarea id="instructions" name="instructions" required maxlength={2000} />
				</div>
				<div class="grid gap-2">
					<Label for="applicability">Applicability</Label>
					<Select.Root
						type="single"
						required
						name="applicability"
						items={applicabilityOptions}
					>
						<Select.Trigger id="applicability">
							<Select.Value placeholder="Choose applicability" />
						</Select.Trigger>
						<Select.Content>
							{#each applicabilityOptions as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
				<div class="grid gap-2">
					<Label for="formats">Allowed formats</Label>
					<Select.Root type="single" required name="formats" items={formatOptions}>
						<Select.Trigger id="formats">
							<Select.Value placeholder="Choose formats" />
						</Select.Trigger>
						<Select.Content>
							{#each formatOptions as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
				<div class="grid gap-2">
					<Label for="maxKb">Size limit (KB)</Label>
					<Input
						id="maxKb"
						name="maxKb"
						type="number"
						min={1}
						max={2048}
						value={500}
						required
					/>
				</div>
				<div class="grid gap-2">
					<Label for="alternatives">Alternatives (optional)</Label>
					<Input id="alternatives" name="alternatives" maxlength={1000} />
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="correctionInstructions">Correction instructions</Label>
					<Textarea
						id="correctionInstructions"
						name="correctionInstructions"
						required
						maxlength={2000}
					/>
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="justification">Justification</Label>
					<Textarea
						id="justification"
						name="justification"
						required
						maxlength={2000}
					/>
				</div>
				<div class="flex items-center gap-2">
					<Checkbox bind:checked={required} id="required" name="required" />
					<Label for="required">Required evidence</Label>
				</div>
				<div class="flex items-center gap-2">
					<Checkbox
						bind:checked={trackExpiry}
						id="trackExpiry"
						name="trackExpiry"
					/>
					<Label for="trackExpiry">Track expiry and renewal deadlines</Label>
				</div>
				<div class="md:col-span-2">
					<Button
						type="submit"
						disabled={pending !== ""}
						aria-busy={pending === "define"}
					>
						{pending === "define" ? "Publishing…" : "Publish version"}
					</Button>
				</div>
			</form>
		</section>

		<section aria-labelledby="request-heading" class="grid min-w-0 gap-4">
			<h3 id="request-heading" class="text-lg font-semibold">
				Send a separate compliance request
			</h3>
			{#if desk.companies.length === 0 || desk.ruleOptions.length === 0}
				<p class="text-sm text-muted-foreground">
					Verified companies and a published checklist version are needed before
					a compliance request.
				</p>
			{:else}
				<form
					method="POST"
					action="?/request"
					class="grid min-w-0 gap-4 md:grid-cols-3 md:items-end"
					use:enhance={runAction("request")}
				>
					<div class="grid gap-2">
						<Label for="companyId">Company</Label>
						<Select.Root
							type="single"
							required
							name="companyId"
							items={companyOptions}
						>
							<Select.Trigger id="companyId">
								<Select.Value placeholder="Choose company" />
							</Select.Trigger>
							<Select.Content>
								{#each companyOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
					<div class="grid gap-2">
						<Label for="ruleId">Evidence requirement</Label>
						<Select.Root type="single" required name="ruleId" items={ruleOptions}>
							<Select.Trigger id="ruleId">
								<Select.Value placeholder="Choose requirement" />
							</Select.Trigger>
							<Select.Content>
								{#each ruleOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
					<Button
						type="submit"
						disabled={pending !== ""}
						aria-busy={pending === "request"}
					>
						{pending === "request" ? "Sending…" : "Send compliance request"}
					</Button>
				</form>
			{/if}
		</section>

		<section aria-labelledby="items-heading" class="grid min-w-0 gap-3">
			<h2 id="items-heading" class="text-lg font-semibold">Company evidence</h2>
			{#each desk.items as item (item.id)}
				<article class="grid gap-2 rounded-lg border p-4 text-sm">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h3 class="text-base font-semibold">
							{item.company} · {item.rule.name} version {item.rule.version}
						</h3>
						<span class="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
							{evidenceStatusLabel(item.status)}
						</span>
					</div>
					<p>
						Expiry: {item.expiry || "Not recorded"} · Renewal deadline:
						{item.deadline || "Not scheduled"} · Required:
						{item.required ? "Yes" : "No"}
					</p>
					{#if item.reference}
						<p>
							Renewal {item.reference} · Revision {item.latest?.revision ?? 0} ·
							Checklist version {item.latest?.ruleVersion ?? item.rule.version}
						</p>
					{/if}
					{#if item.feedback}
						<p role="alert">Correction feedback: {item.feedback}</p>
					{/if}
					{#if item.restricted}
						<p class="font-medium">
							Evidence restriction active. Publication, new applications, new
							offers and offer acceptance are blocked. Active placements remain
							preserved.
						</p>
					{/if}
					<div class="flex flex-wrap gap-2">
						{#if item.canReview && item.reference}
							<Button
								href={`${resolve("auditor/evidence")}?${new URLSearchParams({
									reference: item.reference,
								})}`}
							>
								Review renewal
							</Button>
						{:else if item.pending && item.reference}
							<Button href={`${resolve("auditor/queue")}?${new URLSearchParams({ view: "unassigned" })}`} variant="outline">
								Claim renewal in the verification queue
							</Button>
						{/if}
					</div>
				</article>
			{:else}
				<p class="text-sm text-muted-foreground">
					No company evidence requirements are assigned yet.
				</p>
			{/each}
		</section>

		<section aria-labelledby="rules-heading" class="grid min-w-0 gap-3">
			<h2 id="rules-heading" class="text-lg font-semibold">
				Checklist versions
			</h2>
			{#each desk.rules as rule (rule.id)}
				<article class="grid gap-1 border-t py-3 text-sm">
					<h3 class="font-semibold">
						{rule.name} version {rule.version} · {evidenceApplicabilityLabel(rule.applicability)}
					</h3>
					<p>{rule.instructions}</p>
					<p>
						Formats: {evidenceFormatLabel(rule.formats)} · Limit: {rule.maxKb} KB · Expiry tracked:
						{rule.trackExpiry ? "Yes" : "No"} · Required:
						{rule.required ? "Yes" : "No"} · Organization types:
						{rule.organizationTypes}
					</p>
					<p>Correction instructions: {rule.correctionInstructions}</p>
					<p>Justification: {rule.justification}</p>
				</article>
			{:else}
				<p class="text-sm text-muted-foreground">
					No checklist versions are published yet.
				</p>
			{/each}
		</section>
	</section>
</RoleHomeShell>
