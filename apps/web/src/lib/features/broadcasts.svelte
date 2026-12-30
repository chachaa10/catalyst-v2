<script lang="ts">
import {Checkbox} from "#lib/components/ui/checkbox/index.js"
import {enhance} from "$app/forms"
import {Button} from "#lib/components/ui/button/index.js"
import {Input} from "#lib/components/ui/input/index.js"
import {Label} from "#lib/components/ui/label/index.js"
import {Textarea} from "#lib/components/ui/textarea/index.js"
import EmailOptions from "#lib/features/broadcast-email.svelte"

interface Post {title:string;body:string;important:boolean;edited:boolean;slug:string;audience:string}

let {audiences,posts,form}:{audiences:{id:string;label:string}[];posts:Post[];form:null|{message?:string;problem?:string}}=$props()
let pending=$state("")
let times=$state<Record<string,string>>({})
let selected=$state<Post|null>(null)
</script>
<div class="mx-auto grid max-w-3xl gap-6 p-5">
<h1 class="text-2xl font-semibold">Announcements</h1>
{#if form?.problem}<p role="alert" class="text-destructive">{form.problem}</p>{:else if form?.message}<p role="status">{form.message}</p>{/if}
{#if audiences.length===0}<p>No active program assignment is available.</p>{/if}
{#each audiences as audience (audience.id)}
{#if !selected || selected.audience===audience.id}
{#key selected}
<form class="grid gap-3 rounded-xl border bg-card p-5" method="POST" action="?/publish" use:enhance={()=>{pending=audience.id;return async({update})=>{await update({reset:false});pending=""}}}>
<h2 class="font-semibold">{selected?"Edit announcement":"Publish to "+audience.label}</h2>
<Input type="hidden" name="audience" value={audience.id}/>
{#if selected}<Input type="hidden" name="slug" value={selected.slug}/>{/if}
<Label for={"title-"+audience.id}>Title</Label>
<Input id={"title-"+audience.id} name="title" required minlength={3} maxlength={200} value={selected?.title??""}/>
<Label for={"body-"+audience.id}>Message</Label>
<Textarea id={"body-"+audience.id} name="body" required maxlength={10000} value={selected?.body??""}/>
{#if selected}
{#if selected.important}<Input type="hidden" name="important" value="on"/>{/if}
{:else}
<Label for={"when-"+audience.id}>Publish at (optional) · Manila time</Label>
<Input id={"when-"+audience.id} type="datetime-local" name="publishAt" bind:value={times[audience.id]}/>
<Label for={"important-"+audience.id}><Checkbox id={"important-"+audience.id} name="important" value="on"/> Important (optional) · Email everyone in this audience</Label>
{/if}
<div class="flex gap-2"><Button type="submit" disabled={pending!==""} aria-busy={pending===audience.id}>{pending===audience.id?(selected?"Updating…":times[audience.id]?"Scheduling…":"Publishing…"):(selected?"Update announcement":times[audience.id]?"Schedule announcement":"Publish now")}</Button>
{#if selected}<Button type="button" variant="outline" onclick={()=>selected=null}>Done editing</Button>{/if}</div>
</form>
{/key}
{/if}
{/each}
<EmailOptions/>
<h2 class="text-lg font-semibold">Your published announcements</h2>
{#each posts as post (post.slug)}
<article class="grid gap-2 border-t py-4"><h3 class="font-semibold">{post.title}{post.important?" · Important":""}{post.edited?" · Edited":""}</h3><p class="whitespace-pre-wrap">{post.body}</p><Button class="justify-self-start" variant="outline" onclick={()=>selected=post}>Edit</Button></article>
{:else}<p>No published announcements yet.</p>{/each}
</div>