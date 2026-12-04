<script lang="ts">
  
  let {
    message = "",
  }: {
    message?: string;
  } = $props();
</script>

<p role="status" aria-live="polite" class="sr-only">{message}</p>
