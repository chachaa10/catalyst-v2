<script lang="ts">
import ReviewQueue from "#lib/features/admin/components/correction-review.svelte";
import type {PageProps} from "./$types";


let {data,form}:PageProps=$props();
</script>
<svelte:head><title>Account corrections · Catalyst</title></svelte:head>
<ReviewQueue queue={data.queue} {form} />
