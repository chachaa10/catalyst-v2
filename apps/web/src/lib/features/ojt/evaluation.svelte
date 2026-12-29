<script lang="ts">
	import type { SubmitFunction } from "$app/forms";
	import type { PefStep } from "@catalyst-v2/core/ojt-records";
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	interface Props {
		placementId: string;
		adviser: boolean;
		report: {
			historyPage: number;
			hasOlder: boolean;
			limitMb: number;
			eligible: boolean;
			closed: boolean;
			version: string;
			studentName: string;
			step: PefStep;
			canSign: boolean;
			canUpload: boolean;
			canReturn: boolean;
			canScore: boolean;
			feedback: string | null;
			score: number | null;
			scans: { id: string; createdAt: string }[];
		};
		form: { fieldErrors?: Record<string, string>; message?: string; error?: string } | null | undefined;
	}

	let { report, form, placementId, adviser }: Props = $props();
	let pending = $state(false);

	const submit: SubmitFunction = () => {
		pending = true;

		return async ({ update }) => {
			pending = false;
			await update();
		};
	};

	const back = $derived(
		(adviser ? "/adviser/placements/" : "/student/records/") + encodeURIComponent(placementId),
	);

	const available = $derived(report.eligible && !report.closed);
</script>

<div class="mx-auto grid w-full max-w-3xl gap-5">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-2xl font-semibold">Performance evaluation</h1>
		<Button href={back} variant="outline">Back to placement</Button>
	</div>
	{#if adviser}<p class="font-medium">{report.studentName}</p>{/if}
	{#if form?.message}<p role="status" class="text-sm font-medium">
			{form.message}
		</p>{/if}
	{#if form?.error}<p role="alert" class="text-sm text-destructive">
			{form.error}
		</p>{/if}
	<section class="grid gap-4 rounded-xl border bg-card p-5">
		<h2 class="text-lg font-semibold">Performance Evaluation Form (PEF)</h2>
		{#if report.score !== null}<p class="text-xl font-semibold">
				{report.score} out of 100
			</p>{/if}
		{#if report.feedback}<p class="break-words">
				Please replace the scan. {report.feedback}
			</p>{/if}
		{#if report.closed}
			<p>This record is read-only.</p>
		{:else if !report.eligible}
			<p>The PEF opens when official credit reaches the program threshold.</p>
		{:else if report.step === "pending"}
			<p>
				Print the school form with a white-background 2×2 photo. The Adviser must sign the paper before the
				company evaluates the Student.
			</p>
			{#if !adviser}<Button href="/student/templates" variant="outline">View printable PEF</Button>{/if}
		{:else if report.step === "sign" || report.step === "return"}
			<p>
				The Adviser signed the paper form. Include the evaluator’s name and position, company, department,
				dates, hours, duties, comments and dated signature. Check all five work factors and ten traits.
			</p>
		{:else if report.step === "upload"}
			<p>The evaluated scan is awaiting Adviser review.</p>
		{/if}
		{#each report.scans as scan, index (scan.id)}
			<Button href={back + "/pef/" + scan.id} variant="outline" data-sveltekit-reload>
				Download scan {report.scans.length - index} · {formatStudentDateTime(scan.createdAt)}
			</Button>
		{/each}
		{#if report.historyPage > 1}<Button variant="link" href={`?history=${report.historyPage - 1}`}>
				Newer history
			</Button>{/if}
		{#if report.hasOlder}<Button variant="link" href={`?history=${report.historyPage + 1}`}>
				Older history
			</Button>{/if}
		{#if available}
			<form
				method="POST"
				enctype="multipart/form-data"
				action="?/record"
				class="grid gap-3"
				use:enhance={submit}
			>
				<input type="hidden" name="version" value={report.version} />
				{#if adviser && report.canSign}
					<Button name="kind" value="sign" disabled={pending} aria-busy={pending} type="submit">
						{pending ? "Recording…" : "Mark as signed"}
					</Button>
				{:else if !adviser && report.canUpload}
					<Label for="scan">Evaluated PEF scan</Label>
					<Input id="scan" name="scan" type="file" accept="application/pdf" required />
					{#if form?.fieldErrors?.["scan"]}<p class="text-sm text-destructive">{form.fieldErrors["scan"]}</p>{/if}
					<p class="text-sm text-muted-foreground">PDF up to {report.limitMb} MB.</p>
					<Button name="kind" value="upload" disabled={pending} aria-busy={pending} type="submit">
						{pending ? "Submitting…" : "Submit scan"}
					</Button>
				{:else if adviser && report.canScore}
					<p class="text-sm">Five work factors at 10 points and ten traits at 5 points total 100.</p>
					<Label for="score">Score out of 100</Label>
					<Input
						type="number"
						id="score"
						name="score"
						min="0"
						max="100"
						required
						value={report.score ?? undefined}
					/>
					{#if form?.fieldErrors?.["score"]}<p class="text-sm text-destructive">{form.fieldErrors["score"]}</p>{/if}
					<div class="flex items-center gap-2">
						<Checkbox id="signed" name="signed" value="yes" required />
						<Label for="signed">The company signed the rating</Label>
					</div>
					<Button type="submit" name="kind" value="score" disabled={pending} aria-busy={pending}>
						{pending ? "Recording…" : report.score === null ? "Record score" : "Correct score"}
					</Button>
				{/if}
			</form>
			{#if adviser && report.canReturn}
				<form method="POST" action="?/record" class="grid gap-3 border-t pt-4" use:enhance={submit}>
					<input type="hidden" name="version" value={report.version} />
					<Label for="feedback">Reason for return</Label>
					<Textarea id="feedback" name="feedback" minlength={5} maxlength={2000} required />
					{#if form?.fieldErrors?.["feedback"]}<p class="text-sm text-destructive">
							{form.fieldErrors["feedback"]}
						</p>{/if}
					<Button
						type="submit"
						variant="outline"
						name="kind"
						value="return"
						disabled={pending}
						aria-busy={pending}
					>
						{pending ? "Returning…" : "Return scan"}
					</Button>
				</form>
			{/if}
		{/if}
	</section>
</div>
