export interface Listing {
  id: string;
  company: string;
  role: string;
  location: string;
  setup: string;
  initials: string;
  tint: string;
  ink: string;
  schedule: string;
  responsibilities: string[];
  skills: string[];
  allowance: number;
  slots: number;
  deadline: string;
  start: string;
  daysAgo: number;
  description: string;
  industry: string;
  recommended: boolean;
  match: string;
  qualification: string;
}

export const listings: Listing[] = [
  {
    id: "northline",
    company: "Northline Studio",
    role: "Web development intern",
    location: "Quezon City",
    setup: "Onsite",
    initials: "NS",
    tint: "var(--state-info-soft)",
    ink: "var(--state-info-ink)",
    schedule: "Monday to Friday, 8:00 AM to 5:00 PM",
    responsibilities: [
      "Build and maintain pages for client websites.",
      "Review pull requests and write short handoff notes.",
      "Join the weekly design and engineering check-in.",
    ],
    skills: ["HTML", "CSS", "TypeScript", "Svelte"],
    allowance: 500,
    slots: 3,
    deadline: "Dec 18, 2026",
    start: "Jan 11, 2027",
    daysAgo: 2,
    description:
      "Northline Studio builds marketing sites for local brands and needs an intern to help ship page updates each sprint. You will pair with a senior developer on client work and present your changes in the Friday review.",
    industry: "Creative technology",
    recommended: true,
    match:
      "This web development role fits your IT program. Your documentation skills will help with handoff notes.",
    qualification:
      "Second-year CS or IT student with at least one shipped web project.",
  },
  {
    id: "fieldnote",
    company: "Fieldnote Systems",
    role: "IT support intern",
    location: "Caloocan",
    setup: "Onsite",
    initials: "FS",
    tint: "var(--state-success-soft)",
    ink: "var(--state-success-ink)",
    schedule: "Monday to Friday, 8:00 AM to 4:00 PM",
    responsibilities: [
      "Log and triage help desk tickets.",
      "Set up workstations for new staff.",
      "Write short guides for common requests.",
    ],
    skills: ["Troubleshooting", "Windows", "Documentation"],
    allowance: 350,
    slots: 2,
    deadline: "Dec 20, 2026",
    start: "Jan 11, 2027",
    daysAgo: 4,
    description:
      "Fieldnote Systems supports small clinics across the city and needs help keeping their workstations running. You will handle tier-one tickets in the morning and turn repeated fixes into short guides for the staff.",
    industry: "Business technology",
    recommended: true,
    match:
      "This IT support role fits your BS Information Technology program. Your documentation skills will help turn repeated fixes into short staff guides.",
    qualification:
      "IT or computer engineering student familiar with Windows setup and basic networking.",
  },
  {
    id: "pixel-grove",
    company: "Pixel Grove",
    role: "Design intern",
    location: "Manila",
    setup: "Onsite",
    initials: "PG",
    tint: "var(--state-warning-soft)",
    ink: "var(--state-warning-ink)",
    schedule: "Tuesday to Saturday, 10:00 AM to 6:00 PM",
    responsibilities: [
      "Prepare layout drafts for social campaigns.",
      "Maintain the shared component library.",
      "Record design decisions in the team wiki.",
    ],
    skills: ["Figma", "Layout", "Design systems"],
    allowance: 0,
    slots: 2,
    deadline: "Dec 15, 2026",
    start: "Jan 6, 2027",
    daysAgo: 6,
    description:
      "Pixel Grove designs campaign kits for food and lifestyle clients and is looking for an intern to draft social layouts. You will work in Figma alongside the design lead and help keep the shared component library tidy.",
    industry: "Design studio",
    recommended: false,
    match:
      "This design role draws on your documentation skills for the team wiki, though the layout drafts rely on Figma.",
    qualification:
      "Design or multimedia student with a portfolio of at least three layout projects.",
  },
  {
    id: "lumen-health",
    company: "Lumen Health",
    role: "Frontend engineering intern",
    location: "Makati",
    setup: "Onsite",
    initials: "LH",
    tint: "var(--state-info-soft)",
    ink: "var(--state-info-ink)",
    schedule: "Monday to Friday, 9:00 AM to 6:00 PM",
    responsibilities: [
      "Build patient-facing forms from approved designs.",
      "Fix accessibility issues found in review.",
      "Add unit tests for shared form components.",
    ],
    skills: ["React", "TypeScript", "Accessibility", "Testing"],
    allowance: 600,
    slots: 2,
    deadline: "Dec 19, 2026",
    start: "Jan 4, 2027",
    daysAgo: 1,
    description:
      "Lumen Health builds appointment tools for clinics and needs an intern on its patient portal team. You will turn approved designs into accessible forms and help the team catch issues before each release.",
    industry: "Health technology",
    recommended: true,
    match:
      "This frontend engineering role fits your BS Information Technology program. Your documentation skills will help with review notes on accessible forms.",
    qualification:
      "Third-year CS or IT student who has built a React app with TypeScript.",
  },
  {
    id: "cobalt-qa",
    company: "Cobalt QA",
    role: "Quality assurance intern",
    location: "Mandaluyong",
    setup: "Onsite",
    initials: "CQ",
    tint: "var(--state-warning-soft)",
    ink: "var(--state-warning-ink)",
    schedule: "Monday to Friday, 8:30 AM to 5:30 PM",
    responsibilities: [
      "Write and run test cases for new builds.",
      "Report bugs with clear steps to reproduce.",
      "Check fixes against the original test case.",
    ],
    skills: ["Manual testing", "Bug reports", "Test cases"],
    allowance: 400,
    slots: 3,
    deadline: "Dec 21, 2026",
    start: "Jan 6, 2027",
    daysAgo: 3,
    description:
      "Cobalt QA tests mobile apps for local clients before each launch and needs interns on two release teams. You will write test cases from the brief and report bugs with steps the developers can follow.",
    industry: "Software testing",
    recommended: true,
    match:
      "This QA role fits your documentation skills, which will help with clear bug reports and test case write-ups.",
    qualification:
      "CS or IT student who has written test cases and can describe bugs in plain steps.",
  },
  {
    id: "riverstone",
    company: "Riverstone Analytics",
    role: "Data analyst intern",
    location: "Taguig",
    setup: "Onsite",
    initials: "RA",
    tint: "var(--state-success-soft)",
    ink: "var(--state-success-ink)",
    schedule: "Monday to Friday, 9:00 AM to 5:00 PM",
    responsibilities: [
      "Clean and check weekly sales extracts.",
      "Build simple charts for the client report.",
      "Document each step of the analysis.",
    ],
    skills: ["SQL", "Spreadsheets", "Data cleaning"],
    allowance: 550,
    slots: 2,
    deadline: "Dec 17, 2026",
    start: "Jan 11, 2027",
    daysAgo: 5,
    description:
      "Riverstone Analytics prepares weekly sales reports for retail clients and needs an intern to help clean the raw extracts. You will check the data, build a few charts, and write down how each figure was reached.",
    industry: "Data services",
    recommended: true,
    match:
      "This data analyst role fits your documentation skills, which will help record how each figure was reached.",
    qualification:
      "Statistics, CS, or business student comfortable with SQL and spreadsheets.",
  },
  {
    id: "bayan-networks",
    company: "Bayan Networks",
    role: "Networking intern",
    location: "Pasig",
    setup: "Onsite",
    initials: "BN",
    tint: "var(--state-neutral-soft)",
    ink: "var(--state-neutral-ink)",
    schedule: "Monday to Friday, 8:00 AM to 4:00 PM",
    responsibilities: [
      "Label and document network cables in the server room.",
      "Assist with router configuration under supervision.",
      "Track open tickets for branch connections.",
    ],
    skills: ["TCP/IP", "Routers", "Documentation"],
    allowance: 450,
    slots: 2,
    deadline: "Dec 22, 2026",
    start: "Jan 13, 2027",
    daysAgo: 7,
    description:
      "Bayan Networks installs and maintains connections for branch offices around Metro Manila. You will spend part of the week in the server room and the rest helping the lead engineer document each site.",
    industry: "Network infrastructure",
    recommended: false,
    match:
      "This networking role fits your BS Information Technology program. Your documentation and time tracking skills will help with site records and open tickets.",
    qualification:
      "IT or computer engineering student who has configured a router in a lab.",
  },
  {
    id: "ardent-systems",
    company: "Ardent Systems",
    role: "Backend engineering intern",
    location: "San Juan",
    setup: "Onsite",
    initials: "AS",
    tint: "var(--state-info-soft)",
    ink: "var(--state-info-ink)",
    schedule: "Monday to Friday, 9:00 AM to 6:00 PM",
    responsibilities: [
      "Add endpoints to the internal payments service.",
      "Write tests for the endpoints you add.",
      "Review logs during the daily stand-up.",
    ],
    skills: ["Node.js", "PostgreSQL", "APIs"],
    allowance: 650,
    slots: 1,
    deadline: "Dec 16, 2026",
    start: "Jan 4, 2027",
    daysAgo: 2,
    description:
      "Ardent Systems maintains a payments service used by small merchants and has room for one backend intern in January. You will add endpoints with tests and help the team read logs during the daily stand-up.",
    industry: "Financial technology",
    recommended: true,
    match:
      "This backend engineering role fits your BS Information Technology program. Your documentation skills will help describe the endpoints you add.",
    qualification:
      "Third-year CS student who has built an API backed by a relational database.",
  },
  {
    id: "sprout-collective",
    company: "Sprout Collective",
    role: "Marketing intern",
    location: "Marikina",
    setup: "Onsite",
    initials: "SC",
    tint: "var(--state-warning-soft)",
    ink: "var(--state-warning-ink)",
    schedule: "Monday to Friday, 10:00 AM to 6:00 PM",
    responsibilities: [
      "Draft captions for the weekly content calendar.",
      "Track campaign replies in the shared sheet.",
      "Help set up the sample table for launch events.",
    ],
    skills: ["Copywriting", "Social media", "Campaign tracking"],
    allowance: 0,
    slots: 4,
    deadline: "Dec 23, 2026",
    start: "Jan 18, 2027",
    daysAgo: 8,
    description:
      "Sprout Collective runs launch campaigns for local consumer brands and needs an intern to draft captions and track replies. You will work from the weekly content calendar and help prepare samples for two launch events.",
    industry: "Consumer brands",
    recommended: false,
    match:
      "This marketing role fits your time tracking skills, which will help with tracking campaign replies in the shared sheet.",
    qualification:
      "Communications, marketing, or related student with three or more written samples.",
  },
];
