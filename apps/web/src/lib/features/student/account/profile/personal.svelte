<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import Upload01Icon from "@hugeicons/core-free-icons/Upload01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as InputGroup from "#lib/components/ui/input-group/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { numericDigits, phoneFormValue, phoneLocalDigits } from "#lib/input-format.ts";
	import { settle } from "#lib/settle.ts";

	import CorrectionForm from "./correction-form.svelte";
	import CorrectionList from "./correction-list.svelte";
	import {
		displayValue,
		formatBytes,
		initialsOf,
		previewValue,
	} from "./helpers.ts";
	import type { ProfileActionData } from "./types.ts";

	interface Props {
		form: ProfileActionData | undefined;
		profile: StudentProfileView;
	}

	let { form, profile }: Props = $props();

	let photoBusy = $state(false);
	let personalBusy = $state(false);
	let phoneNumber = $state(untrack(() => phoneLocalDigits(profile.phoneNumber)));
	let address = $state(untrack(() => profile.address ?? ""));
	let postalCode = $state(untrack(() => profile.postalCode ?? ""));
	let bio = $state(untrack(() => profile.bio ?? ""));

	const photoForm = $derived(form?.intent === "photo" ? form : undefined);
	const photoError = $derived(photoForm?.error);
	const photoFieldError = $derived(photoForm?.fieldErrors?.["photo"]);

	const photoSaved = $derived(
		photoError === undefined ? photoForm?.saved : undefined
	);

	const personalForm = $derived(
		form?.intent === "personal" ? form : undefined
	);

	const personalError = $derived(personalForm?.error);
	const personalFieldErrors = $derived(personalForm?.fieldErrors ?? {});

	const personalSaved = $derived(
		personalError === undefined ? personalForm?.saved : undefined
	);

	const initials = $derived(initialsOf(profile.givenName, profile.surname));
</script>

<div class="flex flex-col gap-6">
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Profile photo</Card.Title>
			<Card.Description>
				JPEG or PNG up to {formatBytes(profile.photoMaxBytes)}. The photo is optional and
				private to your account.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if photoError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Profile photo not saved</Alert.Title>
					<Alert.Description>{photoError}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if photoSaved}
				<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>{photoSaved.title}</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>{photoSaved.text}</p>
						{#if photoSaved.changes && photoSaved.changes.length > 0}
							<ul class="list-disc ps-4">
								{#each photoSaved.changes as change (change.label)}
									<li>
										{change.label}: {displayValue(change.before)} → {displayValue(change.after)}
									</li>
								{/each}
							</ul>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			<div class="flex flex-wrap items-center gap-4">
				{#if profile.photoUrl}
					<img
						src={profile.photoUrl}
						alt="Your profile"
						class="size-20 rounded-full border border-border object-cover"
					/>
				{:else}
					<span
						class="grid size-20 place-items-center rounded-full bg-state-info-soft text-lg font-semibold text-state-info-ink"
						aria-hidden="true"
					>
						{initials}
					</span>
				{/if}
				<div class="min-w-0">
					<p class="font-medium">
						{profile.photoUrl ? "Current profile photo" : "No profile photo set"}
					</p>
					<p class="text-sm text-muted-foreground">
						{profile.photoUrl
							? "Upload a new image to replace it. The previous image is replaced on your profile."
							: "Upload a JPEG or PNG image to add a photo."}
					</p>
				</div>
			</div>

			<form
				novalidate
				method="POST"
				enctype="multipart/form-data"
				action="?section=personal&/uploadPhoto"
				class="flex flex-col gap-4"
				use:enhance={() => {
					photoBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						photoBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<Field.Field data-invalid={photoFieldError !== undefined}>
					<Field.FieldLabel for="profile-photo">Profile photo (optional)</Field.FieldLabel>
					<Input
						id="profile-photo"
						name="photo"
						type="file"
						accept="image/jpeg,image/png"
						aria-invalid={photoFieldError !== undefined}
					/>
					<Field.FieldDescription>
						Choose JPEG or PNG up to {formatBytes(profile.photoMaxBytes)}.
					</Field.FieldDescription>
					{#if photoFieldError}
						<Field.FieldError>{photoFieldError}</Field.FieldError>
					{/if}
				</Field.Field>
				<div class="flex flex-wrap items-center gap-2">
					<Button
						type="submit"
						class="min-h-11"
						disabled={photoBusy}
						aria-busy={photoBusy}
					>
						{#if photoBusy}
							<Spinner data-icon="inline-start" />
							{profile.photoUrl ? "Replacing photo…" : "Uploading photo…"}
						{:else}
							<HugeiconsIcon icon={Upload01Icon} data-icon="inline-start" aria-hidden="true" />
							{profile.photoUrl ? "Replace photo" : "Upload photo"}
						{/if}
					</Button>
					{#if profile.photoUrl}
						<ConfirmDialog
							action="?section=personal&/removePhoto"
							label="Remove photo"
							title="Remove profile photo?"
							description="This removes your current photo from your profile. You can upload a new one later."
							submitLabel="Remove photo"
							variant="destructive"
						/>
					{/if}
				</div>
			</form>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Personal information</Card.Title>
			<Card.Description>
				Phone number is required. Address, postal code and bio are optional. Changes save
				independently from skills and preferences.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if personalError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Personal information not saved</Alert.Title>
					<Alert.Description>{personalError}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if personalSaved}
				<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>{personalSaved.title}</Alert.Title>
					<Alert.Description class="text-foreground/80">
						<p>{personalSaved.text}</p>
						{#if personalSaved.changes && personalSaved.changes.length > 0}
							<ul class="list-disc ps-4">
								{#each personalSaved.changes as change (change.label)}
									<li>
										{change.label}: {previewValue(change.before)} → {previewValue(change.after)}
									</li>
								{/each}
							</ul>
						{/if}
					</Alert.Description>
				</Alert.Root>
			{/if}

			<form
				novalidate
				method="POST"
				action="?section=personal&/savePersonal"
				class="flex flex-col gap-5"
				use:enhance={() => {
					personalBusy = true;
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						personalBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
					<FormField
						error={personalFieldErrors["phoneNumber"]}
						id="profile-phone"
						label="Phone number"
					>
						{#snippet children({ ariaInvalid, describedBy, id })}
							<InputGroup.Root>
								<InputGroup.Addon>
									<InputGroup.Text>+63</InputGroup.Text>
								</InputGroup.Addon>
								<InputGroup.Input
									{id}
									type="tel"
									inputmode="numeric"
									pattern="[0-9]*"
									maxlength={10}
									placeholder="9171234567"
									value={phoneNumber}
									oninput={(event) => {
										const next = numericDigits(event.currentTarget.value, 10);
										event.currentTarget.value = next;
										phoneNumber = next;
									}}
									autocomplete="tel-national"
									required
									aria-invalid={ariaInvalid}
									aria-describedby={describedBy}
								/>
							</InputGroup.Root>
							<input type="hidden" name="phoneNumber" value={phoneFormValue(phoneNumber)} />
						{/snippet}
					</FormField>
					<FormField
						error={personalFieldErrors["postalCode"]}
						id="profile-postal"
						label="Postal code"
						optional
					>
						{#snippet children({ ariaInvalid, describedBy, id })}
							<Input
								{id}
								name="postalCode"
								bind:value={postalCode}
								autocomplete="postal-code"
								maxlength={10}
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							/>
						{/snippet}
					</FormField>
					<FormField
						class="sm:col-span-2"
						error={personalFieldErrors["address"]}
						id="profile-address"
						label="Address"
						optional
					>
						{#snippet children({ ariaInvalid, describedBy, id })}
							<Input
								{id}
								name="address"
								bind:value={address}
								autocomplete="street-address"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							/>
						{/snippet}
					</FormField>
					<FormField
						class="sm:col-span-2"
						error={personalFieldErrors["bio"]}
						hint="Up to 500 characters. Shown to you in your profile."
						id="profile-bio"
						label="Bio"
						optional
					>
						{#snippet children({ ariaInvalid, describedBy, id })}
							<Textarea
								{id}
								name="bio"
								rows={3}
								maxlength={500}
								bind:value={bio}
								placeholder="A short summary about you and your internship goals."
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							/>
						{/snippet}
					</FormField>
				</Field.FieldGroup>

				<div>
					<Button
						type="submit"
						class="min-h-11"
						disabled={personalBusy}
						aria-busy={personalBusy}
					>
						{#if personalBusy}
							<Spinner data-icon="inline-start" />
							Saving personal information…
						{:else}
							<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
							Save personal information
						{/if}
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Protected fields</Card.Title>
			<Card.Description>
				Student ID, legal name, birthday, sex and account email need Admin approval.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-5">
			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Student ID
					</dt>
					<dd class="mt-1 font-mono text-sm tabular-nums">{profile.studentId}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Legal name
					</dt>
					<dd class="mt-1 text-sm">{profile.legalName}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Birthday
					</dt>
					<dd class="mt-1 text-sm tabular-nums">{profile.birthday ?? "Not set"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Sex
					</dt>
					<dd class="mt-1 text-sm">{profile.sex ?? "Not set"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5 sm:col-span-2">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Account email
					</dt>
					<dd class="mt-1 text-sm break-all">{profile.accountEmail}</dd>
				</div>
			</dl>

			<div class="border-t border-border pt-4">
				<h2 class="text-sm font-semibold">Request a correction</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					Students can only submit a request. Only Admin decides protected changes.
				</p>
				<div class="mt-4">
					<CorrectionForm
						action="?section=personal&/requestCorrection"
						{form}
						{profile}
					/>
				</div>
			</div>

			<div class="border-t border-border pt-4">
				<h2 class="text-sm font-semibold">Correction requests</h2>
				<p class="mt-1 mb-3 text-sm text-muted-foreground">
					Your submitted requests and Admin decisions.
				</p>
				<CorrectionList corrections={profile.corrections} />
			</div>
		</Card.Content>
	</Card.Root>
</div>
