import type { SchoolDocument } from "./document-content.js";

/**
 * The Terms copy that the page shows before the school publishes an approved
 * version in Catalyst. The school confirms the operator name, the effective
 * date, and the contact routes before a pilot with real records.
 */
export const schoolTerms: SchoolDocument = {
  title: "Terms and Conditions",
  version: "1",
  updated: "27 November 2026",
  summary:
    "These Terms cover your use of Catalyst at La Concepcion College. Your account and your OJT records follow school policy.",
  sections: [
    {
      id: "about-these-terms",
      title: "About these Terms",
      paragraphs: [
        "These Terms are an agreement between you and La Concepcion College. They apply when you sign in to Catalyst.",
        "If you do not agree to these Terms, do not use Catalyst. Ask the OJT office for another way to complete your work.",
      ],
      note: "The school adds the legal name of the operator and the effective date.",
    },
    {
      id: "your-account",
      title: "Your account",
      paragraphs: [
        "One account holds one role. If your work needs two roles, ask the OJT office for a second account.",
        "Use only your own account. Keep your sign-in details private. Tell the OJT office at once if another person uses your account.",
      ],
    },
    {
      id: "your-records",
      title: "Your records",
      paragraphs: [
        "Give information that is true and complete. Submit only records that you have the right to share for the OJT process.",
        "Do not submit a false document, and do not sign for another person. A forged signature or a changed form stops the process and can lead to school action.",
      ],
    },
    {
      id: "other-peoples-data",
      title: "Other people's data",
      paragraphs: [
        "You will see records about other people, such as a classmate, an applicant, or a company signer.",
        "Use that data only for your assigned OJT work. Do not copy it, publish it, or pass it to a person who has no right to see it. Keep any copy that you must hold in a secure place.",
      ],
    },
    {
      id: "placement-and-clearance",
      title: "Placement and clearance",
      paragraphs: [
        "An accepted offer or an outside host does not give clearance to start. Your adviser clears your initial folder first.",
        "Send the signed acceptance, the sealed Memorandum of Agreement, and the sealed Student Consent and Release. A returned folder needs a full corrected set.",
        "Catalyst shows a receipt when your send reaches the school. A receipt is not clearance. Wait for the adviser decision.",
      ],
    },
    {
      id: "hours-and-completion",
      title: "Hours and completion",
      paragraphs: [
        "Your adviser records the hours from a signed Weekly Accomplishment Report. Hours are counted once for each signed report.",
        "To correct a signed total, submit a new report with a new supervisor signature. An earlier report and its decision stay in your record.",
        "The Performance Evaluation Form opens at the confirmed hours target for your program. Your adviser signs the form before your supervisor signs it.",
        "Your OJT completes when your adviser accepts your OJT Narrative Report. Your grade stays outside Catalyst and follows school rules.",
      ],
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      paragraphs: ["Use Catalyst for school OJT work only."],
      bullets: [
        "Do not try to open a record that is not assigned to you.",
        "Do not copy data from Catalyst at scale or with automated tools.",
        "Do not upload harmful code, or content that is unlawful or abusive.",
        "Do not share your screen or your session with another person during a private review.",
      ],
    },
    {
      id: "service-changes",
      title: "Service changes",
      paragraphs: [
        "The school can add, change, or pause a Catalyst feature. The school can limit access when a person misuses Catalyst or puts records at risk.",
        "A limit on portal access does not remove any right that the Data Privacy Act gives you.",
      ],
    },
    {
      id: "changes-to-these-terms",
      title: "Changes to these Terms",
      paragraphs: [
        "The school tells you about a material change before the change applies to you. You accept the new version before you continue normal use.",
        "The version and the date at the top of this page show the copy that you read. A new version never changes a signed record.",
      ],
    },
    {
      id: "privacy",
      title: "Privacy",
      paragraphs: [
        "The Privacy Notice explains what the school collects, who reads it, how long the school keeps it, and how to use your rights.",
        "Acceptance of these Terms is not consent to every use of your data.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      paragraphs: [
        "For help with Catalyst, contact the OJT office. For a privacy question or a data rights request, contact the school Data Protection Officer.",
      ],
      note: "The school adds the OJT office contact and the DPO contact.",
    },
  ],
};
