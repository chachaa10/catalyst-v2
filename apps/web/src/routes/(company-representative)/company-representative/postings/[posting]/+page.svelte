<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";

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
		Field,
		FieldLabel,
	} from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import PostingFields from "#lib/features/company/postings/posting-fields.svelte";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let savePending = $state(false);
	let publishPending = $state(false);
	let reviewPending = $state(false);
	let closePending = $state(false);

	const takedownActive = $derived(
		data.posting.takedownStatus === "taken_down" ||
			data.posting.takedownStatus === "pending_review" ||
			data.posting.takedownStatus === "returned" ||
			data.posting.takedownStatus === "approved"
	);

	const canEdit = $derived(
		data.posting.takedownStatus === "taken_down" ||
			data.posting.takedownStatus === "returned" ||
			((data.posting.takedownStatus === null ||
				data.posting.takedownStatus === "cleared") &&
				data.posting.status !== "closed" &&
				data.posting.applicationCount === 0)
	);

	const canRequestReview = $derived(
		data.posting.takedownStatus === "taken_down" ||
			data.posting.takedownStatus === "returned"
	);

	const canPublish = $derived(
		data.posting.takedownStatus === "approved" ||
			((data.posting.takedownStatus === null ||
				data.posting.takedownStatus === "cleared") &&
				data.posting.status === "draft")
	);

	const canClose = $derived(
		data.posting.status === "published" &&
			(data.posting.takedownStatus === null ||
				data.posting.takedownStatus === "cleared")
	);

	const statusLabel = (status: string | null) =>
		status === null
			? ""
			: (data.statuses.find((item) => item.value === status)?.label ??
				status);

	const categoryLabel = (category: string | null) =>
		category === null
			? "Not recorded"
			: (data.categories.find((item) => item.value === category)?.label ??
				category);

	const nextAction = $derived.by(() => {
		switch (data.posting.takedownStatus) {
			case "pending_review": {
				return "The Company Auditor is reviewing the corrected posting. It stays hidden until approval and republication.";
			}

			case "approved": {
				return "The Company Auditor approved the correction. Publish the posting to make it available again.";
			}

			case "returned": {
				return "The Company Auditor returned the correction. Update the posting and request review again.";
			}

			case "taken_down": {
				return "Correct the posting and request Company Auditor review before republication.";
			}

			default: {
				return "";
			}
		}
	});
</script>

<svelte:head>
	<title>{data.posting.title} · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">{data.posting.title}</h1>
				<p class="text-sm text-muted-foreground">
					{data.posting.location} · {data.posting.programCode} · {data.posting.status}
				</p>
			</div>
			<Button href={resolve("company-representative/postings")} variant="outline">
				All postings
			</Button>
		</div>

		{#if form?.ok && form.message}
			<Alert>
				<AlertTitle>Posting action recorded</AlertTitle>
				<AlertDescription>{form.message}</AlertDescription>
			</Alert>
		{:else if form?.error}
			<Alert variant="destructive">
				<AlertTitle>Action not completed</AlertTitle>
				<AlertDescription>{form.error}</AlertDescription>
			</Alert>
		{/if}

		{#if takedownActive}
			<Alert variant="destructive">
				<AlertTitle>Posting takedown: {statusLabel(data.posting.takedownStatus)}</AlertTitle>
				<AlertDescription>
					<p>Category: {categoryLabel(data.posting.takedownCategory)}</p>
					{#if data.posting.takedownExplanation !== null}
						<p>Explanation: {data.posting.takedownExplanation}</p>
					{/if}
					{#if data.posting.takedownReviewNote !== null}
						<p>Auditor note: {data.posting.takedownReviewNote}</p>
					{/if}
					<p>Next step: {nextAction}</p>
				</AlertDescription>
			</Alert>
		{/if}

		{#if canEdit}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Correct posting details</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/save"
						use:enhance={() => {
							savePending = true;

							return async ({ update }) => {
								try {
									await update();
								} finally {
									savePending = false;
								}
							};
						}}
					>
						<PostingFields programs={data.programs} values={data.values} />
						<div class="flex flex-wrap gap-2">
							<Button type="submit" disabled={savePending} aria-busy={savePending}>
								{savePending ? "Saving changes…" : "Save changes"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if canRequestReview}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Request Auditor review</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-3"
						method="POST"
						action="?/requestReview"
						use:enhance={() => {
							reviewPending = true;

							return async ({ update }) => {
								try {
									await update();
								} finally {
									reviewPending = false;
								}
							};
						}}
					>
						<p class="text-sm text-muted-foreground">
							The posting stays hidden until the Company Auditor approves the correction and you publish it.
						</p>
						<div>
							<Button type="submit" disabled={reviewPending} aria-busy={reviewPending}>
								{reviewPending ? "Requesting review…" : "Request Auditor review"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if canPublish}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">
						{data.posting.takedownStatus === "approved"
							? "Republish posting"
							: "Publish posting"}
					</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-3"
						method="POST"
						action="?/publish"
						use:enhance={() => {
							publishPending = true;

							return async ({ update }) => {
								try {
									await update();
								} finally {
									publishPending = false;
								}
							};
						}}
					>
						<p class="text-sm text-muted-foreground">
							{data.posting.takedownStatus === "approved"
								? "Publishing makes the reviewed posting visible to students again."
								: "Ordinary drafts publish directly. Eligibility is rechecked at publication."}
						</p>
						<div>
							<Button type="submit" disabled={publishPending} aria-busy={publishPending}>
								{publishPending
									? "Publishing…"
									: data.posting.takedownStatus === "approved"
										? "Publish corrected posting"
										: "Publish posting"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if canClose}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Close intake</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/close"
						use:enhance={() => {
							closePending = true;

							return async ({ update }) => {
								try {
									await update();
								} finally {
									closePending = false;
								}
							};
						}}
						onsubmit={(event) => {
							if (
								!confirm(
									"Close intake for this posting? Existing applications and placements continue."
								)
							) {
								event.preventDefault();
							}
						}}
					>
						<Field>
							<FieldLabel for="close-reason">Closure reason</FieldLabel>
							<Input
								id="close-reason"
								name="reason"
								required
								minlength={5}
								maxlength={500}
							/>
						</Field>
						<div>
							<Button type="submit" variant="outline" disabled={closePending} aria-busy={closePending}>
								{closePending ? "Closing intake…" : "Close intake"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if !canEdit && !canPublish && !canRequestReview && !canClose}
			<Card>
				<CardContent class="py-6 text-sm text-muted-foreground">
					{#if data.posting.takedownStatus === "pending_review"}
						This posting is waiting for Company Auditor review.
					{:else if data.posting.status === "closed"}
						This posting is closed. Existing applications and confirmed placements remain available.
					{:else}
						No posting action is available.
					{/if}
				</CardContent>
			</Card>
		{/if}
	</div>
</RoleHomeShell>
