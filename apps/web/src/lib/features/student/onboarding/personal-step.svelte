<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as InputGroup from "#lib/components/ui/input-group/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { numericDigits, phoneFormValue, phoneLocalDigits } from "#lib/input-format.ts";
	import { settle } from "#lib/settle.ts";
	import type { ProfileActionData } from "#lib/features/student/account/profile/types.ts";

	interface Props {
		form: ProfileActionData | undefined;
		profile: StudentProfileView;
	}

	let { form, profile }: Props = $props();

	let busy = $state(false);
	let birthday = $state(untrack(() => profile.birthday ?? ""));
	let sex = $state(untrack(() => profile.sex ?? ""));
	let phoneNumber = $state(untrack(() => phoneLocalDigits(profile.phoneNumber)));

	const sexOptions = [
		{ label: "Male", value: "Male" },
		{ label: "Female", value: "Female" },
	] as const;

	let address = $state(untrack(() => profile.address ?? ""));
	let postalCode = $state(untrack(() => profile.postalCode ?? ""));

	const active = $derived(form?.intent === "personal" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="text-base">Personal information</Card.Title>
		<Card.Description>
			Phone number is required. Address and postal code are optional. You can add a profile
			photo later from My profile.
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if error}
			<Alert.Root variant="destructive">
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>Personal information not saved</Alert.Title>
				<Alert.Description>{error}</Alert.Description>
			</Alert.Root>
		{/if}

		<div class="grid gap-3 sm:grid-cols-2">
			<div class="rounded-lg bg-muted/40 px-3 py-2.5">
				<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
					Legal name
				</p>
				<p class="mt-1 text-sm">{profile.legalName}</p>
			</div>
			<div class="rounded-lg bg-muted/40 px-3 py-2.5">
				<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
					Account email
				</p>
				<p class="mt-1 text-sm break-all">{profile.accountEmail}</p>
			</div>
		</div>
		<p class="text-xs text-muted-foreground">
			Your legal name and account email are protected. After you save your birthday and sex, you need a correction request to change them. You can request a correction in the review
			step.
		</p>

		<form
			novalidate
			method="POST"
			action="?step=personal&/savePersonal"
			class="flex flex-col gap-5"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					const outcome = await settle(() => update({ reset: false }));
					busy = false;
					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
		>
			<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
				<FormField
					error={fieldErrors["birthday"]}
					id="onboarding-birthday"
					label="Birthday"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="birthday"
							type="date"
							bind:value={birthday}
							disabled={Boolean(profile.birthday)}
							required={!profile.birthday}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField error={fieldErrors["sex"]} id="onboarding-sex" label="Sex">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							name="sex"
							required={!profile.sex}
							disabled={Boolean(profile.sex)}
							items={[...sexOptions]}
							bind:value={sex}
						>
							<Select.Trigger
								id={id}
								class="min-h-11 w-full"
								disabled={Boolean(profile.sex)}
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="Choose Male or Female" />
							</Select.Trigger>
							<Select.Content>
								<Select.Group>
									{#each sexOptions as option (option.value)}
										<Select.Item value={option.value} label={option.label}>
											{option.label}
										</Select.Item>
									{/each}
								</Select.Group>
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<FormField
					class="sm:col-span-2"
					error={fieldErrors["phoneNumber"]}
					id="onboarding-phone"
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
					class="sm:col-span-2"
					error={fieldErrors["address"]}
					id="onboarding-address"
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
					error={fieldErrors["postalCode"]}
					id="onboarding-postal"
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
			</Field.FieldGroup>

			<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
				<Alert.Title>Profile photo is optional</Alert.Title>
				<Alert.Description class="text-foreground/80">
					You can add or replace a profile photo later from My profile. It does not block
					onboarding or browsing.
				</Alert.Description>
			</Alert.Root>

			<div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
				<Button href="/student/onboarding?step=school" variant="outline" class="min-h-11">
					<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
					Back
				</Button>
				<Button type="submit" class="min-h-11" disabled={busy} aria-busy={busy}>
					{#if busy}
						<Spinner data-icon="inline-start" />
						Saving personal information…
					{:else}
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						Save and continue
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					{/if}
				</Button>
			</div>
		</form>
	</Card.Content>
</Card.Root>
