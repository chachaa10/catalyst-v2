<script lang="ts">
  /**
   * The live region announces the result of an action to a screen reader.
   * It stays in the page and changes only its text, so the reader speaks it.
   */
  let {
    message = "",
  }: {
    message?: string;
  } = $props();
</script>

<p role="status" aria-live="polite" class="sr-only">{message}</p>
