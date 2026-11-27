import type { SchoolDocument } from "./document-content.js";

/**
 * The Privacy Notice that the page shows. The school confirms the legal name,
 * the Data Protection Officer contact, and the retention schedule before a
 * pilot with real records.
 */
export const privacyNotice: SchoolDocument = {
  title: "Privacy Notice",
  version: "1",
  updated: "27 November 2026",
  summary:
    "This Notice explains how La Concepcion College handles personal data in Catalyst. You can read it without an account.",
  sections: [
    {
      id: "who-holds-your-data",
      title: "Who holds your data",
      paragraphs: [
        "La Concepcion College is the personal information controller for the records in Catalyst. The school decides what Catalyst collects and why.",
        "The school names a Data Protection Officer (DPO) for privacy questions and data rights requests.",
      ],
      note: "The school adds the legal name of the controller and the DPO name and contact.",
    },
    {
      id: "what-we-collect",
      title: "What we collect",
      paragraphs: [
        "Catalyst collects only the records that the OJT process needs.",
      ],
      bullets: [
        "Account details: your name, your student number or work email, your role, and your sign-in details.",
        "Placement records: the company, the program, the term, and the adviser assignment.",
        "Initial internship documents: the signed acceptance, the sealed Memorandum of Agreement, and the sealed Student Consent and Release.",
        "Weekly records: signed Weekly Accomplishment Reports, the counted hours, and the adviser decision.",
        "Journal notes. Only you can read them. A note stays private until you put it in a report or upload a signed report.",
        "Completion records: the Performance Evaluation Form and the OJT Narrative Report.",
        "Support messages and technical logs that keep the service secure.",
      ],
    },
    {
      id: "why-we-use-it",
      title: "Why we use it",
      paragraphs: [
        "The school uses these records to run the OJT program and to keep its official school records.",
      ],
      bullets: [
        "Check placement clearance before a student starts OJT.",
        "Record signed hours once and show the counted total.",
        "Unlock the Performance Evaluation Form at the confirmed hours target.",
        "Decide the final Narrative Report and complete the OJT record.",
        "Meet school policy, audit, and legal duties.",
        "Protect the service, prevent misuse, and repair faults.",
      ],
      note: "The school adds the legal basis for each use, including any consent.",
    },
    {
      id: "who-can-read-it",
      title: "Who can read it",
      paragraphs: [
        "Access follows the work. Each person sees only the records for the students or companies assigned to them.",
      ],
      bullets: [
        "Your OJT adviser sees your placement records, your signed reports, and your Narrative Report.",
        "The OJT office and school staff see the records that their work needs.",
        "An employer sees your application files and the records of students hosted by that company. An employer does not see your clearance folder, your journal, or your Narrative Report.",
        "A Company Auditor sees company evidence and decisions. A Company Auditor does not see student OJT records.",
        "Service providers host and protect the system under a written agreement. They do not use school records for their own purposes.",
      ],
      note: "The school adds named recipients, providers, and any transfer outside the Philippines.",
    },
    {
      id: "how-long-we-keep-it",
      title: "How long we keep it",
      paragraphs: [
        "The school keeps each record for the period that school policy and the law need. After that period the school deletes or archives the record.",
        "A deleted file leaves the active record. A backup copy stays until the backup period ends.",
      ],
      note: "The school adds the retention period for each record type, including backups.",
    },
    {
      id: "your-rights",
      title: "Your rights",
      paragraphs: [
        "The Data Privacy Act of 2012 gives you rights over your personal data. The school honors each right under the law.",
      ],
      bullets: [
        "Ask whether the school holds your data and get a copy.",
        "Correct a record that is wrong.",
        "Object to a use that the law allows you to object to.",
        "Ask the school to block or delete data.",
        "Ask for your data in a portable form.",
        "Withdraw consent where consent is the basis for a use.",
        "Complain to the school, and to the National Privacy Commission.",
      ],
      note: "A request does not need a Catalyst account. Ask the DPO.",
      noteLabel: "Note",
    },
    {
      id: "how-we-protect-it",
      title: "How we protect it",
      paragraphs: [
        "Catalyst keeps signed papers and school records in private storage. The server checks your role and your record before it shows a file or a page.",
        "Catalyst does not send sensitive files as email attachments and does not write file contents to application logs.",
      ],
    },
    {
      id: "changes-to-this-notice",
      title: "Changes to this Notice",
      paragraphs: [
        "The school updates this Notice when its process, its providers, or the law change. The version and the date at the top of this page show the copy that you read.",
      ],
    },
    {
      id: "how-to-ask",
      title: "How to ask",
      paragraphs: [
        "For a privacy question or a data rights request, contact the school Data Protection Officer. You do not need a Catalyst account.",
        "You can also ask the OJT office, and the office passes your request to the DPO.",
      ],
      note: "The school adds the DPO email address, phone number, and office hours.",
    },
  ],
};
