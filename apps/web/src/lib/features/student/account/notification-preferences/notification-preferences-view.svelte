<script lang="ts">
	import BellIcon from "@hugeicons/core-free-icons/BellIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import type { StatusTone } from "#lib/components/shared/types.ts";

	import type {
		NotificationEmailPolicy,
		NotificationPreferencesView,
	} from "./types.ts";

	interface Props {
		view: NotificationPreferencesView;
	}

	let { view }: Props = $props();

	const policyLabels: Record<NotificationEmailPolicy, string> = {
		configurable: "Configurable by school",
		required: "Required email",
		school: "School policy",
	};

	const policyTones: Record<NotificationEmailPolicy, StatusTone> = {
		configurable: "neutral",
		required: "attention",
		school: "neutral",
	};
</script>

<div class="flex flex-col gap-6">
	<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Per-category email settings are not yet configurable</Alert.Title>
		<Alert.Description class="text-foreground/80">
			Catalyst stores no per-student notification preferences in this release. Every category
			below is read-only and no control on this page would save a change. Admin manages
			institution-wide notification policy. Ask Admin if your school policy needs to change.
		</Alert.Description>
	</Alert.Root>

	<Card.Root>
		<Card.Header>
			<div class="flex items-start gap-3">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
					aria-hidden="true"
				>
					<HugeiconsIcon icon={BellIcon} class="size-4" />
				</span>
				<div class="min-w-0">
					<Card.Title class="text-base">How delivery works</Card.Title>
					<Card.Description>
						The school policy that applies to in-app notices and email for every student.
					</Card.Description>
				</div>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-3">
			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						In-app notifications
					</dt>
					<dd class="mt-1 text-sm">{view.inAppRule}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Essential communications
					</dt>
					<dd class="mt-1 text-sm">{view.essentialRule}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Optional email events
					</dt>
					<dd class="mt-1 text-sm">{view.optionalRule}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Conversation replies
					</dt>
					<dd class="mt-1 text-sm">{view.conversationRule}</dd>
				</div>
			</dl>
			<div class="flex flex-wrap gap-2 border-t border-border pt-4">
				<Button href="/student/notifications" variant="outline" class="min-h-11">
					Open notifications
				</Button>
				<Button href="/privacy" variant="outline" class="min-h-11">
					Read privacy statement
				</Button>
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Notification categories</Card.Title>
			<Card.Description>
				The same categories appear in activity, notifications and preferences. All categories
				are read-only in this release.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<ul class="flex flex-col divide-y divide-border">
				{#each view.categories as category (category.key)}
					<li class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
						<div class="min-w-0">
							<h3 class="text-sm font-semibold text-foreground">{category.label}</h3>
							<p class="mt-1 text-sm text-muted-foreground">{category.detail}</p>
						</div>
						<StatusBadge
							label={policyLabels[category.emailPolicy]}
							tone={policyTones[category.emailPolicy]}
						/>
					</li>
				{/each}
			</ul>
		</Card.Content>
	</Card.Root>
</div>
