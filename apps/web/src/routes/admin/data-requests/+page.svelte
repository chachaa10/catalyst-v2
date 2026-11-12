<script lang="ts">
  import EmptyState from "#lib/ui/empty-state.svelte";
  import Notice from "#lib/ui/notice.svelte";
  import PageHeader from "#lib/ui/page-header.svelte";
  import Panel from "#lib/ui/panel.svelte";
</script>

<svelte:head>
  <title>Data requests · Admin · Catalyst</title>
  <meta name="description" content="Student data access and deletion requests." />
</svelte:head>

<div class="space-y-8">
  <PageHeader
    icon="inbox"
    accent="amber"
    title="Data requests"
    description="Review student requests for data access and deletion."
  />

  <Notice tone="warning">
    Data request tools are not connected yet. This page is a preview.
  </Notice>

  <Panel>
    <EmptyState
      title="No open requests."
      description="Student requests appear here after the data request feature is connected."
    />
  </Panel>
</div>
