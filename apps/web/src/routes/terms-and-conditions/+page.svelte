<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import { Field, FieldDescription, FieldLabel } from "#lib/components/ui/field/index.js";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import { settle } from "#lib/settle.ts";

	import DocumentArticle from "#lib/documents/document-article.svelte";
	import { schoolTerms } from "#lib/documents/terms.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	let busy = $state(false);
</script>

<svelte:head>
	<title>Terms and Conditions · Catalyst</title>
</svelte:head>

<DocumentArticle doc={schoolTerms} />

{#if form?.error}
	<section class="mx-auto w-full max-w-3xl px-4 pt-6">
		<p
			class="mb-4 rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	</section>
{/if}

{#if data.signedIn && data.pendingVersion}
	<section class="mx-auto w-full max-w-3xl px-4 pb-12">
		<div class="rounded-xl border border-border bg-card p-5">
			<form
				novalidate
				method="POST"
				class="flex flex-col gap-4"
				use:enhance={() => {
					busy = true;
					return async ({ result, update }) => {
						if (result.type === "redirect") {
							actionToast({
								text: "Terms accepted. You can continue.",
								tone: "success",
							});
						}
						const outcome = await settle(() => update());
						busy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
					};
				}}
			>
				<Field>
					<Checkbox id="agree" name="agree" value="on" />
					<div class="flex flex-col">
						<FieldLabel for="agree">
							I agree to the Terms and Conditions and acknowledge that I have read the Data
							Privacy Notice
						</FieldLabel>
						<FieldDescription>
							Version {data.pendingVersion}. You must accept before you can use Catalyst.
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
