<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import { goto } from "$app/navigation";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Field, FieldDescription, FieldLabel } from "#lib/components/ui/field/index.js";
	import type { SchoolDocument } from "#lib/documents/document-content.ts";
	import DocumentArticle from "#lib/documents/document-article.svelte";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { settle } from "#lib/settle.ts";

	import type { PageData } from "./$types";
	import { acknowledgeTermsForSession } from "./terms-acknowledgement.remote.ts";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let agreed = $state(false);
	let busy = $state(false);
	let feedback = $state<string | null>(null);

	const error = $derived(feedback ?? data.error);

	const doc = $derived<SchoolDocument>({
		sections:
			data.copy.body === null
				? data.copy.sections
				: [
						{
							id: "body",
							paragraphs: data.copy.body
								.split(/\n\s*\n/u)
								.map((paragraph) => paragraph.trim())
								.filter(Boolean),
							title: "Full terms",
						},
					],
		summary: data.copy.summary,
		title: data.copy.title,
		updated: data.copy.updated,
		version: data.copy.version,
	});

	const submit = async () => {
		const token = data.hold?.token;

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

<DocumentArticle {doc} />

{#if error}
	<section class="mx-auto w-full max-w-3xl px-4 pt-6">
		<p
			class="mb-4 rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{error}
		</p>
	</section>
{/if}

{#if data.signedIn && data.hold}
	<section class="mx-auto w-full max-w-3xl px-4 pb-12">
		<div class="rounded-xl border border-border bg-card p-5">
			<form
				novalidate
				onsubmit={(event) => {
					event.preventDefault();
					void submit();
				}}
				class="flex flex-col gap-4"
			>
				<Field>
					<Checkbox id="agree" name="agree" value="on" bind:checked={agreed} />
					<div class="flex flex-col">
						<FieldLabel for="agree">
							I agree to the Terms and Conditions and acknowledge that I have read the Data
							Privacy Notice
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
						class="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
					>
						{busy ? "Accepting and continuing…" : "Accept and continue"}
					</Button>
				</div>
			</form>
		</div>
	</section>
{/if}
