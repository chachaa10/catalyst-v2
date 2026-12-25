<script lang="ts">
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import { toast } from "svelte-sonner";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import {
		Alert,
		AlertDescription,
		AlertTitle,
	} from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import {
		optionLabel,
		postingCapabilities,
		postingNextAction,
		postingStatusText,
		postingTakedownDisplayed,
	} from "#lib/features/company/postings/presentation.ts";
	import PostingFields from "#lib/features/company/postings/posting-fields.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let pendingAction = $state("");
	let toasted = $state("");

	const posting = $derived(data.posting);
	const capabilities = $derived(postingCapabilities(posting));
	const statusLabel = $derived(postingStatusText(posting.status));

	const takedownLabel = $derived(
		optionLabel(data.statuses, posting.takedownStatus, "")
	);

	const categoryLabel = $derived(
		optionLabel(data.categories, posting.takedownCategory)
	);

	const nextAction = $derived(postingNextAction(posting.takedownStatus));

	$effect(() => {
		if (
			form?.ok &&
			"message" in form &&
			form.message &&
			form.message.length > 0 &&
			!("changes" in form) &&
			toasted !== form.message
		) {
			toasted = form.message;
			toast.success(form.message);
		}
	});

	const enhanceAction: (name: string) => SubmitFunction =
		(name) =>
		() => {
			pendingAction = name;

			return async ({ update }) => {
				const outcome = await settle(() => update({ reset: false }));
				pendingAction = "";

				if (!outcome.ok) {
					toast.error("The posting action could not be completed.");
				}
			};
		};
</script>

<svelte:head>
	<title>{posting.title} · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">{posting.title}</h1>
				<p class="text-sm text-muted-foreground">
					{posting.location} · {posting.programCode} · {statusLabel}
				</p>
			</div>
			<Button href={resolve("company-representative/postings")} variant="outline">
				All postings
			</Button>
		</div>

		{#if form && "changes" in form && Array.isArray(form.changes)}
			<Alert>
				<AlertTitle>
					{form.changes.length > 0 ? "Posting updated" : "No fields changed"}
				</AlertTitle>
				<AlertDescription>
					{#if form.changes.length > 0}
						<p>
							Fields changed: {form.changes
								.map((change) => change.label)
								.join(", ")}.
						</p>
						<dl class="mt-2 grid gap-1">
							{#each form.changes as change (change.label)}
								<div>
									<dt class="font-medium">{change.label}</dt>
									<dd>{change.before || "Not set"} → {change.after || "Not set"}</dd>
								</div>
							{/each}
						</dl>
					{:else}
						<p>{form.message}</p>
					{/if}
				</AlertDescription>
			</Alert>
		{:else if form && "error" in form && form.error}
			<Alert variant="destructive">
				<AlertTitle>Action not completed</AlertTitle>
				<AlertDescription>
					<p>{form.error}</p>
					{#if "fieldErrors" in form && form.fieldErrors}
						<ul class="mt-2 list-disc pl-5">
							{#each Object.entries(form.fieldErrors) as [field, text] (field)}
								<li>{text}</li>
							{/each}
						</ul>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}

		{#if postingTakedownDisplayed(posting.takedownStatus)}
			<Alert variant="destructive">
				<AlertTitle>Posting takedown: {takedownLabel}</AlertTitle>
				<AlertDescription>
					<p>Category: {categoryLabel}</p>
					{#if posting.takedownExplanation !== null}
						<p>Explanation: {posting.takedownExplanation}</p>
					{/if}
					{#if posting.takedownReviewNote !== null}
						<p>Auditor note: {posting.takedownReviewNote}</p>
					{/if}
					<p>Next step: {nextAction}</p>
				</AlertDescription>
			</Alert>
		{/if}

		{#if capabilities.canEdit}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Correct posting details</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/save"
						use:enhance={enhanceAction("save")}
					>
						<PostingFields programs={data.programs} values={data.values} />
						<div class="flex flex-wrap gap-2">
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "save"}
							>
								{pendingAction === "save" ? "Saving changes…" : "Save changes"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if capabilities.canRequestReview}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Request Auditor review</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-3"
						method="POST"
						action="?/requestReview"
						use:enhance={enhanceAction("review")}
					>
						<p class="text-sm text-muted-foreground">
							The posting stays hidden until the Company Auditor approves the correction and you publish it.
						</p>
						<div>
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "review"}
							>
								{pendingAction === "review" ? "Requesting review…" : "Request Auditor review"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if capabilities.canPublish}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">
						{posting.takedownStatus === "approved"
							? "Republish posting"
							: "Publish posting"}
					</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-3"
						method="POST"
						action="?/publish"
						use:enhance={enhanceAction("publish")}
					>
						<p class="text-sm text-muted-foreground">
							{posting.takedownStatus === "approved"
								? "Publishing makes the reviewed posting visible to students again."
								: "Ordinary drafts publish directly. Eligibility is rechecked at publication."}
						</p>
						<div>
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "publish"}
							>
								{pendingAction === "publish"
									? "Publishing…"
									: posting.takedownStatus === "approved"
										? "Publish corrected posting"
										: "Publish posting"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if capabilities.canClose}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Close intake</h2>
				</CardHeader>
				<CardContent>
					<p class="mb-3 text-sm text-muted-foreground">
						Closing intake keeps existing applications, interviews, offers and confirmed placements. It is not a takedown.
					</p>
					<ConfirmAction
						action="?/close"
						label="Close intake"
						title="Close intake for this posting?"
						description="Existing applications, interviews, offers and confirmed placements continue."
						submitLabel="Close intake"
						reasonLabel="Closure reason"
						reasonRequired
					/>
				</CardContent>
			</Card>
		{/if}

		{#if !capabilities.canEdit && !capabilities.canPublish && !capabilities.canRequestReview && !capabilities.canClose}
			<Card>
				<CardContent class="py-6 text-sm text-muted-foreground">
					{#if posting.takedownStatus === "pending_review"}
						This posting is waiting for Company Auditor review.
					{:else if posting.status === "closed"}
						This posting is closed. Existing applications and confirmed placements remain available.
					{:else}
						No posting action is available.
					{/if}
				</CardContent>
			</Card>
		{/if}
	</div>
</RoleHomeShell>
