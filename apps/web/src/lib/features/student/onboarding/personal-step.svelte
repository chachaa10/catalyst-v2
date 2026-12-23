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
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { settle } from "#lib/settle.ts";
	import type { ProfileActionData } from "#lib/features/student/account/profile/types.ts";

	interface Props {
		form: ProfileActionData | undefined;
		profile: StudentProfileView;
	}

	let { form, profile }: Props = $props();

	let busy = $state(false);
	let birthday = $state(untrack(() => profile.birthday ?? ""));
	let gender = $state(untrack(() => profile.gender ?? ""));
	let phoneNumber = $state(untrack(() => profile.phoneNumber ?? ""));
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
			Your legal name and account email are protected. After you save your birthday and gender, you need a correction request to change them. You can request a correction in the review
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
			<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">{#if !profile.birthday}
<Field.Field data-invalid={fieldErrors["birthday"] !== undefined}>
<Field.FieldLabel for="onboarding-birthday">Birthday</Field.FieldLabel>
<Input id="onboarding-birthday" name="birthday" type="date" bind:value={birthday} required aria-invalid={fieldErrors["birthday"] !== undefined}/>
{#if fieldErrors["birthday"]}<Field.FieldError>{fieldErrors["birthday"]}</Field.FieldError>{/if}
</Field.Field>
{/if}
{#if !profile.gender}
<Field.Field data-invalid={fieldErrors["gender"] !== undefined}>
<Field.FieldLabel for="onboarding-gender">Gender</Field.FieldLabel>
<Input id="onboarding-gender" name="gender" type="text" bind:value={gender} required aria-invalid={fieldErrors["gender"] !== undefined}/>
{#if fieldErrors["gender"]}<Field.FieldError>{fieldErrors["gender"]}</Field.FieldError>{/if}
</Field.Field>
{/if}
				<Field.Field
					class="sm:col-span-2"
					data-invalid={fieldErrors["phoneNumber"] !== undefined}
				>
					<Field.FieldLabel for="onboarding-phone">Phone number</Field.FieldLabel>
					<Input
						id="onboarding-phone"
						name="phoneNumber"
						type="tel"
						bind:value={phoneNumber}
						autocomplete="tel"
						required
						aria-invalid={fieldErrors["phoneNumber"] !== undefined}
					/>
					<Field.FieldDescription>
						Required. Use 7 to 15 digits. You can include spaces, parentheses or a plus sign.
					</Field.FieldDescription>
					{#if fieldErrors["phoneNumber"]}
						<Field.FieldError>{fieldErrors["phoneNumber"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field
					class="sm:col-span-2"
					data-invalid={fieldErrors["address"] !== undefined}
				>
					<Field.FieldLabel for="onboarding-address">Address (optional)</Field.FieldLabel>
					<Input
						id="onboarding-address"
						name="address"
						bind:value={address}
						autocomplete="street-address"
						aria-invalid={fieldErrors["address"] !== undefined}
					/>
					{#if fieldErrors["address"]}
						<Field.FieldError>{fieldErrors["address"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={fieldErrors["postalCode"] !== undefined}>
					<Field.FieldLabel for="onboarding-postal">
						Postal code (optional)
					</Field.FieldLabel>
					<Input
						id="onboarding-postal"
						name="postalCode"
						bind:value={postalCode}
						autocomplete="postal-code"
						maxlength={10}
						aria-invalid={fieldErrors["postalCode"] !== undefined}
					/>
					{#if fieldErrors["postalCode"]}
						<Field.FieldError>{fieldErrors["postalCode"]}</Field.FieldError>
					{/if}
				</Field.Field>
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
