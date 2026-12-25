<script lang="ts">
 import {enhance} from '$app/forms';
 import {resolve} from '$app/paths';
 import ShieldCheckIcon from '@hugeicons/core-free-icons/ShieldCheckIcon';
 import RoleHomeShell from '#lib/features/role-home/components/role-home-shell.svelte';
 import {Button} from '#lib/components/ui/button/index.js';
 import {Input} from '#lib/components/ui/input/index.js';
 import {Label} from '#lib/components/ui/label/index.js';
 import {Checkbox} from '#lib/components/ui/checkbox/index.js';
 import {Textarea} from '#lib/components/ui/textarea/index.js';
 import * as RadioGroup from '#lib/components/ui/radio-group/index.js';
 import * as Select from '#lib/components/ui/select/index.js';
 import type {PageProps} from './$types';

 let {data,form}:PageProps=$props();
 const review=$derived(data.review);
 let selected=$state('companyName');
 const file=$derived(['fullName','jobTitle','authority'].includes(selected)?'authority':'business');
 let pending=$state(false);
 let decision=$state('');
 const decisions=$derived([{value:'approve',label:review.proposal?'Verify host':'Approve company and authority'},{value:'revision',label:review.proposal?'Return for correction':'Return whole package'},{value:'reject',label:review.proposal?'Reject host':'Reject registration'}]);
 const categories=$derived(data.categories.filter(value=>!review.proposal||value!=='Invalid authority').map(value=>({value,label:value})));
</script>
<svelte:head><title>Review registration · Catalyst</title></svelte:head>
<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
<section class="grid min-w-0 gap-5 wrap-anywhere">
<h2 class="text-xl font-semibold">{review.proposal?'Review external host':'Review registration'} · Version {review.revision}</h2>
<p>{review.reference} · {review.missing.length?'Incomplete package':'Complete package'}{#if !review.proposal} · Declaration: {review.fields['declaration']}{/if}</p>
{#each review.history as event,index (index)}<article class="border-l-2 pl-3"><strong>Revision {index+1}</strong>{#each Object.entries(data.labels) as [key,label] (key)}{#if event[key]}<p>{label}: {event[key]}</p>{/if}{/each}<p>{event['summary']}</p></article>{/each}
<form method="POST" enctype="multipart/form-data" action={`${resolve('auditor/registration')}?reference=${encodeURIComponent(review.reference)}`} class="grid min-w-0 gap-4" use:enhance={()=>{pending=true;return async({update})=>{pending=false;await update();};}}>
<Input type="hidden" name="reference" value={review.reference}/><Input type="hidden" name="revision" value={review.revision}/>
<div class="flex flex-wrap gap-2">{#each Object.entries(data.labels) as [key,label] (key)}<Button type="button" variant={selected===key?'default':'outline'} aria-pressed={selected===key} onclick={()=>selected=key}>{label}</Button>{/each}</div>
<div class="grid min-w-0 gap-4 lg:grid-cols-2">
<div>{#each Object.entries(data.labels) as [key,label] (key)}<div hidden={selected!==key}><h3 class="font-semibold">{label}</h3>{#if key!==file}<p class="my-3 whitespace-pre-line">{review.fields[key]}</p>{/if}<Label for={key}>Feedback for {label} (optional unless returned)</Label><Textarea id={key} name={key}/></div>{/each}</div>
<figure><figcaption>{data.labels[file]} preview</figcaption><img class="h-96 w-full object-contain" src={`${resolve('auditor/registration/preview')}?${new URLSearchParams({reference:review.reference,revision:String(review.revision),item:file})}`} alt={data.labels[file]}/></figure>
</div>
{#if review.proposal}
{#each review.reviews as record (record.revision)}<p>Version {record.revision} · {record.source} · {record.notes}</p>{/each}
<h3 class="font-semibold">Private verification record</h3>
<p>To verify this business, record your findings and provide an official reference or an additional document. Only the host becomes eligible. The adviser reviews placement evidence separately.</p>
<Label for="source">Official source reference (optional with document)</Label><Input id="source" name="source" maxlength={1000}/>
<Label for="evidence">Supporting JPEG (optional with reference, up to 1.2 MB)</Label><Input id="evidence" type="file" name="evidence" accept="image/jpeg"/>
<Label for="notes">Verification notes (optional unless approving)</Label><Textarea id="notes" name="notes" required={decision==="approve"} maxlength={4000}/>
{/if}
<h3 id="decision" class="font-semibold">{review.proposal?'Business verification':'Combined decision'}</h3>
<RadioGroup.Root aria-labelledby="decision" name="decision" required bind:value={decision}>
{#each decisions as item (item.value)}<div class="flex items-center gap-2"><RadioGroup.Item id={item.value} value={item.value} disabled={item.value==='approve'&&review.missing.length>0}/><Label for={item.value}>{item.label}</Label></div>{/each}
</RadioGroup.Root>
{#if decision==='reject'}<Label for="category">Reason category</Label><Select.Root type="single" required name="category" items={categories}><Select.Trigger id="category"><Select.Value placeholder="Choose reason"/></Select.Trigger><Select.Content>{#each categories as item (item.value)}<Select.Item value={item.value}>{item.label}</Select.Item>{/each}</Select.Content></Select.Root>{/if}
<Label for="summary">{decision==='reject'?'Explanation':'Summary (optional)'}</Label><Textarea id="summary" name="summary" required={decision==='reject'}/>
{#if form}<p role="alert">{form.message}</p>{/if}
{#key decision}<div class="flex gap-2"><Checkbox id="confirm" name="confirm" required disabled={!decision}/><Label for="confirm">{review.proposal?'Confirm this host decision':'Confirm this decision for company legitimacy and representative authority'}</Label></div>{/key}
<Button type="submit" disabled={pending||!decision} aria-busy={pending}>{pending?'Recording…':'Record decision'}</Button>
</form>
</section>
</RoleHomeShell>
