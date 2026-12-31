<script lang="ts">
 import {enhance} from "$app/forms";
 import {Button} from "#lib/components/ui/button/index.js";
 import {Field,FieldLabel} from "#lib/components/ui/field/index.js";
 import {Textarea} from "#lib/components/ui/textarea/index.js";
 import {settle} from "#lib/settle.ts";
 import type {loadCorrections} from "#lib/server/correction-review.server.ts";
 import FeedbackState from "#lib/components/shared/feedback-state.svelte";
 import PageHeader from "#lib/components/shared/page-header.svelte";


 interface Props {
 queue:Awaited<ReturnType<typeof loadCorrections>>["queue"];
 form:{error?:string|undefined;message?:string;slug?:string}|null;
 }

 let {queue,form}:Props=$props();
 let pending=$state("");
</script>
<div class="mx-auto flex w-full max-w-3xl flex-col gap-5">
<PageHeader title="Account corrections" description="Review proposed changes against the account holder’s records." />
{#if form?.error}
<FeedbackState kind="error" title="The decision could not be recorded" description={form.error} />
{:else if form?.message}
<p role="status" class="rounded-xl bg-state-success-soft p-4 text-state-success-ink">{form.message}</p>
{/if}
{#if !queue.ok}
<FeedbackState kind="error" title="Could not load corrections" description={queue.message} />
{:else}
{#each queue.value as item (item.slug)}
<section class="grid gap-4 rounded-xl border bg-card p-5">
<h2 class="text-lg font-semibold">{item.name}</h2>
<p class="text-sm text-muted-foreground">{item.reason}</p>
<dl class="grid gap-2">
{#each item.changes as change (change.field)}
<div class="grid gap-1 border-t pt-2 sm:grid-cols-3">
<dt class="font-medium">{change.label}</dt>
<dd class="break-words sm:col-span-2">{change.previous || "Not set"} → {change.proposed || "Not set"}</dd>
</div>
{/each}
</dl>
<form class="grid gap-4" method="POST" novalidate use:enhance={()=>{pending=item.slug;return async({update})=>{const result=await settle(()=>update());pending="";if(!result.ok){throw result.error;}};}}>
<input type="hidden" name="slug" value={item.slug} />
<Field>
<FieldLabel for={item.slug}>Explanation for the account holder</FieldLabel>
<Textarea id={item.slug} name="reason" required minlength={10} maxlength={1000} aria-invalid={form?.slug===item.slug && Boolean(form.error)} />
{#if form?.slug===item.slug && form.error}<p class="text-sm text-state-danger-ink">{form.error}</p>{/if}
</Field>
<div class="flex flex-wrap gap-2">
{#each [{label:"Approve",value:"approved"},{label:"Ask for clarification",value:"under_review"},{label:"Reject",value:"rejected"}] as option (option.value)}
<Button type="submit" name="decision" value={option.value} disabled={pending!==""} aria-busy={pending===item.slug} variant={option.value==="approved"?"default":"outline"}>{pending===item.slug?"Recording…":option.label}</Button>
{/each}
</div>
</form>
</section>
{:else}
<FeedbackState kind="empty" title="No corrections await your review" />
{/each}
{/if}
</div>
