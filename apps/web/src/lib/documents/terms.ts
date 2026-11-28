import type { SchoolDocument } from "./document-content.js";

/**
 * The Terms copy that the page shows before the School publishes an approved
 * version in Catalyst. The School fills each bracketed field and approves the
 * text before a pilot with real records.
 */
export const schoolTerms: SchoolDocument = {
  title: "Terms and Conditions",
  version: "1.0",
  updated: "27 November 2026",
  summary:
    "These Terms govern your use of Catalyst at La Concepcion College. The School academic rules also apply to your internship.",
  sections: [
    {
      id: "agreement",
      title: "Agreement to these Terms",
      paragraphs: [
        "These Terms are an agreement between you and La Concepcion College. They take effect when you sign in to Catalyst.",
        "These Terms sit beside the School rules for internships, the Student Handbook, and the Data Privacy Act of 2012. If a School rule conflicts with these Terms, the School rule applies.",
        "If you do not agree to these Terms, do not use Catalyst. Ask the OJT office for another way to complete your work.",
      ],
    },
    {
      id: "definitions",
      title: "Definitions",
      paragraphs: ["These words keep one meaning in these Terms."],
      bullets: [
        "Catalyst: the Catalyst Internship Portal of La Concepcion College.",
        "School: La Concepcion College, the operator of Catalyst.",
        "User: a person with a Catalyst account.",
        "Student: a User who completes an internship for a program of the School.",
        "Employer: a User who represents a company that offers an internship.",
        "OJT Adviser: the faculty User who reviews a Student placement and completion.",
        "Company Auditor: the School User who decides a company Review Request.",
        "Administrator: the School User who manages terms, rosters, access, and assignments.",
        "Records: the files, decisions, and totals that Catalyst holds for an internship.",
        "Placement clearance: the written decision that permits a Student to start the internship.",
      ],
    },
    {
      id: "accounts",
      title: "Accounts and access",
      paragraphs: [
        "One account holds one role. If your work needs two roles, ask the OJT office for a second account.",
        "Give accurate account details, and keep them current. Use only your own account.",
        "Keep your sign-in details private. Do not share a session or a screen during a private review.",
        "Tell the OJT office at once if another person uses your account without permission.",
        "The School can suspend or limit an account to protect records or other Users. A limit on portal access does not remove a right that the law gives you.",
      ],
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      paragraphs: [
        "Use Catalyst for School internship work only. The School does not permit the following acts.",
      ],
      bullets: [
        "Try to open a record that is not assigned to you.",
        "Copy data from Catalyst at scale or with automated tools.",
        "Upload harmful code, or content that is unlawful, abusive, or false.",
        "Sign for another person, or alter a signed document.",
        "Interfere with the service, or test it without written permission.",
        "Use another person's data for a purpose outside your assigned work.",
      ],
    },
    {
      id: "student-terms",
      title: "Student responsibilities",
      paragraphs: [
        "Send a true and complete initial folder. The folder holds the signed acceptance, the sealed Memorandum of Agreement, and the sealed Student Consent and Release.",
        "An accepted offer or an outside host does not give clearance to start. Your Adviser clears the folder first, and a returned folder needs a full corrected set.",
        "A receipt shows that your send reached the School. A receipt is not clearance.",
        "Your Adviser records hours from a signed Weekly Accomplishment Report. Hours count once for each signed report.",
        "To correct a signed total, submit a new report with a new supervisor signature. The earlier report and its decision stay in your record.",
        "The Performance Evaluation Form opens at the confirmed hours target for your program. Your Adviser signs it before your supervisor signs it.",
        "Your internship completes when your Adviser accepts your OJT Narrative Report. Your grade stays outside Catalyst.",
      ],
    },
    {
      id: "employer-terms",
      title: "Employer responsibilities",
      paragraphs: [
        "Publish only openings that exist, and describe them accurately. Keep the place, the schedule, and the deadline current.",
        "Answer each application that your queue holds. Give a reason when you decline an applicant.",
        "An offer is an invitation to start the School clearance process. It is not placement clearance.",
        "Read only the Files that an applicant submits, and the records of students hosted by your company. Do not ask for a clearance folder, a journal, or a Narrative Report.",
        "Keep company and representative evidence current. A pending or returned Review Request blocks publication.",
      ],
    },
    {
      id: "school-decisions",
      title: "School decisions",
      paragraphs: [
        "The Adviser decides clearance, counted hours, and completion for the assigned Student. The Company Auditor decides company and representative Review Requests.",
        "The School can correct a record that a mistake or a misuse affected. It keeps the earlier decision and the reason for the correction.",
        "For help with a decision, contact the OJT office. The School grievance process applies.",
      ],
    },
    {
      id: "fees",
      title: "Fees",
      paragraphs: [
        "The School does not charge a User for access to Catalyst.",
        "An employer and a Student agree on any internship allowance outside Catalyst. The School does not collect it.",
      ],
    },
    {
      id: "availability",
      title: "Availability and changes",
      paragraphs: [
        "The School aims to keep Catalyst available during school hours. Maintenance, an outage, or a security event can interrupt access.",
        "The School can add, change, or retire a feature. It gives notice when a change affects your records or your work.",
        "Keep your own copy of a document that you need outside Catalyst, such as a signed form that the School released to you.",
      ],
    },
    {
      id: "intellectual-property",
      title: "Intellectual property",
      paragraphs: [
        "The School owns Catalyst, its templates, and its forms. These Terms do not grant you a licence to copy or resell them.",
        "You keep the rights in the content that you create. You grant the School a licence to store, review, and keep that content for the internship process and its legal duties.",
        "Do not upload content that infringes another person's rights.",
      ],
    },
    {
      id: "disclaimers",
      title: "Disclaimers",
      paragraphs: [
        "Catalyst supports the School internship process. It does not replace the official School record, a signed paper, or a School decision.",
        "The School provides Catalyst as it is. It does not promise that the service will always be free of faults.",
        "Nothing in these Terms limits a right that the Data Privacy Act of 2012 gives you.",
      ],
    },
    {
      id: "liability",
      title: "Limitation of liability",
      paragraphs: [
        "To the extent that the law permits, the School is not liable for an indirect loss that arises from your use of Catalyst.",
        "The School remains responsible for its own acts under the law. This clause does not exclude a liability that the law does not allow the School to exclude.",
      ],
    },
    {
      id: "suspension",
      title: "Suspension and termination",
      paragraphs: [
        "The School can suspend an account during an investigation, or when a User misuses Catalyst.",
        "The School can close an account when the person leaves the School or the company. Records stay under the retention schedule.",
        "A suspension does not delete an official School record, or a record that the School must keep.",
      ],
    },
    {
      id: "privacy",
      title: "Privacy",
      paragraphs: [
        "The Privacy Notice explains what the School collects, who reads it, how long the School keeps it, and how to use your rights.",
        "Acceptance of these Terms is not consent to every use of your data.",
      ],
    },
    {
      id: "law-and-disputes",
      title: "Governing law and disputes",
      paragraphs: [
        "Philippine law governs these Terms.",
        "Raise a concern about the service with the OJT office first. The School grievance process applies.",
        "For a privacy concern, contact the Data Protection Officer. You can also complain to the National Privacy Commission.",
      ],
    },
    {
      id: "changes-to-these-terms",
      title: "Changes to these Terms",
      paragraphs: [
        "The School gives notice of a material change before the change applies to you. You accept the new version before you continue normal use.",
        "The version and the date at the top of this page identify the copy that you read. A new version does not change a signed record.",
      ],
    },
    {
      id: "contact",
      title: "Contact",
      paragraphs: [
        "For help with Catalyst, contact the OJT office. For a privacy question or a data rights request, contact the Data Protection Officer.",
      ],
      bullets: [
        "OJT office: [email address and telephone]",
        "Data Protection Officer: reachable through the OJT office",
        "Operator: La Concepcion College, [registered address]",
      ],
    },
  ],
};
