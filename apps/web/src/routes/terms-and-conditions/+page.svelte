<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { goto } from "$app/navigation";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Field, FieldDescription, FieldLabel } from "#lib/components/ui/field/index.js";
	import type { SchoolDocument } from "#lib/documents/document-content.ts";
	import DocumentArticle from "#lib/documents/document-article.svelte";
	import DocumentShell from "#lib/documents/document-shell.svelte";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";
	import { acknowledgeTermsForSession } from "./terms-acknowledgement.remote.ts";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	let agreed = $state(false);
	let busy = $state(false);
	let feedback = $state<string | null>(null);

	const error = $derived(feedback ?? loaded.error);

	const doc = $derived<SchoolDocument>({
		sections:
			loaded.copy.body === null
				? loaded.copy.sections
				: [
						{
							id: "body",
							paragraphs: loaded.copy.body
								.split(/\n\s*\n/u)
								.map((paragraph) => paragraph.trim())
								.filter(Boolean),
							title: "Full terms",
						},
					],
		summary: loaded.copy.summary,
		title: loaded.copy.title,
		updated: loaded.copy.updated,
		version: loaded.copy.version,
	});

	const submit = async () => {
		const token = loaded.hold?.token;

		if (token === undefined) {
			return;
		}

		feedback = null;

		if (!agreed) {
			feedback = "Tick the box to accept the Terms and continue.";

			return;
		}

		busy = true;

		const outcome = await settle(() => acknowledgeTermsForSession({ token }));

		busy = false;

		if (!outcome.ok) {
			feedback = "Could not record your Terms acknowledgement. Try again.";

			return;
		}

		const result = outcome.value;

		if (!result.ok) {
			feedback = result.message;

			return;
		}

		actionToast({
			text: "Terms accepted. You can continue.",
			tone: "success",
		});

		const navigation = await settle(() => goto(resolve(toAppPath(result.redirect))));

		if (!navigation.ok) {
			feedback = "Could not open the next page.";
		}
	};
</script>

<svelte:head>
	<title>Terms and Conditions · Catalyst</title>
</svelte:head>

<DocumentShell current="terms">
	<DocumentArticle
		{doc}
		related={{
			description:
				"Learn how Catalyst collects, uses, and protects personal information.",
			href: "/privacy",
			label: "Data Privacy Notice",
		}}
	>
		{#if error && !(data.signedIn && loaded.hold)}
			<p
				class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3.5 py-3 text-sm leading-6 text-state-danger-ink print:hidden"
				role="alert"
			>
				{error}
			</p>
		{/if}

		{#if data.signedIn && loaded.hold}
			<section
				class="rounded-xl border border-primary/25 bg-card p-5 shadow-sm sm:p-6 print:hidden"
				aria-labelledby="accept-terms-heading"
			>
				<div
					class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
				>
					<div class="min-w-0">
						<h2
							id="accept-terms-heading"
							class="text-lg font-semibold tracking-tight"
						>
							Accept the Terms
						</h2>
						<p class="mt-1 max-w-[60ch] text-sm leading-6 text-muted-foreground">
							Read this version, tick the box, and continue to your Catalyst
							workspace.
						</p>
					</div>
					<span
						class="inline-flex w-fit shrink-0 items-center rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground"
					>
						Version {doc.version}
					</span>
				</div>

				{#if error}
					<p
						class="mt-4 rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3.5 py-3 text-sm leading-6 text-state-danger-ink"
						role="alert"
					>
						{error}
					</p>
				{/if}

				<form
					novalidate
					onsubmit={(event) => {
						event.preventDefault();
						void submit();
					}}
					class="mt-5 flex flex-col gap-4"
				>
					<Field orientation="horizontal" class="items-start gap-3">
						<Checkbox
							id="agree"
							name="agree"
							value="on"
							class="mt-0.5"
							bind:checked={agreed}
						/>
						<div class="flex min-w-0 flex-col gap-1">
							<FieldLabel for="agree" class="leading-6">
								I agree to the Terms and Conditions and acknowledge that I have read
								the Data Privacy Notice
							</FieldLabel>
							<FieldDescription>
								Version {doc.version}. You must accept before you can use Catalyst.
							</FieldDescription>
						</div>
					</Field>

					<div>
						<Button
							type="submit"
							disabled={busy}
							aria-busy={busy}
							class="min-h-11 w-full px-4 text-sm sm:w-auto"
						>
							{busy ? "Accepting and continuing…" : "Accept and continue"}
						</Button>
					</div>
				</form>
			</section>
		{/if}
	</DocumentArticle>
</DocumentShell>
