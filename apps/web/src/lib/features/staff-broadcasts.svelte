<script lang="ts">
let {posts}:{posts:{slug:string;title:string;body:string;edited:boolean;important:boolean}[]|null}=$props()
</script>
{#if posts===null}<p role="alert">School announcements could not load.</p>
{:else if posts.length>0}
<section class="grid gap-3"><h2 class="text-lg font-semibold">School announcements</h2>
{#each posts as post (post.slug)}
<article class="rounded-lg border bg-card p-4"><h3 class="font-semibold">{post.title}{post.important?" · Important":""}{post.edited?" · Edited":""}</h3><p class="whitespace-pre-wrap">{post.body}</p></article>
{/each}</section>{/if}