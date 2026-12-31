<script lang="ts">
	import { enhance } from "$app/forms";
	import { resolve } from "$app/paths";

	import FormField from "#lib/components/shared/form-field.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import {
		isRegistrationCorrecting,
		isRegistrationWaiting,
		registrationFormValues,
		registrationStatusLabel,
	} from "#lib/features/companies/verification/registration-review.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	const desk = $derived(data.desk);
	const request = $derived(desk.request);
	const correcting = $derived(isRegistrationCorrecting(request?.status));
	const waiting = $derived(isRegistrationWaiting(request?.status));
	const values = $derived(registrationFormValues(desk));

	const fieldErrors: Record<string, string> = $derived(
		form && "fieldErrors" in form && form.fieldErrors ? form.fieldErrors : {}
	);

	let pending = $state(false);
	let actionError = $state("");
</script>

<svelte:head>
	<title>Company registration · Catalyst</title>
</svelte:head>

<div class="flex min-w-0 flex-col gap-6 wrap-anywhere">
	<PageHeader title="Company registration" />

	{#if actionError}
		<p role="alert" class="text-sm text-state-danger-ink">{actionError}</p>
	{/if}
	{#if form && "error" in form && form.error}
		<p role="alert" class="text-sm text-state-danger-ink">{form.error}</p>
	{/if}
	{#if form && "fieldErrors" in form && form.fieldErrors && Object.keys(form.fieldErrors).length > 0}
		<ul role="alert" class="list-disc pl-5 text-sm text-state-danger-ink">
			{#each Object.entries(form.fieldErrors) as [field, text] (field)}
				<li>{text}</li>
			{/each}
		</ul>
	{/if}
	{#if form && "message" in form && form.message && !("error" in form && form.error)}
		<p role="status">{form.message}</p>
	{/if}

	{#if request}
		<h3 class="font-semibold">
			{registrationStatusLabel(request.status)} · {request.reference} · Version {request.revision}
		</h3>
		{#each request.history as event, index (index)}
			<article class="grid gap-1 border-l-2 pl-4">
				<strong>{event.text["message"]}</strong>
				{#each Object.entries(data.labels) as [key, label] (key)}
					{#if event.text[key]}
						<p>{label}: {event.text[key]}</p>
					{/if}
				{/each}
				<p>{event.text["category"]} {event.text["summary"]}</p>
			</article>
		{/each}
		{#if request.status === "rejected"}
			<p>School contact: {desk.contact}</p>
		{/if}
	{/if}

	{#if !desk.blocked && request?.status !== "approved"}
		{#if !correcting && !waiting}
			<form method="GET" class="grid gap-2">
				<FormField id="search" label="Search the company directory first">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="search"
							required
							minlength={2}
							value={desk.search}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<Button type="submit">Search companies</Button>
			</form>
			{#if desk.search.length >= 2}
				<p>
					Possible matches do not link your account. Register a separately
					incorporated subsidiary as a new company.
				</p>
				{#each desk.candidates as candidate, index (index)}
					<p>{candidate.registeredName} · {candidate.address}</p>
				{:else}
					<p>No verified matches.</p>
				{/each}
			{/if}
		{/if}

		{#if desk.search.length >= 2 || correcting || waiting}
			<h3 class="font-semibold">
				{correcting
					? "Correct returned items"
					: waiting
						? "Prepare a private draft"
						: "Register a new company"}
			</h3>
			{#if waiting}
				<p>Your submitted package stays unchanged during review.</p>
			{/if}
			<form
				method="POST"
				action={`${resolve("company-representative/registration")}?search=${encodeURIComponent(desk.search)}`}
				enctype="multipart/form-data"
				class="grid min-w-0 gap-4"
				use:enhance={() => {
					pending = true;
					actionError = "";
					return async ({ update }) => {
						const outcome = await settle(() => update({ reset: false }));
						pending = false;
						if (!outcome.ok) {
							actionError = "Could not save the registration. Try again.";
						}
					};
				}}
			>
				<Input type="hidden" name="search" value={desk.search} />
				<Input type="hidden" name="reference" value={request?.reference ?? ""} />
				<Input type="hidden" name="revision" value={request?.revision ?? 0} />
				{#each Object.entries(data.labels) as [key, label] (key)}
					{#if !correcting || request?.history.at(-1)?.text[key]}
						<div class="grid min-w-0 gap-2">
							{#if key === "branches"}
								<FormField error={fieldErrors[key]} id={key} label={label}>
									{#snippet children({ ariaInvalid, describedBy, id })}
										<Textarea
											{id}
											name={key}
											required
											value={values[key] ?? ""}
											placeholder="One branch address per line"
											aria-invalid={ariaInvalid}
											aria-describedby={describedBy}
										/>
									{/snippet}
								</FormField>
							{:else if key === "business" || key === "authority"}
								<Label for={key}>{label}</Label>
								<p class="text-sm text-muted-foreground">
									{key === "business"
										? "Registration certificate or establishing authority"
										: "Designation or authorization letter"}. JPEG up to 1.2 MB and 4
									megapixels.
								</p>
								{#if desk.savedFiles.includes(key)}
									<p>Draft file retained. Replacement (optional)</p>
								{/if}
								<Input
									type="file"
									id={key}
									name={key}
									accept="image/jpeg"
									required={!waiting && !desk.savedFiles.includes(key)}
								/>
								{#each Object.entries(fieldErrors ?? {}) as [field, text] (field)}
									{#if field === key}
										<p role="alert" class="text-sm text-state-danger-ink">{text}</p>
									{/if}
								{/each}
							{:else}
								<FormField error={fieldErrors[key]} id={key} label={label}>
									{#snippet children({ ariaInvalid, describedBy, id })}
										<Input
											{id}
											name={key}
											type={key === "contactEmail" ? "email" : "text"}
											required
											value={values[key] ?? (key === "companyName" ? desk.search : "")}
											aria-invalid={ariaInvalid}
											aria-describedby={describedBy}
										/>
									{/snippet}
								</FormField>
							{/if}
						</div>
					{/if}
				{/each}
				{#if !waiting}
					<div class="flex gap-2">
						<Checkbox id="declare" name="declare" required />
						<Label for="declare">
							I declare that these records are authentic and I am authorized to
							represent this company.
						</Label>
					</div>
					<Button type="submit" disabled={pending} aria-busy={pending}>
						{pending
							? "Submitting…"
							: correcting
								? "Resubmit registration"
								: "Submit registration"}
					</Button>
				{/if}
				<Button
					type="submit"
					name="intent"
					value="draft"
					formnovalidate
					variant="outline"
					disabled={pending}
					aria-busy={pending}
				>
					{pending ? "Saving…" : "Save private draft"}
				</Button>
			</form>
		{/if}
	{/if}
</div>
