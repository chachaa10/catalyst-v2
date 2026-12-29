<script lang="ts">
import Broadcasts from "#lib/features/broadcasts.svelte"
import type {PageProps} from "./$types"

let {data,form}:PageProps=$props()
</script>
<svelte:head><title>Announcements · Catalyst</title></svelte:head>
<Broadcasts {...data} {form} />