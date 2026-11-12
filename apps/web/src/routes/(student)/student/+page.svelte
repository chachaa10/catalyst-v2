<script lang="ts">
  import RoleDashboard from "../../../components/role-dashboard.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const cards = [
    {
      description: "Your placement shows here after you accept an offer.",
      label: "Active placement",
      value: "0"
    },
    {
      description: "Applications you send to published postings are listed here.",
      label: "Applications",
      value: "0"
    },
    {
      description: "Log hours for the active placement each week.",
      label: "Time entries this week",
      value: "0"
    },
    {
      description: "Send one report for each week of the placement.",
      label: "Weekly reports",
      value: "0"
    }
  ];

  const quickActions = [
    {
      description: "Read the internship postings that the employer published.",
      label: "Browse postings",
      planned: true
    },
    {
      description: "Respond to an offer before the deadline.",
      label: "Review offers",
      planned: true
    },
    {
      description: "Record your hours for the active placement.",
      label: "Log time entry",
      planned: true
    },
    {
      description: "Send the weekly report to the employer and adviser.",
      label: "Submit weekly report",
      planned: true
    }
  ];

  const planned = [
    "Read your evaluation after the employer and adviser submit it.",
    "Follow your OJT progress report for the term.",
    "Withdraw an application before you accept an offer.",
    "Submit a data subject request in the platform."
  ];
</script>

<svelte:head>
  <title>Student dashboard · Catalyst</title>
  <meta
    name="description"
    content="Student dashboard with the active placement, applications, time entries, and weekly reports."
  />
</svelte:head>

<RoleDashboard
  {cards}
  description="Track your OJT application, placement, time entries, and weekly reports in one place. The cards show placeholder values until the OJT lane ships."
  eyebrow="Student dashboard"
  {planned}
  {quickActions}
  scopeLabel={data.actor.scopeType}
  scopeValue={data.actor.scopeId ?? "Not assigned"}
  title="Your OJT record"
/>
