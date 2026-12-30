<script lang="ts">
import {enhance} from "$app/forms"
import {Button} from "#lib/components/ui/button/index.js"

let pending=$state(false)
</script>
<form method="POST" action="?/email" class="flex flex-wrap items-center gap-2" use:enhance={()=>{pending=true;return async({update})=>{await update();pending=false}}}>
<span class="text-sm">Normal announcement email (optional)</span>
{#each ["on","off"] as option (option)}
<Button type="submit" variant="outline" size="sm" name="email" value={option} disabled={pending} aria-busy={pending}>{pending?"Updating…":"Turn "+option}</Button>
{/each}
</form>