<script lang="ts">
 import {onMount} from 'svelte';
 import {toast} from 'svelte-sonner';
 import { enhance } from '$app/forms';
 import { resolve } from '$app/paths';
 import ShieldCheckIcon from '@hugeicons/core-free-icons/ShieldCheckIcon';
 import RoleHomeShell from '#lib/features/role-home/components/role-home-shell.svelte';
 import { Button } from '#lib/components/ui/button/index.js';
 import { Input } from '#lib/components/ui/input/index.js';
 import * as Select from '#lib/components/ui/select/index.js';
 import { Label } from '#lib/components/ui/label/index.js';
 import type { PageProps } from './$types';

 let {data,form}:PageProps=$props();
 let pending=$state('');

 onMount(()=>{if(data.outcome){toast.success(data.outcome);}});

 const views={all:'All requests',unassigned:'Unassigned',mine:'My reviews',revision:'Awaiting revision',resubmitted:'Resubmitted',completed:'Completed'};
 const kinds={registration:'New company registration',proposal:'Student external host proposal',claim:'Company claim',replacement:'Representative replacement',change:'Protected change',renewal:'Document renewal'};
 const statuses={submitted:'Submitted',reviewing:'Under review',revision:'Awaiting revision',resubmitted:'Resubmitted',approved:'Approved',rejected:'Rejected',withdrawn:'Withdrawn'};
 const choices=(values:Record<string,string>)=>Object.entries(values).map(([value,label])=>({value,label}));
 const date=new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'});
</script>
<svelte:head><title>Verification queue · Catalyst</title></svelte:head>
<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
<section class="grid min-w-0 gap-5">
<h2 class="text-xl font-semibold">Verification queue</h2>
{#if data.queue}
<nav aria-label="Verification views" class="flex flex-wrap gap-2">
{#each choices(views) as item (item.value)}
<Button href={`${resolve("auditor/queue")}?${new URLSearchParams({...data.filters,view:item.value})}`} variant={data.queue.view===item.value?'default':'outline'} aria-current={data.queue.view===item.value?'page':undefined}>{item.label}</Button>
{/each}
</nav>
<form method="GET" class="flex flex-wrap items-end gap-3">
<Input type="hidden" name="view" value={data.queue.view}/>
{#each [{name:'kind',label:'Request type',items:choices(kinds)},{name:'status',label:'Status',items:choices(statuses)},{name:'assigned',label:'Assigned Auditor',items:data.queue.auditors.map(a=>({value:a.id,label:a.name}))}] as field (field.name)}
<div class="grid gap-2"><Label for={field.name}>{field.label} (optional)</Label>
<Select.Root type="single" name={field.name} value={data.filters[field.name]??''} items={field.items}><Select.Trigger id={field.name}><Select.Value placeholder="Any"/></Select.Trigger><Select.Content>{#each field.items as item (item.value)}<Select.Item value={item.value}>{item.label}</Select.Item>{/each}</Select.Content></Select.Root></div>
{/each}
<div class="grid gap-2"><Label for="date">Submission date (optional)</Label><Input type="date" id="date" name="date" value={data.filters["date"]??''}/></div>
<Button type="submit">Apply filters</Button><Button variant="link" href={`${resolve("auditor/queue")}?view=${data.queue.view}`}>Clear filters</Button>
</form>
{#if form}<p role="status">{form.message}</p>{/if}
{#each data.queue.rows as row (row.reference)}
<article class="grid gap-2 border-t py-4 text-sm wrap-anywhere">
<h3 class="text-base font-semibold">{row.companyName} · {row.reference}</h3>
<p>{kinds[row.kind]} · {date.format(row.submittedAt)} · Waiting time: {row.waitingDays} days</p>
<p>{row.organizationType} · {row.industry} · {row.city}, {row.province}</p>
<p>{row.missing.length?`Missing: ${row.missing.join(', ')}`:'Complete'} · Possible duplicates: {row.duplicates.join(', ')||'None'}</p>
{#if row.myStatus}<p>{statuses[row.myStatus]}</p>{/if}
{#if (row.kind==='registration'||row.kind==='proposal') && (row.myStatus==='reviewing'||row.myStatus==='resubmitted')}
<Button href={`${resolve('auditor/registration')}?reference=${encodeURIComponent(row.reference)}`}>{row.kind==='proposal'?'Review external host':'Review registration'}</Button>
{/if}
{#if row.kind==='renewal' && (row.myStatus==='reviewing'||row.myStatus==='resubmitted')}
<Button href={`${resolve('auditor/evidence')}?reference=${encodeURIComponent(row.reference)}`}>Review renewal</Button>
{/if}
{#if ['claim','replacement','change'].includes(row.kind) && (row.myStatus==='reviewing'||row.myStatus==='resubmitted')}
<Button href={`${resolve('auditor/authority')}?reference=${encodeURIComponent(row.reference)}`}>Review request</Button>
{/if}
{#if row.claimable}
<form method="POST" action={resolve("auditor/queue")} use:enhance={()=>{pending=row.reference;return async({update})=>{pending='';await update();};}}>
<Input type="hidden" name="reference" value={row.reference}/><Button type="submit" disabled={pending!==''} aria-busy={pending===row.reference}>{pending===row.reference?'Claiming…':'Claim request'}</Button>
</form>
{/if}
</article>
{:else}<p>No requests match this view.</p>{/each}
{:else}<p role="alert">Could not load the queue. Check your filters.</p><Button href={resolve('auditor/queue')}>Retry without filters</Button>{/if}
</section>
</RoleHomeShell>
