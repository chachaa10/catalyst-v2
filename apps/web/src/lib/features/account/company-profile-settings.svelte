<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";

	interface CompanyProfile {
		companyId: string;
		contactEmail: string;
		contactPhone: string;
		description: string | null;
		logoFileSlug: string | null;
		name: string;
		website: string | null;
	}

	interface CompanyProfileChange {
		after: string;
		before: string;
		label: string;
	}

	interface CompanyForm {
		changes?: readonly CompanyProfileChange[] | undefined;
		error?: string | undefined;
		fieldErrors?: Record<string, string> | undefined;
		message?: string | undefined;
		ok?: boolean | undefined;
	}

	interface Props {
		company: CompanyProfile;
		form?: CompanyForm | undefined;
	}

	let { company, form }: Props = $props();
	let busy = $state(false);
	let localError = $state("");
	let removeLogo = $state(false);
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="text-base">Public company profile</Card.Title>
		<Card.Description>
			Update the public description, logo, website and approved public contacts. Legal identity and branch changes stay under Auditor review.
		</Card.Description>
	</Card.Header>
	<Card.Content>
		{#if form?.error || localError}
			<div
				class="mb-4 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
				role="alert"
			>
				{form?.error || localError}
			</div>
		{/if}
		{#if form?.ok && form.message}
			<div
				class="mb-4 rounded-xl border border-state-success-ink/30 bg-state-success-soft px-4 py-3 text-sm text-state-success-ink"
				role="status"
			>
				<p>{form.message}</p>
				{#each form.changes ?? [] as change (change.label)}
					<p class="mt-1">
						{change.label}: {change.before || "Not set"} → {change.after || "Not set"}
					</p>
				{/each}
			</div>
		{/if}
		<form
			novalidate
			enctype="multipart/form-data"
			method="POST"
			action="?/updateCompany"
			class="flex flex-col gap-4"
			use:enhance={() => {
				busy = true;
				localError = "";
				return async ({ update }) => {
					const outcome = await settle(() => update({ reset: false }));
					busy = false;
					if (!outcome.ok) {
						localError = "Could not save the company profile. Try again.";
					}
				};
			}}
		>
			<Field.Field data-invalid={form?.fieldErrors?.["description"] !== undefined}>
				<Field.FieldLabel for="company-description">Description (optional)</Field.FieldLabel>
				<Textarea
					id="company-description"
					name="description"
					maxlength={2000}
					rows={4}
					value={company.description ?? ""}
					aria-invalid={form?.fieldErrors?.["description"] !== undefined}
				/>
				{#if form?.fieldErrors?.["description"]}
					<Field.FieldError>{form.fieldErrors["description"]}</Field.FieldError>
				{/if}
			</Field.Field>

			<Field.Field data-invalid={form?.fieldErrors?.["website"] !== undefined}>
				<Field.FieldLabel for="company-website">Website (optional)</Field.FieldLabel>
				<Input
					id="company-website"
					name="website"
					maxlength={300}
					value={company.website ?? ""}
					aria-invalid={form?.fieldErrors?.["website"] !== undefined}
				/>
				{#if form?.fieldErrors?.["website"]}
					<Field.FieldError>{form.fieldErrors["website"]}</Field.FieldError>
				{/if}
			</Field.Field>

			<div class="grid gap-4 sm:grid-cols-2">
				<Field.Field data-invalid={form?.fieldErrors?.["contactEmail"] !== undefined}>
					<Field.FieldLabel for="company-contact-email">Public contact email</Field.FieldLabel>
					<Input
						id="company-contact-email"
						name="contactEmail"
						type="email"
						value={company.contactEmail}
						aria-invalid={form?.fieldErrors?.["contactEmail"] !== undefined}
					/>
					{#if form?.fieldErrors?.["contactEmail"]}
						<Field.FieldError>{form.fieldErrors["contactEmail"]}</Field.FieldError>
					{/if}
				</Field.Field>
				<Field.Field data-invalid={form?.fieldErrors?.["contactPhone"] !== undefined}>
					<Field.FieldLabel for="company-contact-phone">Public contact phone</Field.FieldLabel>
					<Input
						id="company-contact-phone"
						name="contactPhone"
						maxlength={30}
						value={company.contactPhone}
						aria-invalid={form?.fieldErrors?.["contactPhone"] !== undefined}
					/>
					{#if form?.fieldErrors?.["contactPhone"]}
						<Field.FieldError>{form.fieldErrors["contactPhone"]}</Field.FieldError>
					{/if}
				</Field.Field>
			</div>

			<Field.Field data-invalid={form?.fieldErrors?.["logo"] !== undefined}>
				<Field.FieldLabel for="company-logo">Company logo (optional JPEG or PNG up to 512 KB)</Field.FieldLabel>
				<Input
					id="company-logo"
					name="logo"
					type="file"
					accept="image/jpeg,image/png"
					aria-invalid={form?.fieldErrors?.["logo"] !== undefined}
				/>
				{#if company.logoFileSlug}
					<div class="flex items-center gap-2">
						<Checkbox id="remove-logo" name="removeLogo" bind:checked={removeLogo} />
						<Label for="remove-logo">Remove current logo</Label>
					</div>
				{/if}
				{#if form?.fieldErrors?.["logo"]}
					<Field.FieldError>{form.fieldErrors["logo"]}</Field.FieldError>
				{/if}
			</Field.Field>

			<div class="border-t border-border pt-4">
				<Button type="submit" disabled={busy} aria-busy={busy}>
					{#if busy}
						<Spinner data-icon="inline-start" />
						Saving company profile…
					{:else}
						Save company profile
					{/if}
				</Button>
			</div>
		</form>
	</Card.Content>
</Card.Root>
