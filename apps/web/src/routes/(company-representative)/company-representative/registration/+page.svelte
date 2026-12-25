<script lang="ts">
 import {enhance} from '$app/forms';
 import {resolve} from '$app/paths';
 import Building02Icon from '@hugeicons/core-free-icons/Building02Icon';
 import RoleHomeShell from '#lib/features/role-home/components/role-home-shell.svelte';
 import {Button} from '#lib/components/ui/button/index.js';
 import {Input} from '#lib/components/ui/input/index.js';
 import {Label} from '#lib/components/ui/label/index.js';
 import {Checkbox} from '#lib/components/ui/checkbox/index.js';
 import {Textarea} from '#lib/components/ui/textarea/index.js';
 import type {PageProps} from './$types';

 let {data,form}:PageProps=$props();
 const desk=$derived(data.desk);
 const request=$derived(desk.request);
 const correcting=$derived(request?.status==='revision');
 const waiting=$derived(request&&['submitted','reviewing','resubmitted'].includes(request.status));
 const values:Record<string,string>=$derived({...desk.defaults,...desk.submitted,...desk.draft});
 const statuses={submitted:'Submitted',reviewing:'Under review',revision:'Needs revision',resubmitted:'Resubmitted',approved:'Approved',rejected:'Rejected',withdrawn:'Withdrawn'};
 let pending=$state(false);
</script>
<svelte:head><title>Company registration · Catalyst</title></svelte:head>
<RoleHomeShell account={data.account} icon={Building02Icon}>
<section class="grid min-w-0 gap-5 wrap-anywhere">
<h2 class="text-xl font-semibold">Company registration</h2>
{#if form}<p role="alert">{form.message}</p>{/if}
{#if request}
<h3 class="font-semibold">{statuses[request.status]} · {request.reference} · Version {request.revision}</h3>
{#each request.history as event,index (index)}
<article class="grid gap-1 border-l-2 pl-4"><strong>{event.text['message']}</strong>
{#each Object.entries(data.labels) as [key,label] (key)}{#if event.text[key]}<p>{label}: {event.text[key]}</p>{/if}{/each}
<p>{event.text['category']} {event.text['summary']}</p></article>
{/each}
{#if request.status==='rejected'}<p>School contact: {desk.contact}</p>{/if}
{/if}
{#if !desk.blocked && request?.status!=='approved'}
{#if !correcting && !waiting}
<form method="GET" class="grid gap-2"><Label for="search">Search the company directory first</Label><Input id="search" name="search" required minlength={2} value={desk.search}/><Button type="submit">Search companies</Button></form>
{#if desk.search.length>=2}<p>Possible matches do not link your account. Register a separately incorporated subsidiary as a new company.</p>
{#each desk.candidates as candidate,index (index)}<p>{candidate.registeredName} · {candidate.address}</p>{:else}<p>No verified matches.</p>{/each}{/if}
{/if}
{#if desk.search.length>=2 || correcting || waiting}
<h3 class="font-semibold">{correcting?'Correct returned items':waiting?'Prepare a private draft':'Register a new company'}</h3>
{#if waiting}<p>Your submitted package stays unchanged during review.</p>{/if}
<form method="POST" action={`${resolve('company-representative/registration')}?search=${encodeURIComponent(desk.search)}`} enctype="multipart/form-data" class="grid min-w-0 gap-4" use:enhance={()=>{pending=true;return async({update})=>{pending=false;await update({reset:false});};}}>
<Input type="hidden" name="search" value={desk.search}/><Input type="hidden" name="reference" value={request?.reference??''}/><Input type="hidden" name="revision" value={request?.revision??0}/>
{#each Object.entries(data.labels) as [key,label] (key)}
{#if !correcting || request?.history.at(-1)?.text[key]}
<div class="grid min-w-0 gap-2"><Label for={key}>{label}</Label>
{#if key==='branches'}<Textarea id={key} name={key} required value={values[key]??''} placeholder="One branch address per line"/>
{:else if key==='business'||key==='authority'}
<p class="text-sm text-muted-foreground">{key==='business'?'Registration certificate or establishing authority':'Designation or authorization letter'}. JPEG up to 1.2 MB and 4 megapixels.</p>
{#if desk.savedFiles.includes(key)}<p>Draft file retained. Replacement (optional)</p>{/if}
<Input type="file" id={key} name={key} accept="image/jpeg" required={!waiting&&!desk.savedFiles.includes(key)}/>
{:else}<Input id={key} name={key} type={key==='contactEmail'?'email':'text'} required value={values[key]??(key==='companyName'?desk.search:'')}/>{/if}
</div>
{/if}
{/each}
{#if !waiting}<div class="flex gap-2"><Checkbox id="declare" name="declare" required/><Label for="declare">I declare that these records are authentic and I am authorized to represent this company.</Label></div>
<Button type="submit" disabled={pending} aria-busy={pending}>{pending?'Submitting…':correcting?'Resubmit registration':'Submit registration'}</Button>{/if}
<Button type="submit" name="intent" value="draft" formnovalidate variant="outline" disabled={pending} aria-busy={pending}>{pending?'Saving…':'Save private draft'}</Button>
</form>
{/if}
{/if}
</section>
</RoleHomeShell>
