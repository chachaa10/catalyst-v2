<script lang="ts">
	import { enhance } from "$app/forms";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let pending = $state("");

	const desk = $derived(data.desk);

	const statusLabel = (value: string) => {
		switch (value) {
			case "awaiting_evidence": {
				return "Awaiting evidence";
			}

			case "correction_review": {
				return "Correction under review";
			}

			case "correction_window": {
				return "Correction window";
			}

			case "current": {
				return "Current";
			}

			case "grace_period": {
				return "Renewal grace period";
			}

			case "optional": {
				return "Optional";
			}

			case "restricted": {
				return "Restricted";
			}

			case "under_review": {
				return "Under review";
			}

			default: {
				return value;
			}
		}
	};

	const acceptFor = (formats: string) =>
		formats
			.split(",")
			.map((format) => (format === "PNG" ? "image/png" : "image/jpeg"))
			.join(",");
</script>

<svelte:head>
	<title>Evidence renewals · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<section class="grid min-w-0 gap-6 wrap-anywhere">
		<div class="grid gap-1">
			<h2 class="text-xl font-semibold">Evidence renewals</h2>
			<p class="text-sm text-muted-foreground">
				Submit evidence that meets the published checklist. The Company Auditor
				reviews each submission in the verification queue.
			</p>
		</div>

		{#if form?.message}
			<p role={form.ok ? "status" : "alert"}>{form.message}</p>
		{/if}

		{#each desk.items as item (item.id)}
			<article class="grid gap-3 rounded-lg border p-4 text-sm">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<h3 class="text-base font-semibold">
						{item.company} · {item.rule.name} version {item.rule.version}
					</h3>
					<span class="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
						{statusLabel(item.status)}
					</span>
				</div>
				<p><strong>Instructions:</strong> {item.rule.instructions}</p>
				<p>
					<strong>Allowed formats:</strong>
					{item.rule.formats} · <strong>Size limit:</strong>
					{item.rule.maxKb} KB · <strong>Required:</strong>
					{item.required ? "Yes" : "No"}
				</p>
				{#if item.rule.alternatives}
					<p><strong>Alternatives:</strong> {item.rule.alternatives}</p>
				{/if}
				<p>
					<strong>Correction instructions:</strong>
					{item.rule.correctionInstructions}
				</p>
				<p>
					Expiry: {item.expiry || "Not recorded"} · Renewal deadline:
					{item.deadline || "Not scheduled"}
				</p>
				{#if item.reference}
					<p>
						Renewal {item.reference} · Submission revision
						{item.latest?.revision ?? 0} · Checklist version used
						{item.latest?.ruleVersion ?? item.rule.version}
					</p>
				{/if}
				{#if item.feedback}
					<p role="alert">Correction feedback: {item.feedback}</p>
				{/if}
				{#if item.restricted}
					<p class="font-medium">
						Recruitment is restricted until evidence is approved. Existing
						applicant reviews, interviews, active placements and renewal
						submission stay available.
					</p>
				{/if}
				{#if item.canSubmit}
					<form
						method="POST"
						action="?/submit"
						enctype="multipart/form-data"
						class="grid min-w-0 gap-3 rounded border p-3"
						use:enhance={() => {
							pending = item.id;
							return async ({ update }) => {
								pending = "";
								await update({ reset: false });
							};
						}}
					>
						<Input type="hidden" name="id" value={item.id} />
						<Input type="hidden" name="version" value={item.version} />
						<div class="grid gap-2">
							<Label for={`evidence-file-${item.id}`}>
								Evidence file for {item.rule.name}
							</Label>
							<Input
								id={`evidence-file-${item.id}`}
								name="image"
								type="file"
								accept={acceptFor(item.rule.formats)}
								required
							/>
							<p class="text-xs text-muted-foreground">
								{item.rule.formats} up to {item.rule.maxKb} KB. The submission is
								stored as a preview rendition for the Company Auditor.
							</p>
						</div>
						{#if item.rule.trackExpiry}
							<div class="grid gap-2">
								<Label for={`expiry-${item.id}`}>
									New expiry for {item.rule.name}
								</Label>
								<Input
									id={`expiry-${item.id}`}
									name="expiry"
									type="date"
									required
								/>
							</div>
						{:else}
							<Input type="hidden" name="expiry" value="" />
						{/if}
						<Button
							type="submit"
							disabled={pending !== ""}
							aria-busy={pending === item.id}
						>
							{pending === item.id
								? "Submitting…"
								: `Submit evidence for ${item.rule.name}`}
						</Button>
					</form>
				{:else if item.pending}
					<p>The Company Auditor is reviewing this renewal.</p>
				{/if}
			</article>
		{:else}
			<p class="text-sm text-muted-foreground">
				No evidence requirements are assigned to your company. The Company
				Auditor sends a separate compliance request when current evidence is
				needed.
			</p>
		{/each}
	</section>
</RoleHomeShell>
