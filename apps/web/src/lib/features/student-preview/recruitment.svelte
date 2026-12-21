<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import BookmarkRemove01Icon from "@hugeicons/core-free-icons/BookmarkRemove01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import File02Icon from "@hugeicons/core-free-icons/File02Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { onMount } from "svelte";

	import { Alert, AlertDescription, AlertTitle } from "#lib/components/ui/alert/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";

	import { listings } from "./internships.js";
	import JobBoard from "./job-board.svelte";

	let { screen, scenario, go, change }: { screen:string; scenario:string; go:(screen:string)=>void; change:(scenario:string)=>void }=$props();

	const STORAGE_KEY = "student-preview.recruitment.saved";

	let savedIds = $state<string[]>([]);
	let selectedId = $state("northline");
	let reviewOpen = $state(false);
	let submittedId = $state<string | null>(null);
	let shareAcknowledged = $state(false);
	let offerReviewOpen = $state(false);
	let approvalPreview = $state(false);
	let wizardStep = $state(0);
	let supervisorName = $state("Mara Villanueva");
	let supervisorRole = $state("Operations lead");
	let supervisorEmail = $state("mara.villanueva@northline.example");
	let documentsConfirmed = $state(false);
	let offerAcknowledged = $state(false);
	let approvalAcknowledged = $state(false);

	const wizardSteps = ["Company", "Internship", "Supervisor", "Documents", "Review"];

	onMount(() => {
		const stored = sessionStorage.getItem(STORAGE_KEY);

		if (stored) {
			const parsed: unknown = JSON.parse(stored);

			if (Array.isArray(parsed)) {
				savedIds = parsed.filter((id): id is string => typeof id === "string");
			}
		}
	});

	const selected = $derived(listings.find((listing) => listing.id === selectedId));
	const savedListings = $derived(listings.filter((listing) => savedIds.includes(listing.id)));

	const placementLocked = $derived(
		scenario === "cleared" || scenario === "active" || scenario === "completed" || scenario === "hold"
	);

	const submittedListing = $derived(listings.find((listing) => listing.id === submittedId));

	const persistSaved = () => {
		sessionStorage.setItem(STORAGE_KEY, JSON.stringify(savedIds));
	};

	const toggleSaved = (id: string) => {
		savedIds = savedIds.includes(id)
			? savedIds.filter((savedId) => savedId !== id)
			: [...savedIds, id];
		persistSaved();
	};

	const selectListing = (id: string) => {
		selectedId = id;
		reviewOpen = false;
	};

	const startReview = () => {
		shareAcknowledged = false;
		reviewOpen = true;
	};

	const submitApplication = () => {
		if (!selected || !shareAcknowledged) {
			return;
		}

		submittedId = selected.id;
		reviewOpen = false;
	};

	const nextStep = () => {
		if (wizardStep < wizardSteps.length - 1) {
			wizardStep += 1;
		}
	};

	const previousStep = () => {
		if (wizardStep > 0) {
			wizardStep -= 1;
		}
	};
</script>

{#if screen === "explore"}
	<JobBoard
		{listings}
		{selectedId}
		{selectListing}
		{savedIds}
		{toggleSaved}
		{go}
	>
		{#snippet actions()}
			{#if selected}
				{#if placementLocked}
					<Alert>
						<HugeiconsIcon icon={InformationCircleIcon} class="size-5" />
						<AlertTitle>New submissions are closed</AlertTitle>
						<AlertDescription>
							Your placement is confirmed or on hold. You can still browse and save internships.
						</AlertDescription>
					</Alert>
				{:else if submittedId === selected.id}
					<div class="rounded-lg border bg-state-info-soft p-5">
						<div class="flex items-start gap-3">
							<HugeiconsIcon icon={CheckmarkCircle01Icon} class="mt-0.5 size-5 text-primary" aria-hidden="true" />
							<div>
								<h3 class="text-sm font-semibold">Application submitted</h3>
								<p class="mt-1 text-sm text-muted-foreground">
									Your application to {selected.company} is recorded. No file was uploaded.
								</p>
							</div>
						</div>
						<div class="mt-4 flex flex-wrap gap-2">
							{#if selected.id === "northline"}
								<Button onclick={() => change("offer")}>Preview offer</Button>
							{/if}
							<Button variant="outline" onclick={() => go("applications")}>
								View applications
							</Button>
						</div>
					</div>
				{:else if reviewOpen}
					<div class="rounded-lg border p-5">
						<h3 class="text-sm font-semibold">Review your application</h3>
						<p class="mt-1 text-sm text-muted-foreground">
							Choose what to share with {selected.company}.
						</p>

						<div class="mt-4 space-y-3">
							<div class="flex items-center gap-3 rounded-lg border bg-card p-3">
								<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-state-info-soft text-state-info-ink">
									<HugeiconsIcon icon={File02Icon} class="size-5" aria-hidden="true" />
								</span>
								<span class="min-w-0 flex-1">
									<span class="block truncate text-sm font-medium">Mika Reyes resume.pdf</span>
									<span class="block text-xs text-muted-foreground">Resume ready to share</span>
								</span>
								<Badge variant="secondary">Ready</Badge>
							</div>

							<div class="flex items-center gap-3 rounded-lg border bg-card p-3">
								<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-state-info-soft text-state-info-ink">
									<HugeiconsIcon icon={File02Icon} class="size-5" aria-hidden="true" />
								</span>
								<span class="min-w-0 flex-1">
									<span class="block truncate text-sm font-medium">Endorsement letter · Attached</span>
									<span class="block text-xs text-muted-foreground">“Ready for supervised practice.” — Ana Cruz, career adviser.</span>
								</span>
								<Badge variant="secondary">Attached</Badge>
							</div>

							<div class="flex items-start gap-3">
								<Checkbox.Root id="recruitment-sharing" bind:checked={shareAcknowledged} class="mt-0.5" />
								<label for="recruitment-sharing" class="text-sm">
									I acknowledge that my resume and endorsement letter are shared with {selected.company}.
								</label>
							</div>
						</div>

						<div class="mt-5 flex flex-wrap gap-2">
							<Button onclick={submitApplication} disabled={!shareAcknowledged}>
								Submit application
							</Button>
							<Button variant="outline" onclick={() => (reviewOpen = false)}>Cancel</Button>
						</div>
					</div>
				{:else}
					<Button class="h-10 px-6" onclick={startReview}>
						Apply now
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
					</Button>
				{/if}
			{/if}
		{/snippet}
	</JobBoard>
{:else if screen === "saved"}
	<div class="mx-auto w-full max-w-5xl px-6 py-8">
		<p class="text-sm text-muted-foreground">
			Bookmarked internships stay here as you move between screens. Remove a bookmark to take it off this list.
		</p>

		<div class="mt-6 rounded-xl border bg-card p-6">
			{#if savedListings.length === 0}
				<div class="py-8 text-center">
					<p class="text-sm font-medium">No saved internships yet</p>
					<p class="mt-1 text-sm text-muted-foreground">Use the bookmark icon on a listing to save it.</p>
					<Button class="mt-4" onclick={() => go("explore")}>Browse internships</Button>
				</div>
			{:else}
				<div class="divide-y">
					{#each savedListings as listing (listing.id)}
						<div class="flex flex-wrap items-center gap-3 py-4 first:pt-0 last:pb-0">
							<span
								class="flex size-10 shrink-0 items-center justify-center rounded-lg text-xs font-semibold"
								style:background-color={listing.tint}
								style:color={listing.ink}
							>
								{listing.initials}
							</span>
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium">{listing.role}</p>
								<p class="truncate text-sm text-muted-foreground">
									{listing.company} · {listing.location}
								</p>
							</div>
							<div class="flex flex-wrap gap-2">
								<Button
									variant="outline"
									size="sm"
									onclick={() => {
										selectListing(listing.id);
										go("explore");
									}}
								>
									View details
								</Button>
								<Button
									variant="ghost"
									size="sm"
									onclick={() => toggleSaved(listing.id)}
									aria-label={`Remove ${listing.role} from saved`}
								>
									<HugeiconsIcon icon={BookmarkRemove01Icon} class="size-4" />
									Remove
								</Button>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</div>
{:else if screen === "applications"}
	<div class="mx-auto w-full max-w-5xl px-6 py-8">
		<p class="text-sm text-muted-foreground">
			Track your application and any offer that follows.
		</p>

		<div class="mt-6 rounded-xl border bg-card p-6">
			{#if scenario === "offer"}
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="flex min-w-0 items-start gap-3">
						<span class="flex size-11 shrink-0 items-center justify-center rounded-lg bg-state-info-soft text-sm font-semibold text-state-info-ink">NS</span>
						<div class="min-w-0">
							<h2 class="text-xl font-semibold">Web development intern</h2>
							<p class="text-sm text-muted-foreground">Northline Studio · Quezon City · Onsite</p>
						</div>
					</div>
					<Badge variant="secondary">Offer received</Badge>
				</div>

				<Separator class="my-5" />

				{#if offerReviewOpen}
					<Alert>
						<HugeiconsIcon icon={InformationCircleIcon} class="size-5" />
						<AlertTitle>Read before you accept</AlertTitle>
						<AlertDescription>
							Confirming closes other applications, releases pending offers and ends any competing external request. Wait for adviser clearance before starting work.
						</AlertDescription>
					</Alert>
					<div class="mt-4 flex items-start gap-3">
						<Checkbox.Root id="offer-acknowledgment" bind:checked={offerAcknowledged} class="mt-0.5" />
						<label for="offer-acknowledgment" class="text-sm">
							I understand that my other applications and offers will close.
						</label>
					</div>
					<div class="mt-4 flex flex-wrap gap-2">
						<Button onclick={() => change("returned")} disabled={!offerAcknowledged}>Accept and confirm</Button>
						<Button variant="outline" onclick={() => change("new")}>Decline offer</Button>
						<Button variant="ghost" onclick={() => (offerReviewOpen = false)}>Back</Button>
					</div>
				{:else}
					<div class="rounded-lg border p-4">
						<h3 class="text-sm font-semibold">Offer details</h3>
						<p class="mt-2 text-sm text-muted-foreground">
							Northline Studio offered the Web development intern role. Review the terms before you decide.
						</p>
						<dl class="mt-3 grid gap-3 sm:grid-cols-2">
							<div>
								<dt class="text-xs text-muted-foreground">Location</dt>
								<dd class="text-sm font-medium">Quezon City</dd>
							</div>
							<div>
								<dt class="text-xs text-muted-foreground">Schedule</dt>
								<dd class="text-sm font-medium">Monday to Friday, 8:00 AM to 5:00 PM</dd>
							</div>
							<div class="sm:col-span-2">
								<dt class="text-xs text-muted-foreground">Respond by</dt>
								<dd class="text-sm font-medium">5 January 2027 at 5 PM PHT</dd>
							</div>
						</dl>
					</div>
					<div class="mt-4 flex flex-wrap gap-2">
						<Button onclick={() => { offerAcknowledged = false; offerReviewOpen = true; }}>Review offer</Button>
						<Button variant="outline" onclick={() => go("explore")}>Browse internships</Button>
					</div>
				{/if}
			{:else if scenario === "external"}
				<div class="py-8 text-center">
					<p class="text-sm font-medium">External placement in adviser review</p>
					<p class="mt-1 text-sm text-muted-foreground">Your documents are with the adviser. No other submission is needed.</p>
					<Button class="mt-4" onclick={() => go("external")}>View external placement</Button>
				</div>
			{:else if submittedListing}
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div>
						<h2 class="text-xl font-semibold">{submittedListing.role}</h2>
						<p class="text-sm text-muted-foreground">{submittedListing.company} · {submittedListing.location}</p>
					</div>
					<Badge variant="secondary">Application submitted</Badge>
				</div>
				<Separator class="my-5" />
				<div class="flex flex-wrap gap-2">
					<Button variant="outline" onclick={() => go("explore")}>View internship</Button>
					<Button variant="ghost" onclick={() => go("saved")}>View saved</Button>
				</div>
			{:else if placementLocked}
				<Alert>
					<HugeiconsIcon icon={InformationCircleIcon} class="size-5" />
					<AlertTitle>No applications to manage</AlertTitle>
					<AlertDescription>New submissions are closed while your placement is confirmed or on hold.</AlertDescription>
				</Alert>
				<Button class="mt-4" variant="outline" onclick={() => go("explore")}>Browse internships</Button>
			{:else}
				<div class="py-8 text-center">
					<p class="text-sm font-medium">No applications yet</p>
					<p class="mt-1 text-sm text-muted-foreground">Review a listing and submit an application to see it here.</p>
					<Button class="mt-4" onclick={() => go("explore")}>Explore internships</Button>
				</div>
			{/if}
		</div>
	</div>
{:else if screen === "external"}
	<div class="mx-auto w-full max-w-5xl px-6 py-8">
		<div class="rounded-xl border bg-card p-6">
			{#if scenario === "external"}
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div>
						<h2 class="text-xl font-semibold">Adviser review</h2>
						<p class="mt-1 text-sm text-muted-foreground">
							Your external placement at Northline Studio is with the adviser.
						</p>
					</div>
					<Badge variant="secondary">Under review</Badge>
				</div>

				<Separator class="my-5" />

				<div class="rounded-lg border p-4">
					<h3 class="text-sm font-semibold">Adviser note</h3>
					<p class="mt-2 text-sm text-muted-foreground">
						“The placement details and acceptance file are in order. I will record the approval after your preview.”
					</p>
				</div>

				<div class="mt-4 flex items-center gap-3 rounded-lg border p-3">
					<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-state-info-soft text-state-info-ink">
						<HugeiconsIcon icon={File02Icon} class="size-5" aria-hidden="true" />
					</span>
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-medium">northline_acceptance.pdf</p>
						<p class="text-xs text-muted-foreground">Acceptance file, already attached</p>
					</div>
					<Badge variant="secondary">Attached</Badge>
				</div>

				<div class="mt-6">
					{#if approvalPreview}
						<Alert>
							<HugeiconsIcon icon={CheckmarkCircle01Icon} class="size-5" />
							<AlertTitle>Approval preview</AlertTitle>
							<AlertDescription>
								Confirming closes other applications, releases pending offers and ends any competing external request. Wait for adviser clearance before starting work.
							</AlertDescription>
						</Alert>
						<div class="mt-4 flex items-start gap-3">
							<Checkbox.Root id="approval-acknowledgment" bind:checked={approvalAcknowledged} class="mt-0.5" />
							<label for="approval-acknowledgment" class="text-sm">
								I understand that my other applications and offers will close.
							</label>
						</div>
						<div class="mt-4 flex flex-wrap gap-2">
							<Button onclick={() => change("returned")} disabled={!approvalAcknowledged}>Confirm placement</Button>
							<Button variant="ghost" onclick={() => (approvalPreview = false)}>Back</Button>
						</div>
					{:else}
						<div class="flex flex-wrap gap-2">
							<Button onclick={() => { approvalAcknowledged = false; approvalPreview = true; }}>Preview approval</Button>
							<Button variant="outline" onclick={() => go("applications")}>View applications</Button>
						</div>
					{/if}
				</div>
			{:else if placementLocked}
				<Alert>
					<HugeiconsIcon icon={InformationCircleIcon} class="size-5" />
					<AlertTitle>New submissions are closed</AlertTitle>
					<AlertDescription>
						Your placement is confirmed or on hold. You can still browse and save internships.
					</AlertDescription>
				</Alert>
				<Button class="mt-4" variant="outline" onclick={() => go("explore")}>Browse internships</Button>
			{:else}
				<p class="text-sm text-muted-foreground">
					Record an external placement. Fields are prefilled with sample details.
				</p>

				<div class="mt-5 flex flex-wrap gap-2">
					{#each wizardSteps as step, index (step)}
						<Badge variant={wizardStep === index ? "default" : "outline"}>
							{index + 1}. {step}
						</Badge>
					{/each}
				</div>

				<Separator class="my-5" />

				<div class="min-h-56">
					{#if wizardStep === 0}
						<h3 class="text-sm font-semibold">Company</h3>
						<dl class="mt-3 grid gap-3 sm:grid-cols-2">
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Name</dt>
								<dd class="text-sm font-medium">Northline Studio</dd>
							</div>
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Address</dt>
								<dd class="text-sm font-medium">Quezon City</dd>
							</div>
						</dl>
					{:else if wizardStep === 1}
						<h3 class="text-sm font-semibold">Internship</h3>
						<dl class="mt-3 grid gap-3 sm:grid-cols-2">
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Role</dt>
								<dd class="text-sm font-medium">Web development intern</dd>
							</div>
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Schedule</dt>
								<dd class="text-sm font-medium">Monday to Friday, 8:00 AM to 5:00 PM</dd>
							</div>
						</dl>
					{:else if wizardStep === 2}
						<h3 class="text-sm font-semibold">Supervisor</h3>
						<div class="mt-3 grid gap-4 sm:grid-cols-2">
							<div class="space-y-2">
								<label for="external-supervisor" class="text-xs text-muted-foreground">Name</label>
								<Input id="external-supervisor" bind:value={supervisorName} />
							</div>
							<div class="space-y-2">
								<label for="external-supervisor-role" class="text-xs text-muted-foreground">Role</label>
								<Input id="external-supervisor-role" bind:value={supervisorRole} />
							</div>
							<div class="space-y-2 sm:col-span-2">
								<label for="external-supervisor-email" class="text-xs text-muted-foreground">Email</label>
								<Input id="external-supervisor-email" type="email" bind:value={supervisorEmail} />
							</div>
						</div>
					{:else if wizardStep === 3}
						<h3 class="text-sm font-semibold">Documents</h3>
						<div class="mt-3 flex items-center gap-3 rounded-lg border p-3">
							<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-state-info-soft text-state-info-ink">
								<HugeiconsIcon icon={File02Icon} class="size-5" aria-hidden="true" />
							</span>
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium">northline_acceptance.pdf</p>
								<p class="text-xs text-muted-foreground">Acceptance file, no upload needed</p>
							</div>
							<Badge variant="secondary">Ready</Badge>
						</div>
						<div class="mt-4 flex items-start gap-3">
							<Checkbox.Root id="external-documents" bind:checked={documentsConfirmed} class="mt-0.5" />
							<label for="external-documents" class="text-sm">
								I confirm the acceptance file is attached.
							</label>
						</div>
					{:else}
						<h3 class="text-sm font-semibold">Review</h3>
						<dl class="mt-3 grid gap-3 sm:grid-cols-2">
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Company</dt>
								<dd class="text-sm font-medium">Northline Studio</dd>
							</div>
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Internship</dt>
								<dd class="text-sm font-medium">Web development intern</dd>
							</div>
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Supervisor</dt>
								<dd class="text-sm font-medium">{supervisorName}, {supervisorRole}</dd>
								<dd class="text-xs text-muted-foreground">{supervisorEmail}</dd>
							</div>
							<div class="rounded-lg border p-3">
								<dt class="text-xs text-muted-foreground">Document</dt>
								<dd class="text-sm font-medium">northline_acceptance.pdf</dd>
								<dd class="text-xs text-muted-foreground">{documentsConfirmed ? "Confirmed" : "Not confirmed"}</dd>
							</div>
						</dl>
					{/if}
				</div>

				<Separator class="my-5" />

				<div class="flex flex-wrap items-center gap-2">
					<Button variant="outline" onclick={previousStep} disabled={wizardStep === 0}>
						<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" />
						Back
					</Button>
					{#if wizardStep === wizardSteps.length - 1}
						<Button
							onclick={() => change("external")}
							disabled={!documentsConfirmed}
						>
							Submit external placement
						</Button>
					{:else}
						<Button onclick={nextStep}>
							Next
							<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
						</Button>
					{/if}
					<Button variant="ghost" onclick={() => go("explore")}>Cancel</Button>
				</div>
			{/if}
		</div>
	</div>
{/if}
