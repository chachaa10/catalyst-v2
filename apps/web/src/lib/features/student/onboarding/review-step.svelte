<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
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

	const missingPrerequisites = $derived(
		profile.readiness.prerequisites.filter((item) => item.state !== "complete")
	);

	const changeRequestActive = $derived(
		form?.intent === "correction" ? form : undefined
	);

	let changeRequestOpen = $state(false);

	$effect(() => {
		if (changeRequestActive !== undefined) {
			changeRequestOpen = true;
		}
	});
</script>

<div class="flex flex-col gap-4">
	<section
		class="rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6"
		aria-labelledby="step-title"
	>
		<div class="flex flex-col gap-4">
			<div class="flex flex-col gap-1">
				<h2 id="step-title" class="text-lg font-semibold">Review and finish</h2>
				<p class="text-sm text-muted-foreground">
					Check your details. You can change any answer before you finish.
				</p>
			</div>

			{#if finishError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Onboarding not finished</Alert.Title>
					<Alert.Description>
						<p>{finishError}</p>
						{#if finishFieldErrors["phoneNumber"] || finishFieldErrors["birthday"] || finishFieldErrors["sex"]}
							<Button
								href="/student/onboarding?step=personal"
								variant="outline"
								size="sm"
								class="mt-2"
							>
								Go to Personal information
							</Button>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if missingPrerequisites.length > 0}
				<div
					class="rounded-lg border border-state-warning-ink/30 bg-state-warning-soft px-3 py-2.5 text-sm text-foreground"
				>
					<p class="font-medium">Still needed before you finish</p>
					<ul class="mt-1 list-disc ps-4">
						{#each missingPrerequisites as item (item.key)}
							<li>{item.label}: {item.detail}</li>
						{/each}
					</ul>
				</div>
			{/if}

			<div class="border-t border-border pt-4">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-sm font-semibold">School details</h3>
					<Button
						href="/student/onboarding?step=school"
						variant="ghost"
						size="sm"
						class="min-h-11"
						aria-label="Edit school details"
					>
						<HugeiconsIcon
							icon={PencilEdit01Icon}
							data-icon="inline-start"
							aria-hidden="true"
						/>
						Edit
					</Button>
				</div>
				<dl class="mt-1 grid gap-1.5 text-sm sm:grid-cols-2">
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Institution</dt>
						<dd class="font-medium text-foreground">
							{profile.institutionName ?? "Not set"}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Program</dt>
						<dd class="font-medium text-foreground">
							{profile.programName ?? "Not set"}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Year level</dt>
						<dd class="font-medium text-foreground">
							{profile.yearLevel === null ? "Not set" : `Year ${profile.yearLevel}`}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Section</dt>
						<dd class="font-medium text-foreground">
							{profile.sectionName ?? "Not assigned"}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5 sm:col-span-2">
						<dt class="text-muted-foreground">Enrollment term</dt>
						<dd class="font-medium text-foreground">
							{profile.termName ?? "Not set"}
							{#if profile.enrollmentStatus}
								<span class="text-muted-foreground">
									· {studentStatusLabel(profile.enrollmentStatus)}
								</span>
							{/if}
						</dd>
					</div>
				</dl>
			</div>

			<div class="border-t border-border pt-4">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-sm font-semibold">Personal information</h3>
					<Button
						href="/student/onboarding?step=personal"
						variant="ghost"
						size="sm"
						class="min-h-11"
						aria-label="Edit personal information"
					>
						<HugeiconsIcon
							icon={PencilEdit01Icon}
							data-icon="inline-start"
							aria-hidden="true"
						/>
						Edit
					</Button>
				</div>
				<dl class="mt-1 grid gap-1.5 text-sm sm:grid-cols-2">
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Legal name</dt>
						<dd class="font-medium text-foreground">{profile.legalName}</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Account email</dt>
						<dd class="min-w-0 font-medium break-all text-foreground">
							{profile.accountEmail}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Birthday</dt>
						<dd class="font-medium text-foreground tabular-nums">
							{profile.birthday ?? "Not set"}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Sex</dt>
						<dd class="font-medium text-foreground">{profile.sex ?? "Not set"}</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Phone number</dt>
						<dd class="font-medium text-foreground tabular-nums">
							{profile.phoneNumber ?? "Not set"}
						</dd>
					</div>
					<div class="flex flex-wrap gap-x-1.5">
						<dt class="text-muted-foreground">Postal code</dt>
						<dd class="font-medium text-foreground tabular-nums">
							{profile.postalCode ?? "Not set"}
						</dd>
					</div>
					<div class="flex flex-col gap-0.5 sm:col-span-2">
						<dt class="text-muted-foreground">Address</dt>
						<dd class="font-medium break-words text-foreground">
							{profile.address ?? "Not set"}
						</dd>
					</div>
				</dl>
			</div>

			<div class="border-t border-border pt-4">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-sm font-semibold">Internship preferences</h3>
					<Button
						href="/student/onboarding?step=preferences"
						variant="ghost"
						size="sm"
						class="min-h-11"
						aria-label="Edit internship preferences"
					>
						<HugeiconsIcon
							icon={PencilEdit01Icon}
							data-icon="inline-start"
							aria-hidden="true"
						/>
						Edit
					</Button>
				</div>
				<dl class="mt-1 grid gap-2 text-sm">
					<div class="flex flex-col gap-0.5">
						<dt class="text-muted-foreground">Preferred locations</dt>
						<dd class="font-medium break-words text-foreground">
							{profile.preferredLocations ?? "Not set"}
						</dd>
					</div>
					<div class="flex flex-col gap-1.5">
						<dt class="text-muted-foreground">Skills</dt>
						<dd>
							{#if profile.selectedSkills.length === 0}
								<p class="text-sm text-muted-foreground">No skills selected yet.</p>
							{:else}
								<ul class="flex flex-wrap gap-1.5" aria-label="Selected skills summary">
									{#each profile.selectedSkills as skill (skill.slug)}
										<li
											class="inline-flex items-center rounded-full border border-state-info-ink bg-state-info-soft px-2.5 py-1 text-xs font-medium text-foreground"
										>
											{skill.name}
										</li>
									{/each}
								</ul>
							{/if}
						</dd>
					</div>
				</dl>
			</div>

			<form
				novalidate
				method="POST"
				action="?step=review&/finish"
				class="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between"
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
				<Button
					href="/student/onboarding?step=preferences"
					variant="outline"
					class="min-h-11"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
					Back
				</Button>
				<div class="flex flex-col gap-2 sm:flex-row sm:items-center">
					<Dialog.Root bind:open={changeRequestOpen}>
						<Dialog.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" class="min-h-11" {...props}>
									<HugeiconsIcon
										icon={PencilEdit01Icon}
										data-icon="inline-start"
										aria-hidden="true"
									/>
									Request a change
								</Button>
							{/snippet}
						</Dialog.Trigger>
						<Dialog.Content
							class="max-h-[calc(100dvh-2rem)] w-full overflow-y-auto p-5 sm:max-w-2xl"
						>
							<Dialog.Header>
								<Dialog.Title>Request a change</Dialog.Title>
								<Dialog.Description>
									Ask Admin to update protected details like your name, student ID, birthday,
									sex or account email. Current details stay in effect until a request is
									approved.
								</Dialog.Description>
							</Dialog.Header>

							<CorrectionForm
								action="?step=review&/requestCorrection"
								{form}
								{profile}
							/>

							<div class="border-t border-border pt-4">
								<h3 class="text-sm font-semibold">Pending change requests</h3>
								<p class="mt-1 mb-3 text-xs text-muted-foreground">
									Current values stay in effect until Admin approves a request.
								</p>
								<CorrectionList corrections={pendingCorrections} />
							</div>
						</Dialog.Content>
					</Dialog.Root>
					<Button type="submit" class="min-h-11" disabled={finishBusy} aria-busy={finishBusy}>
						{#if finishBusy}
							<Spinner data-icon="inline-start" />
							Finishing onboarding…
						{:else}
							<HugeiconsIcon
								icon={CheckmarkCircle01Icon}
								data-icon="inline-start"
								aria-hidden="true"
							/>
							Finish onboarding
						{/if}
					</Button>
				</div>
			</form>
		</div>
	</section>
</div>