<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";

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
		FieldDescription,
		FieldLabel,
	} from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let takeDownPending = $state(false);
	let reviewPending = $state(false);
	let selectedCategory = $state("");
	let reviewDecision = $state<"approve" | "return">("approve");

	const reviewDecisions = [
		{ label: "Approve for republication", value: "approve" },
		{ label: "Return for correction", value: "return" },
	];

	const activeTakedown = $derived(
		data.posting.takedownStatus !== null &&
			data.posting.takedownStatus !== "cleared"
	);

	const canTakeDown = $derived(
		data.posting.status === "published" &&
			(data.posting.takedownStatus === null ||
				data.posting.takedownStatus === "cleared")
	);

	const categoryLabel = (category: string | null) =>
		category === null
			? "Not recorded"
			: (data.categories.find((item) => item.value === category)?.label ??
				category);

	const statusLabel = (status: string | null) =>
		status === null
			? ""
			: (data.statuses.find((item) => item.value === status)?.label ??
				status);
</script>

<svelte:head>
	<title>Review posting · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">{data.posting.title}</h1>
				<p class="text-sm text-muted-foreground">
					{data.posting.companyName} · {data.posting.location}
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<Button href={resolve("auditor/postings")} variant="outline">
					All postings
				</Button>
				<Button href={resolve("auditor")} variant="outline">
					Back to home
				</Button>
			</div>
		</div>

		{#if form?.ok && form.message}
			<Alert>
				<AlertTitle>Saved</AlertTitle>
				<AlertDescription>{form.message}</AlertDescription>
			</Alert>
		{:else if form?.error}
			<Alert variant="destructive">
				<AlertTitle>Action not completed</AlertTitle>
				<AlertDescription>{form.error}</AlertDescription>
			</Alert>
		{/if}

		<Card>
			<CardHeader>
				<h2 class="text-lg leading-6 font-semibold">Posting details</h2>
			</CardHeader>
			<CardContent>
				<dl class="grid gap-2 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-muted-foreground">Status</dt>
						<dd class="font-medium">{data.posting.status}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Deadline</dt>
						<dd class="font-medium">{data.posting.applicationDeadline.slice(0, 10)}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Slots</dt>
						<dd class="font-medium">{data.posting.slots}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Applications</dt>
						<dd class="font-medium">{data.posting.applicationCount}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Description</dt>
						<dd class="mt-1 whitespace-pre-wrap">{data.posting.description}</dd>
					</div>
				</dl>
			</CardContent>
		</Card>

		{#if activeTakedown}
			<Alert variant="destructive">
				<AlertTitle>Posting takedown: {statusLabel(data.posting.takedownStatus)}</AlertTitle>
				<AlertDescription>
					<p>Category: {categoryLabel(data.posting.takedownCategory)}</p>
					<p>Explanation: {data.posting.takedownExplanation}</p>
					{#if data.posting.takedownReviewNote !== null}
						<p>Review note: {data.posting.takedownReviewNote}</p>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}

		{#if canTakeDown}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Take down this posting</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/takeDown"
						use:enhance={() => {
							takeDownPending = true;

							return async ({ update }) => {
								try {
									await update();
								} finally {
									takeDownPending = false;
								}
							};
						}}
					>
						<Field>
							<FieldLabel for="takedown-category">Category</FieldLabel>
							<Select.Root
								type="single"
								name="category"
								bind:value={selectedCategory}
								items={data.categories}
							>
								<Select.Trigger id="takedown-category" class="h-9 w-full justify-between">
									<Select.Value placeholder="Choose a category" />
								</Select.Trigger>
								<Select.Content>
									<Select.Group>
										{#each data.categories as category (category.value)}
											<Select.Item
												value={category.value}
												label={category.label}
											>
												{category.label}
											</Select.Item>
										{/each}
									</Select.Group>
								</Select.Content>
							</Select.Root>
						</Field>
						<Field>
							<FieldLabel for="takedown-explanation">Written explanation</FieldLabel>
							<Textarea
								id="takedown-explanation"
								name="explanation"
								required
								minlength={5}
								maxlength={2000}
								rows={3}
							/>
							<FieldDescription>
								The representative receives this explanation and the category. The student receives a generic notice without either.
							</FieldDescription>
						</Field>
						<div>
							<Button type="submit" variant="destructive" disabled={takeDownPending} aria-busy={takeDownPending}>
								{takeDownPending ? "Taking down…" : "Take down posting"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if data.posting.takedownStatus === "pending_review"}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Review corrected posting</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/review"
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
						<Field>
							<FieldLabel for="review-decision">Decision</FieldLabel>
							<Select.Root
								type="single"
								name="decision"
								bind:value={reviewDecision}
								items={reviewDecisions}
							>
								<Select.Trigger id="review-decision" class="h-9 w-full justify-between">
									<Select.Value placeholder="Choose a decision" />
								</Select.Trigger>
								<Select.Content>
									<Select.Group>
										{#each reviewDecisions as option (option.value)}
											<Select.Item value={option.value} label={option.label}>
												{option.label}
											</Select.Item>
										{/each}
									</Select.Group>
								</Select.Content>
							</Select.Root>
						</Field>
						<Field>
							<FieldLabel for="review-note">Review note (optional)</FieldLabel>
							<Textarea
								id="review-note"
								name="note"
								maxlength={2000}
								rows={3}
							/>
						</Field>
						<div>
							<Button type="submit" disabled={reviewPending} aria-busy={reviewPending}>
								{reviewPending ? "Recording review…" : "Record review"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}
	</div>
</RoleHomeShell>
