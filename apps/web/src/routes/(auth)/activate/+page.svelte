<script lang="ts">
import PasswordSetup from "#lib/auth/password-setup.svelte";

import type {PageProps} from "./$types";

let {data,form}:PageProps=$props();
</script>
<PasswordSetup activation {data} {form} />