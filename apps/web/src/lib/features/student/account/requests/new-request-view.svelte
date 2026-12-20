<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Briefcase02Icon from "@hugeicons/core-free-icons/Briefcase02Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { NewRequestOptions } from "@catalyst-v2/core/requests";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { cn } from "#lib/utils.js";

	import ConcernRequestForm from "./concern-request-form.svelte";
	import CorrectionRequestForm from "./correction-request-form.svelte";
	import PlacementRequestForm from "./placement-request-form.svelte";
	import type { NewRequestType, RequestActionData } from "./types.ts";

	interface Props {
		form: RequestActionData | undefined;
		options: NewRequestOptions;
		selectedType: NewRequestType | null;
	}

	let { form, options, selectedType }: Props = $props();

	const placementAvailable = $derived(
		options.placement !== null && options.placement.eligibleTypes.length > 0
	);

	const correctionAvailable = $derived(options.correction !== null);
	const concernAvailable = $derived(options.concernCompanies.length > 0);

	const cardClass = (selected: boolean) =>
		cn(
			"group flex flex-col gap-2 rounded-xl border p-4 no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
			selected
				? "border-state-info-ink bg-state-info-soft"
				: "border-border bg-card hover:bg-muted/40"
		);
</script>

<div class="flex flex-col gap-6">
	<section aria-label="Request types" class="flex flex-col gap-3">
		<h2 class="text-base font-semibold text-foreground">Choose a request type</h2>
		<div class="grid gap-3 md:grid-cols-2">
			{#if placementAvailable && options.placement}
				<a
					href={resolve(toAppPath("/student/requests/new?type=placement"))}
					aria-current={selectedType === "placement" ? "page" : undefined}
					class={cardClass(selectedType === "placement")}
				>
					<div class="flex items-start gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={Briefcase02Icon} class="size-5" />
						</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold text-foreground">Placement change</p>
							<p
								class={cn(
									"mt-0.5 text-sm",
									selectedType === "placement"
										? "text-foreground/80"
										: "text-muted-foreground"
								)}
							>
								Cancellation, termination, transfer or detail correction for your current
								placement.
							</p>
						</div>
						{#if selectedType === "placement"}
							<HugeiconsIcon
								icon={CheckmarkCircle01Icon}
								class="mt-1 size-5 shrink-0 text-state-info-ink"
								aria-hidden="true"
							/>
						{:else}
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="mt-1 size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						{/if}
					</div>
					<p
						class={cn(
							"text-xs",
							selectedType === "placement"
								? "text-foreground/80"
								: "text-muted-foreground"
						)}
					>
						{options.placement.companyName} · {options.placement.positionTitle}
					</p>
				</a>
			{:else}
				<div
					class="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-4"
					aria-disabled="true"
				>
					<div class="flex items-start gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={Briefcase02Icon} class="size-5" />
						</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold text-foreground">Placement change</p>
							<p class="mt-0.5 text-sm text-muted-foreground">
								Not available for your placement right now.
							</p>
						</div>
					</div>
					<p class="text-xs text-muted-foreground">
						{options.placement?.note ??
							"No current placement is on record. Contact your adviser or the OJT office."}
					</p>
				</div>
			{/if}

			{#if correctionAvailable && options.correction}
				<a
					href={resolve(toAppPath("/student/requests/new?type=correction"))}
					aria-current={selectedType === "correction" ? "page" : undefined}
					class={cardClass(selectedType === "correction")}
				>
					<div class="flex items-start gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={UserCogIcon} class="size-5" />
						</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold text-foreground">Account correction</p>
							<p
								class={cn(
									"mt-0.5 text-sm",
									selectedType === "correction"
										? "text-foreground/80"
										: "text-muted-foreground"
								)}
							>
								Ask Admin to correct protected account fields such as your legal name,
								birthday, gender or account email.
							</p>
						</div>
						{#if selectedType === "correction"}
							<HugeiconsIcon
								icon={CheckmarkCircle01Icon}
								class="mt-1 size-5 shrink-0 text-state-info-ink"
								aria-hidden="true"
							/>
						{:else}
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="mt-1 size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						{/if}
					</div>
				</a>
			{:else}
				<div
					class="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-4"
					aria-disabled="true"
				>
					<div class="flex items-start gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={UserCogIcon} class="size-5" />
						</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold text-foreground">Account correction</p>
							<p class="mt-0.5 text-sm text-muted-foreground">
								Not available because no student record is on file. Contact Admin.
							</p>
						</div>
					</div>
				</div>
			{/if}

			<a
				href={resolve(toAppPath("/student/data-requests"))}
				class={cardClass(false)}
			>
				<div class="flex items-start gap-3">
					<span
						class="grid size-10 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={LockIcon} class="size-5" />
					</span>
					<div class="min-w-0 flex-1">
						<p class="font-semibold text-foreground">Data privacy request</p>
						<p class="mt-0.5 text-sm text-muted-foreground">
							Ask for access, correction, objection, erasure or blocking, portability or
							consent withdrawal in the restricted privacy queue.
						</p>
					</div>
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						class="mt-1 size-4 shrink-0 text-muted-foreground"
						aria-hidden="true"
					/>
				</div>
				<p class="text-xs text-muted-foreground">
					Opened and tracked on the Data privacy requests page.
				</p>
			</a>

			{#if concernAvailable}
				<a
					href={resolve(toAppPath("/student/requests/new?type=concern"))}
					aria-current={selectedType === "concern" ? "page" : undefined}
					class={cardClass(selectedType === "concern")}
				>
					<div class="flex items-start gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={Flag01Icon} class="size-5" />
						</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold text-foreground">Confidential concern</p>
							<p
								class={cn(
									"mt-0.5 text-sm",
									selectedType === "concern"
										? "text-foreground/80"
										: "text-muted-foreground"
								)}
							>
								Report a safety, harassment, task, schedule or misconduct concern about a
								company on your placement record.
							</p>
						</div>
						{#if selectedType === "concern"}
							<HugeiconsIcon
								icon={CheckmarkCircle01Icon}
								class="mt-1 size-5 shrink-0 text-state-info-ink"
								aria-hidden="true"
							/>
						{:else}
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="mt-1 size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						{/if}
					</div>
					<p
						class={cn(
							"text-xs",
							selectedType === "concern"
								? "text-foreground/80"
								: "text-muted-foreground"
						)}
					>
						Only you and authorized school case staff can see the case.
					</p>
				</a>
			{:else}
				<div
					class="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-4"
					aria-disabled="true"
				>
					<div class="flex items-start gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
							aria-hidden="true"
						>
							<HugeiconsIcon icon={Flag01Icon} class="size-5" />
						</span>
						<div class="min-w-0 flex-1">
							<p class="font-semibold text-foreground">Confidential concern</p>
							<p class="mt-0.5 text-sm text-muted-foreground">
								Not available because no placement company is on record.
							</p>
						</div>
					</div>
					<p class="text-xs text-muted-foreground">
						{options.concernBlockedReason ??
							"Contact the OJT office if you need to report a concern."}
					</p>
				</div>
			{/if}
		</div>
	</section>

	{#if selectedType === "placement"}
		{#if options.placement && placementAvailable}
			<Card.Root>
				<Card.Header>
					<Card.Title class="text-base">New placement change request</Card.Title>
					<Card.Description>
						Only request types that apply to your current placement are listed. Your
						adviser reviews the request before any change takes effect.
					</Card.Description>
				</Card.Header>
				<Card.Content>
					<PlacementRequestForm form={form} placement={options.placement} />
				</Card.Content>
			</Card.Root>
		{:else}
			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Placement changes are not available</Alert.Title>
				<Alert.Description class="text-foreground/80">
					{options.placement?.note ??
						"No current placement is on record. Contact your adviser or the OJT office."}
				</Alert.Description>
			</Alert.Root>
		{/if}
	{:else if selectedType === "correction"}
		{#if options.correction}
			<Card.Root>
				<Card.Header>
					<Card.Title class="text-base">New account correction request</Card.Title>
					<Card.Description>
						Change only the protected fields that need a correction. Admin reviews the
						request before your record changes.
					</Card.Description>
				</Card.Header>
				<Card.Content>
					<CorrectionRequestForm correction={options.correction} {form} />
				</Card.Content>
			</Card.Root>
		{:else}
			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Account corrections are not available</Alert.Title>
				<Alert.Description class="text-foreground/80">
					No student record is on file for this account. Contact Admin for help.
				</Alert.Description>
			</Alert.Root>
		{/if}
	{:else if selectedType === "concern"}
		{#if options.concernCompanies.length > 0}
			<Card.Root>
				<Card.Header>
					<Card.Title class="text-base">Report a confidential concern</Card.Title>
					<Card.Description>
						The concern becomes a restricted case visible only to you and authorized
						school case staff.
					</Card.Description>
				</Card.Header>
				<Card.Content>
					<ConcernRequestForm
						companies={options.concernCompanies}
						{form}
						urgentContacts={options.urgentContacts}
					/>
				</Card.Content>
			</Card.Root>
		{:else}
			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Concerns are not available</Alert.Title>
				<Alert.Description class="text-foreground/80">
					{options.concernBlockedReason ??
						"A concern can be submitted when you have a placement company on record. Contact the OJT office."}
				</Alert.Description>
			</Alert.Root>
		{/if}
	{:else if selectedType === "privacy"}
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Data privacy requests</Card.Title>
				<Card.Description>
					Privacy and data requests use the restricted privacy queue on their own page.
					Your privacy requests also appear in your request list.
				</Card.Description>
			</Card.Header>
			<Card.Content>
				<Button href="/student/data-requests" class="min-h-11">
					Open data privacy requests
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						data-icon="inline-end"
						aria-hidden="true"
					/>
				</Button>
			</Card.Content>
		</Card.Root>
	{:else}
		<p class="text-sm text-muted-foreground">
			Choose a request type above to see the matching form.
		</p>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Not available in this portal yet</Card.Title>
			<Card.Description>
				These request types have no supported record in this release. Contact your adviser,
				the OJT office or Admin instead of submitting them here.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<ul class="flex list-disc flex-col gap-2 ps-5 text-sm text-muted-foreground">
				<li>
					<span class="font-medium text-foreground">Temporary hold or pause:</span>
					hold requests are not yet supported by the placement request records. Contact
					your adviser or the OJT office to discuss a hold.
				</li>
				<li>
					<span class="font-medium text-foreground">General OJT inquiry:</span>
					no inquiry record exists yet. Send a message to your adviser from Inbox or
					contact the OJT office.
				</li>
				<li>
					<span class="font-medium text-foreground">Academic exemption or requirement extension:</span>
					no exemption record exists yet. Contact your adviser or Admin.
				</li>
				<li>
					<span class="font-medium text-foreground">Concern withdrawal:</span>
					concerns cannot be withdrawn in this portal yet. Contact the OJT office or your
					adviser.
				</li>
			</ul>
		</Card.Content>
	</Card.Root>

	{#if selectedType === null && !options.placement && !options.correction}
		<FeedbackState
			kind="empty"
			title="No request types are available"
			description="Your account has no placement or student record yet. Contact the OJT office or Admin."
			href="/student/requests"
			actionLabel="Back to requests"
		/>
	{/if}
</div>
