<script lang="ts">
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import { resolve } from "$app/paths";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { toast } from "svelte-sonner";

	import {
		Alert,
		AlertDescription,
		AlertTitle,
	} from "#lib/components/ui/alert/index.js";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import {
		Field,
		FieldDescription,
		FieldLabel,
	} from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import {
		optionLabel,
		postingCapabilities,
		postingStatusText,
		postingTakedownDisplayed,
	} from "#lib/features/company/postings/presentation.ts";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let pendingAction = $state("");
	let selectedCategory = $state("");
	let reviewDecision = $state<"approve" | "return">("approve");
	let takeDownOpen = $state(false);
	let toasted = $state("");

	const posting = $derived(data.posting);
	const capabilities = $derived(postingCapabilities(posting));

	const reviewDecisions = [
		{ label: "Approve for republication", value: "approve" },
		{ label: "Return for correction", value: "return" },
	];

	const activeTakedown = $derived(
		postingTakedownDisplayed(posting.takedownStatus)
	);

	const categoryLabel = $derived(
		optionLabel(data.categories, posting.takedownCategory)
	);

	const statusLabel = $derived(
		optionLabel(data.statuses, posting.takedownStatus, "")
	);

	$effect(() => {
		if (
			form?.ok &&
			"message" in form &&
			form.message &&
			form.message.length > 0 &&
			toasted !== form.message
		) {
			toasted = form.message;
			toast.success(form.message);
		}
	});

	const runAction: (name: string) => SubmitFunction =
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
	<title>Review posting · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">{posting.title}</h1>
				<p class="text-sm text-muted-foreground">
					{posting.companyName} · {posting.location}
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

		{#if form && "error" in form && form.error}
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

		<Card>
			<CardHeader>
				<h2 class="text-lg leading-6 font-semibold">Posting details</h2>
			</CardHeader>
			<CardContent>
				<dl class="grid gap-2 text-sm sm:grid-cols-2">
					<div>
						<dt class="text-muted-foreground">Status</dt>
						<dd class="font-medium">{postingStatusText(posting.status)}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Deadline</dt>
						<dd class="font-medium">{posting.applicationDeadline.slice(0, 10)}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Slots</dt>
						<dd class="font-medium">{posting.slots}</dd>
					</div>
					<div>
						<dt class="text-muted-foreground">Applications</dt>
						<dd class="font-medium">{posting.applicationCount}</dd>
					</div>
					<div class="sm:col-span-2">
						<dt class="text-muted-foreground">Description</dt>
						<dd class="mt-1 whitespace-pre-wrap">{posting.description}</dd>
					</div>
				</dl>
			</CardContent>
		</Card>

		{#if activeTakedown}
			<Alert variant="destructive">
				<AlertTitle>Posting takedown: {statusLabel}</AlertTitle>
				<AlertDescription>
					<p>Category: {categoryLabel}</p>
					<p>Explanation: {posting.takedownExplanation}</p>
					{#if posting.takedownReviewNote !== null}
						<p>Review note: {posting.takedownReviewNote}</p>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}

		{#if capabilities.canTakeDown}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Take down this posting</h2>
				</CardHeader>
				<CardContent>
					<Dialog.Root bind:open={takeDownOpen}>
						<Dialog.Trigger class={buttonVariants({ variant: "destructive" })}>
							Take down posting
						</Dialog.Trigger>
						<Dialog.Content class="w-full max-w-lg rounded-xl border border-border bg-card p-5">
							<Dialog.Title class="text-base font-semibold">Take down this posting?</Dialog.Title>
							<Dialog.Description class="mt-1 text-sm text-muted-foreground">
								The posting is hidden. New applications and offers stop, pending offer acceptance is blocked, and upcoming interviews are cancelled. The student receives a generic notice without the category or explanation.
							</Dialog.Description>
							<form
								class="mt-4 grid gap-4"
								method="POST"
								action="?/takeDown"
								use:enhance={() => {
									pendingAction = "takeDown";

									return async ({ update }) => {
										const outcome = await settle(() => update({ reset: false }));
										pendingAction = "";

										if (outcome.ok) {
											takeDownOpen = false;
										} else {
											toast.error("The posting could not be taken down.");
										}
									};
								}}
							>
								<Field>
									<FieldLabel for="takedown-category">Category</FieldLabel>
									<Select.Root
										type="single"
										name="category"
										required
										bind:value={selectedCategory}
										items={data.categories}
									>
										<Select.Trigger id="takedown-category" class="h-9 w-full justify-between">
											<Select.Value placeholder="Choose a category" />
										</Select.Trigger>
										<Select.Content>
											<Select.Group>
												{#each data.categories as category (category.value)}
													<Select.Item value={category.value} label={category.label}>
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
										The representative receives this explanation and the category.
									</FieldDescription>
								</Field>
								<div class="flex flex-wrap justify-end gap-2">
									<Dialog.Close>
										<Button type="button" variant="outline">Cancel</Button>
									</Dialog.Close>
									<Button
										type="submit"
										variant="destructive"
										disabled={pendingAction !== ""}
										aria-busy={pendingAction === "takeDown"}
									>
										{pendingAction === "takeDown" ? "Taking down…" : "Take down posting"}
									</Button>
								</div>
							</form>
						</Dialog.Content>
					</Dialog.Root>
				</CardContent>
			</Card>
		{/if}

		{#if posting.takedownStatus === "pending_review"}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Review corrected posting</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/review"
						use:enhance={runAction("review")}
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
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "review"}
							>
								{pendingAction === "review" ? "Recording review…" : "Record review"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}
	</div>
</RoleHomeShell>
