<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import CorrectionForm from "#lib/features/student/account/profile/correction-form.svelte";
	import CorrectionList from "#lib/features/student/account/profile/correction-list.svelte";
	import type { ProfileActionData } from "#lib/features/student/account/profile/types.ts";
	import { studentStatusLabel } from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	interface Props {
		form: ProfileActionData | undefined;
		profile: StudentProfileView;
	}

	let { form, profile }: Props = $props();

	let finishBusy = $state(false);

	const finishForm = $derived(form?.intent === "finish" ? form : undefined);
	const finishError = $derived(finishForm?.error);
	const finishFieldErrors = $derived(finishForm?.fieldErrors ?? {});

	const pendingCorrections = $derived(
		profile.corrections.filter(
			(row) => row.status === "pending" || row.status === "under_review"
		)
	);

	const selectedSkillNames = $derived(
		profile.selectedSkills.map((skill) => skill.name).join(", ")
	);
</script>

<div class="flex flex-col gap-6">
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Review and finish</Card.Title>
			<Card.Description>
				Check your school details, personal information and preferences. You can finish with
				optional fields empty. Request a correction now and continue onboarding.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-5">
			{#if finishError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Onboarding not finished</Alert.Title>
					<Alert.Description>
						<p>{finishError}</p>
						{#if finishFieldErrors["phoneNumber"]}
							<Button href="/student/onboarding?step=personal" variant="outline" size="sm" class="mt-2">
								Go to Personal information
							</Button>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			<div class="grid gap-4 sm:grid-cols-2">
				<div class="rounded-lg border border-border px-3 py-3">
					<h3 class="text-sm font-semibold">School details</h3>
					<dl class="mt-2 flex flex-col gap-1.5 text-sm">
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Institution</dt>
							<dd class="text-right">{profile.institutionName ?? "Not set"}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Program</dt>
							<dd class="text-right">{profile.programName ?? "Not set"}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Year level and section</dt>
							<dd class="text-right">
								{profile.yearLevel ?? "Not set"} · {profile.sectionName ?? "Not assigned"}
							</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Term and status</dt>
							<dd class="text-right">
								{profile.termName ?? "Not set"} · {profile.enrollmentStatus
									? studentStatusLabel(profile.enrollmentStatus)
									: "Not set"}
							</dd>
						</div>
					</dl>
				</div>

				<div class="rounded-lg border border-border px-3 py-3">
					<h3 class="text-sm font-semibold">Personal information</h3>
					<dl class="mt-2 flex flex-col gap-1.5 text-sm">
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Legal name</dt>
							<dd class="text-right">{profile.legalName}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Account email</dt>
							<dd class="min-w-0 text-right break-all">{profile.accountEmail}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Birthday</dt>
							<dd class="text-right">{profile.birthday ?? "Not set"}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Sex</dt>
							<dd class="text-right">{profile.sex ?? "Not set"}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Phone number</dt>
							<dd class="text-right">{profile.phoneNumber ?? "Not set"}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Address (optional)</dt>
							<dd class="text-right">{profile.address ?? "Not set"}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Postal code (optional)</dt>
							<dd class="text-right">{profile.postalCode ?? "Not set"}</dd>
						</div>
					</dl>
				</div>

				<div class="rounded-lg border border-border px-3 py-3">
					<h3 class="text-sm font-semibold">Internship preferences</h3>
					<dl class="mt-2 flex flex-col gap-1.5 text-sm">
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Skills (optional)</dt>
							<dd class="text-right">
								{selectedSkillNames.length === 0 ? "Not set" : selectedSkillNames}
							</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2">
							<dt class="text-muted-foreground">Preferred locations (optional)</dt>
							<dd class="text-right">{profile.preferredLocations ?? "Not set"}</dd>
						</div>
					</dl>
				</div>

				<div class="rounded-lg border border-border px-3 py-3">
					<h3 class="text-sm font-semibold">Readiness</h3>
					<ul class="mt-2 flex flex-col gap-2">
						{#each profile.readiness.prerequisites as item (item.key)}
							<li class="flex items-start justify-between gap-2 text-sm">
								<span>
									<span class="font-medium">{item.label}</span>
									<span class="block text-xs text-muted-foreground">{item.detail}</span>
								</span>
								<StatusBadge
									label={item.state === "complete" ? "On file" : "Missing"}
									tone={item.state === "complete" ? "success" : "danger"}
								/>
							</li>
						{/each}
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						{profile.readiness.optionalComplete} of {profile.readiness.optionalTotal} optional
						improvements added. Optional items do not block onboarding or browsing.
					</p>
				</div>
			</div>

			<form
				novalidate
				method="POST"
				action="?step=review&/finish"
				class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
				use:enhance={() => {
					finishBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						finishBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<Button href="/student/onboarding?step=preferences" variant="outline" class="min-h-11">
					<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
					Back to preferences
				</Button>
				<Button type="submit" class="min-h-11" disabled={finishBusy} aria-busy={finishBusy}>
					{#if finishBusy}
						<Spinner data-icon="inline-start" />
						Finishing onboarding…
					{:else}
						<HugeiconsIcon icon={CheckmarkCircle01Icon} data-icon="inline-start" aria-hidden="true" />
						Finish onboarding
					{/if}
				</Button>
			</form>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Request a correction</Card.Title>
			<Card.Description>
				Request a correction to protected school details, legal name or account email. You
				can continue onboarding while Admin reviews.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-5">
			<CorrectionForm
				action="?step=review&/requestCorrection"
				{form}
				{profile}
			/>

			<div class="border-t border-border pt-4">
				<h3 class="text-sm font-semibold">Pending correction requests</h3>
				<p class="mt-1 mb-3 text-sm text-muted-foreground">
					Current values stay in effect until Admin approves a request.
				</p>
				<CorrectionList corrections={pendingCorrections} />
			</div>
		</Card.Content>
	</Card.Root>

	<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Ready to finish</Alert.Title>
		<Alert.Description class="text-foreground/80">
			Finishing opens your student home. You can always return to this welcome flow from My
			profile to review details or request a correction.
		</Alert.Description>
	</Alert.Root>
</div>
