<script lang="ts">
  import EmptyState from "#lib/ui/empty-state.svelte";
  import Notice from "#lib/ui/notice.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
</script>

<svelte:head>
  <title>Archive · Admin · Catalyst</title>
  <meta name="description" content="Archive of closed academic records." />
</svelte:head>

<div class="space-y-8">
  <PageHeader
    icon="archive"
    accent="amber"
    title="Archive"
    description="Review closed terms, sections, and partner records."
  />

  <Notice tone="info">
    Archive tools are not connected yet. This page is a preview.
  </Notice>

  <Panel>
    <EmptyState
      title="No archived records."
      description="Closed records appear here after the archive feature is connected."
    />
  </Panel>
</div>
