<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import type { ActionData, PageData } from "./$types";

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const hours = (minutes: number | null) =>
		minutes === null
			? "—"
			: `${Math.floor(minutes / 60)} h ${minutes % 60} min`;

	let notarizedConfirmed = $state(false);
	const credit = $derived(data.summary?.credit ?? null);
	const placement = $derived(data.summary?.placement ?? null);
	const requirements = $derived(data.requirements?.view.groups.flatMap((group) => group.items) ?? []);

	const modes = [
		{ label: "Physical only", value: "physical" },
		{ label: "Digital only", value: "digital" },
		{ label: "Physical and digital", value: "both" },
		{ label: "Physical or digital", value: "either" },
	];
</script>

<svelte:head>
	<title>{placement?.studentName ?? "Placement"} · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold">
				{placement?.studentName ?? "Placement workspace"}
			</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				{placement?.companyName ?? ""} · {placement?.programName ?? ""}
				{placement?.officialStartDate
					? ` · Official start ${placement.officialStartDate}`
					: ""}
			</p>
		</div>
		<Button href="/adviser/placements" variant="outline">Back to placements</Button>
	</div>

	{#if data.error}
		<p role="alert" class="rounded-md border border-destructive/40 p-3 text-sm">
			{data.error}
		</p>
	{/if}

	{#if form?.error}
		<p role="alert" class="rounded-md border border-destructive/40 p-3 text-sm">
			{form.error}
		</p>
	{:else if form !== null && "message" in form && form.message}
		<p role="status" class="rounded-md border border-success/40 bg-success-surface p-3 text-sm">
			{form.message}
		</p>
	{/if}

	{#if credit !== null && placement !== null}
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Credit summary</Card.Title>
				<Card.Description>{placement.status} · recording {data.summary?.canRecord ? "open" : "blocked"}</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-3 text-sm sm:grid-cols-3">
				<p>Actual: <strong>{hours(credit.actualMinutes)}</strong></p>
				<p>Verified: <strong>{hours(credit.verifiedMinutes)}</strong></p>
				<p>Official credit: <strong>{hours(credit.officialMinutes)}</strong></p>
				<p>Pending overtime: <strong>{credit.pendingOvertimeMinutes} min</strong></p>
				<p>Authorized overtime: <strong>{credit.authorizedOvertimeMinutes} min</strong></p>
				<p>Remaining: <strong>{hours(credit.remainingMinutes)}</strong></p>
				{#if credit.creditWithheldMinutes > 0}
					<p>Credit withheld: <strong>{hours(credit.creditWithheldMinutes)}</strong></p>
				{/if}
				{#if data.summary?.blockedReason}
					<p class="text-muted-foreground sm:col-span-3">{data.summary.blockedReason}</p>
				{/if}
			</Card.Content>
		</Card.Root>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-lg">MOA coverage</Card.Title>
			<Card.Description>
				Confirm notarized coverage for a start date. Ordinary expiry does not interrupt a
				placement already covered at its start.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			<ul class="flex flex-col gap-1 text-sm">
				{#each data.coverages as coverage (coverage.slug)}
					<li class="break-words">
						{coverage.agreementReference ?? "Linked document"} · {coverage.coveredFrom} to
						{coverage.coveredUntil ?? "no fixed expiry"} · {coverage.notarized ? "notarized" : "not notarized"}
					</li>
				{:else}
					<li class="text-muted-foreground">No coverage recorded.</li>
				{/each}
			</ul>
			<form method="POST" action="?/confirmCoverage" class="grid gap-3 sm:grid-cols-2">
				<Field.Field>
					<Field.FieldLabel for="coverage-reference">Agreement reference (optional)</Field.FieldLabel>
					<Input id="coverage-reference" name="agreementReference" />
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="coverage-document">Document ID (optional)</Field.FieldLabel>
					<Input id="coverage-document" name="documentId" />
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="coverage-from">Covered from</Field.FieldLabel>
					<Input id="coverage-from" name="coveredFrom" type="date" />
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="coverage-until">Covered until (optional)</Field.FieldLabel>
					<Input id="coverage-until" name="coveredUntil" type="date" />
				</Field.Field>
				<Field.Field class="sm:col-span-2">
					<Field.FieldLabel for="coverage-notarized">Notarized</Field.FieldLabel>
					<Checkbox
						id="coverage-notarized"
						name="notarized"
						value="on"
						bind:checked={notarizedConfirmed}
					/>
				</Field.Field>
				<div class="sm:col-span-2">
					<Button type="submit">Confirm MOA coverage</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-lg">Initial requirements</Card.Title>
			<Card.Description>
				Review the five initial items. Configure each item as physical, digital, both or either.
			</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-3">
			{#each requirements as item (item.slug)}
				<div class="rounded-lg border border-border p-3">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<div>
							<p class="text-sm font-medium">{item.name}</p>
							<p class="text-xs text-muted-foreground">
								{item.statusLabel} · {item.submissionMode} · {item.late ? "Late" : "On time"}
							</p>
						</div>
						<div class="flex flex-wrap gap-2">
							<form method="POST" action="?/configureMode" class="flex items-center gap-2">
								<input type="hidden" name="requirementSlug" value={item.slug} />
								<Label class="text-xs" for={`mode-${item.slug}`}>Mode</Label>
								<NativeSelect.Root id={`mode-${item.slug}`} name="mode" value={item.submissionMode}>
									{#each modes as option (option.value)}
										<NativeSelect.Option value={option.value}>{option.label}</NativeSelect.Option>
									{/each}
								</NativeSelect.Root>
								<Button type="submit" size="sm" variant="outline">Save mode</Button>
							</form>
						</div>
					</div>
					<div class="mt-2 flex flex-wrap gap-2">
						<form method="POST" action="?/reviewRequirement" class="flex items-center gap-2">
							<input type="hidden" name="requirementSlug" value={item.slug} />
							<input type="hidden" name="decision" value="approve" />
							<Button type="submit" size="sm">Approve</Button>
						</form>
						<form method="POST" action="?/reviewRequirement" class="flex items-center gap-2">
							<input type="hidden" name="requirementSlug" value={item.slug} />
							<input type="hidden" name="decision" value="return" />
							<Input name="reason" aria-label={`Return reason for ${item.name}`} placeholder="Reason (5+ characters)" />
							<Button type="submit" size="sm" variant="outline">Return</Button>
						</form>
						<form method="POST" action="?/recordReceipt" class="flex items-center gap-2">
							<input type="hidden" name="requirementSlug" value={item.slug} />
							<Input name="note" aria-label={`Physical receipt note for ${item.name}`} placeholder="Receipt note (optional)" />
							<Button type="submit" size="sm" variant="outline">Record physical receipt</Button>
						</form>
					</div>
				</div>
			{:else}
				<p class="text-sm text-muted-foreground">No requirements are assigned yet.</p>
			{/each}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-lg">Formal holds</Card.Title>
			<Card.Description>Holds block attendance only on restricted dates. Use a school or company restriction, never ordinary absence.</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			<ul class="flex flex-col gap-1 text-sm">
				{#each data.holds as hold (hold.slug)}
					<li class="break-words">
						{hold.source} · {hold.startsOn} to {hold.endsOn ?? "until released"} · {hold.status} · {hold.reason}
						{#if hold.status === "active"}
							<form method="POST" action="?/releaseHold" class="mt-2 flex flex-wrap items-center gap-2">
								<input type="hidden" name="holdId" value={hold.slug} />
								<Input name="reason" aria-label={`Release reason for hold ${hold.slug}`} placeholder="Release reason (5+ characters)" />
								<Button type="submit" size="sm" variant="outline">Release hold</Button>
							</form>
						{/if}
					</li>
				{:else}
					<li class="text-muted-foreground">No holds recorded.</li>
				{/each}
			</ul>
			<form method="POST" action="?/createHold" class="grid gap-3 sm:grid-cols-2">
				<Field.Field>
					<Field.FieldLabel for="hold-source">Source</Field.FieldLabel>
					<NativeSelect.Root id="hold-source" name="source" value="school">
						<NativeSelect.Option value="school">School restriction</NativeSelect.Option>
						<NativeSelect.Option value="company">Company restriction</NativeSelect.Option>
					</NativeSelect.Root>
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="hold-start">Starts on</Field.FieldLabel>
					<Input id="hold-start" name="startsOn" type="date" />
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="hold-end">Ends on (optional)</Field.FieldLabel>
					<Input id="hold-end" name="endsOn" type="date" />
				</Field.Field>
				<Field.Field class="sm:col-span-2">
					<Field.FieldLabel for="hold-reason">Reason</Field.FieldLabel>
					<Textarea id="hold-reason" name="reason" rows={2} />
				</Field.Field>
				<div class="sm:col-span-2">
					<Button type="submit">Record formal hold</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-lg">Overtime authorizations</Card.Title>
			<Card.Description>Authorize only the dates and limits stated in the signed letter.</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-col gap-3">
			{#each data.overtime as authorization (authorization.slug)}
				<div class="rounded-lg border border-border p-3 text-sm">
					<p class="font-medium">
						{authorization.coveredFrom} to {authorization.coveredUntil ?? "placement coverage"} ·
						{authorization.status} · limit {authorization.maxMinutes ?? "none"} min
					</p>
					{#if authorization.conditions}
						<p class="text-muted-foreground">{authorization.conditions}</p>
					{/if}
					{#if authorization.decisionReason}
						<p class="text-muted-foreground">Reason: {authorization.decisionReason}</p>
					{/if}
					{#if authorization.status === "pending"}
						<div class="mt-2 flex flex-wrap gap-2">
							<form method="POST" action="?/decideOvertime">
								<input type="hidden" name="authorizationId" value={authorization.slug} />
								<input type="hidden" name="decision" value="approve" />
								<Button type="submit" size="sm">Approve overtime</Button>
							</form>
							<form method="POST" action="?/decideOvertime" class="flex items-center gap-2">
								<input type="hidden" name="authorizationId" value={authorization.slug} />
								<input type="hidden" name="decision" value="deny" />
								<Input name="reason" aria-label="Denial reason" placeholder="Denial reason (5+ characters)" />
								<Button type="submit" size="sm" variant="outline">Deny overtime</Button>
							</form>
						</div>
					{/if}
				</div>
			{:else}
				<p class="text-sm text-muted-foreground">No overtime letters submitted.</p>
			{/each}
		</Card.Content>
	</Card.Root>
</div>
