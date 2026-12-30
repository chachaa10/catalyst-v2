import type {
  BlockDef,
  FieldDef,
  FieldKind,
  FormValues,
  OjtFormDef,
} from "./schema.ts";
import { cellName, formatHours, parseHours, valueOf } from "./schema.ts";

const field = (
  kind: FieldKind,
  name: string,
  label: string,
  section: string,
  options: Partial<FieldDef> = {}
) => ({ kind, label, name, section, ...options }) satisfies FieldDef;

const text = (
  name: string,
  label: string,
  section: string,
  options: Partial<FieldDef> = {}
) => field("text", name, label, section, options);

const date = (
  name: string,
  label: string,
  section: string,
  options: Partial<FieldDef> = {}
) => field("date", name, label, section, options);

const textarea = (
  name: string,
  label: string,
  section: string,
  options: Partial<FieldDef> = {}
) => field("textarea", name, label, section, { width: "full", ...options });

const checkbox = (name: string, label: string, section: string) =>
  ({
    kind: "checkbox",
    label,
    name,
    section,
  }) satisfies FieldDef;

const letterhead = (variant: "classic" | "compact" | "full") =>
  ({
    kind: "letterhead",
    variant,
  }) satisfies BlockDef;

const title = (
  value: string,
  options: {
    align?: "center" | "left";
    size?: "lg" | "md";
    subtitle?: string;
  } = {}
) => ({ kind: "title", text: value, ...options }) satisfies BlockDef;

const p = (
  value: string,
  options: Partial<Extract<BlockDef, { kind: "paragraph" }>> = {}
) => ({ kind: "paragraph", text: value, ...options }) satisfies BlockDef;

const inline = (
  value: string,
  options: Partial<Extract<BlockDef, { kind: "inline" }>> = {}
) => ({ kind: "inline", text: value, ...options }) satisfies BlockDef;

const fields = (...names: string[]) =>
  ({
    kind: "fields",
    fields: names,
  }) satisfies BlockDef;

const table = (name: string) =>
  ({ kind: "table", table: name }) satisfies BlockDef;

const pageBreak = () => ({ kind: "page-break" }) satisfies BlockDef;

const spacer = (height: number) =>
  ({ kind: "spacer", height }) satisfies BlockDef;

const signature = (
  columns: Extract<BlockDef, { kind: "signature" }>["columns"],
  options: {
    align?: "center" | "left" | "right";
    widthRatio?: number;
  } = {}
) =>
  ({
    kind: "signature",
    columns,
    ...options,
  }) satisfies BlockDef;

const ruledLines = (count = 3, label?: string) => {
  const block: Extract<BlockDef, { kind: "lines" }> = { kind: "lines", count };

  if (label !== undefined) {
    block.label = label;
  }

  return block;
};

const checklist = (names: string[], columns: 1 | 2 = 2) =>
  ({
    columns,
    fields: names,
    kind: "checklist",
  }) satisfies BlockDef;

const studentName = "Juan L. Dela Cruz";
const parentGuardian = "Josefina L. Dela Cruz";
const companyName = "Northstar Digital Solutions, Inc.";

const companyAddress =
  "Unit 1205, Cyberpod One, Eton Centris, EDSA, Quezon City";

const companyRepresentative = "Maria Clara S. Reyes";
const companyRepresentativeTitle = "Human Resources Manager";
const adviserName = "Luis V. Santiago";
const supervisorName = "Paolo G. Mendoza";
const supervisorTitle = "IT Operations Supervisor";
const department = "IT Operations and Support";

const endorsement: OjtFormDef = {
  id: "endorsement",
  number: "1a",
  category: "pre",
  title: "Endorsement Letter",
  shortTitle: "Endorsement Letter",
  description:
    "Request the company to accept the student for the required practicum hours.",
  bodyFont: "serif",
  fileName: "1a-Endorsement-Letter.pdf",
  fields: [
    date("letterDate", "Date", "Recipient", {
      inlineLabel: "Date",
      inlineWidth: 92,
    }),
    text("recipientName", "Addressee", "Recipient", {
      inlineLabel: "Addressee",
      inlineWidth: 150,
      placeholder: "Full name of the addressee",
    }),
    text("recipientTitle", "Position or title", "Recipient", {
      inlineLabel: "Position / title",
      inlineWidth: 125,
      placeholder: "e.g. Human Resources Manager",
    }),
    text("companyName", "Company name", "Recipient", {
      inlineLabel: "Company",
      inlineWidth: 180,
    }),
    text("companyAddress", "Company address", "Recipient", {
      inlineLabel: "Company address",
      inlineWidth: 190,
    }),
    text("studentName", "Student name", "Student", {
      inlineLabel: "Name of student",
      inlineWidth: 158,
    }),
    text("trainingHours", "Training hours", "Student", {
      inlineLabel: "Hours",
      inlineWidth: 72,
      placeholder: "e.g. 486 hours",
    }),
    text("adviserName", "OJT adviser", "Signatory", {
      placeholder: "Full name of the OJT adviser",
    }),
  ],
  tables: [],
  blocks: [
    letterhead("classic"),
    spacer(6),
    inline("Date: [letterDate]"),
    spacer(2),
    inline(
      "[companyName]\n[companyAddress]\n\n[recipientName]\n[recipientTitle]"
    ),
    p("Dear Sir / Madam:"),
    inline(
      "In completion of the requirements for the degree of Bachelor of Science in Information Systems at La Concepcion College, I would like to seek your approval in accepting our graduating student namely: [studentName] to undergo [trainingHours] of training in your institution or office as mandated by the Commission on Higher Education (CHED) as part of the Basic Internship Program."
    ),
    p(
      "Schools must link up with industry to update, upgrade, and make the education of our youth more relevant to the actual needs of the industry. We request you to give such opportunities to our students by allowing them to do part-time work with your company."
    ),
    p(
      "An Acceptance Form is attached to this letter. May I request that said form be completed and returned to this office upon acceptance of our student into your company."
    ),
    p(
      "I am confident that given the opportunity, our student will be an asset to your company. On behalf of La Concepcion College, I would like to express my heartfelt gratitude for the support you extend to our students in honing them to become more productive, self-reliant, and well-rounded graduates."
    ),
    p(
      "This is also to certify that the above-mentioned name possesses good moral character during his or her stay in our institution.",
      { italic: true }
    ),
    p(
      "Thank you for the favorable action and we look forward to a more fruitful linkage with you."
    ),
    p("Very truly yours,"),
    spacer(18),
    signature(
      [
        {
          caption: "OJT Adviser",
          nameField: "adviserName",
          role: "IT Division",
        },
      ],
      { align: "center", widthRatio: 0.58 }
    ),
  ],
};

const acceptance: OjtFormDef = {
  id: "acceptance",
  number: "1b",
  category: "pre",
  title: "Company Acceptance Form",
  shortTitle: "Acceptance Form",
  description:
    "Confirm that the company accepts the student for on-the-job training.",
  bodyFont: "serif",
  fileName: "1b-Company-Acceptance-Form.pdf",
  inlineFieldsFixed: true,
  fields: [
    text("studentName", "Student name", "Student", {
      inlineLabel: "Name of student",
      inlineWidth: 162,
    }),
    text("companyName", "Company name", "Company acceptance", {
      inlineLabel: "Name of company",
      inlineWidth: 176,
    }),
    text("companyAddress", "Company address", "Company acceptance", {
      inlineLabel: "Company address",
      inlineWidth: 190,
    }),
    date("startDate", "Training start date", "Company acceptance", {
      inlineLabel: "Date",
      inlineWidth: 98,
    }),
    text("signedDay", "Day signed", "Company acceptance", {
      inlineLabel: "Day",
      inlineWidth: 38,
    }),
    text("signedMonth", "Month signed", "Company acceptance", {
      inlineLabel: "Month",
      inlineWidth: 90,
    }),
    text("signedYear", "Year signed", "Company acceptance", {
      inlineLabel: "Year",
      inlineWidth: 42,
      maxLength: 2,
    }),
    text("companyRepresentative", "Company representative", "Signatory", {
      placeholder: "Full name of the authorized representative",
    }),
  ],
  tables: [],
  blocks: [
    letterhead("full"),
    spacer(8),
    title("COMPANY ACCEPTANCE FORM", { size: "md" }),
    spacer(20),
    inline("This is to certify that [studentName]", { align: "center" }),
    inline("accepted in our company [companyName]", { align: "center" }),
    inline("with complete address at [companyAddress]", { align: "center" }),
    inline("for On-the-Job Training/Practicum starting on [startDate]", {
      align: "center",
    }),
    spacer(6),
    inline("signed this [signedDay] day of [signedMonth], 20[signedYear]", {
      align: "center",
    }),
    spacer(26),
    p("signed by:", { align: "right", size: "sm", spaceAfter: 2 }),
    signature(
      [
        {
          caption: "Company Representative",
          nameField: "companyRepresentative",
          role: "Signature over printed name",
        },
      ],
      { align: "right", widthRatio: 0.56 }
    ),
  ],
};

const moa: OjtFormDef = {
  id: "moa",
  number: "2",
  category: "pre",
  title: "Memorandum of Agreement",
  shortTitle: "Draft MOA",
  description:
    "Prepare the agreement between La Concepcion College and the industry partner.",
  fileName: "2-Draft-MOA.pdf",
  fields: [
    text("agreementDay", "Day", "Agreement details", {
      inlineLabel: "Day",
      inlineWidth: 36,
    }),
    text("agreementMonth", "Month", "Agreement details", {
      inlineLabel: "Month",
      inlineWidth: 88,
    }),
    text("agreementYear", "Year", "Agreement details", {
      inlineLabel: "Year",
      inlineWidth: 52,
    }),
    text("agreementVenue", "Venue", "Agreement details", {
      inlineLabel: "Venue",
      inlineWidth: 150,
    }),
    text("companyName", "Company name", "Industry partner", {
      inlineLabel: "Name of company",
      inlineWidth: 180,
    }),
    text("companyAddress", "Company address", "Industry partner", {
      inlineLabel: "Company address",
      inlineWidth: 188,
    }),
    text(
      "companyRepresentative",
      "Company representative",
      "Industry partner",
      {
        inlineLabel: "Name of representative",
        inlineWidth: 156,
      }
    ),
    text(
      "companyRepresentativeTitle",
      "Representative position or title",
      "Industry partner",
      { inlineLabel: "Position / title", inlineWidth: 126 }
    ),
    text("lccDirectorName", "LCC director", "Signatories", {
      placeholder: "Full name of the External Affairs and Linkages Director",
    }),
    text("lccDirectorTitle", "LCC director title", "Signatories", {
      placeholder: "Position or title",
    }),
    text("adviserName", "OJT adviser", "Signatories"),
    text("witnessName", "Industry witness", "Signatories", {
      placeholder: "Full name of the company witness",
    }),
    text("witnessTitle", "Industry witness title", "Signatories", {
      placeholder: "Position or title of the witness",
    }),
    text("ackVenue", "Notary location", "Notarial acknowledgment", {
      inlineLabel: "Place",
      inlineWidth: 128,
    }),
    text("ackDay", "Acknowledgment day", "Notarial acknowledgment", {
      inlineLabel: "Day",
      inlineWidth: 36,
    }),
    text("ackMonth", "Acknowledgment month", "Notarial acknowledgment", {
      inlineLabel: "Month",
      inlineWidth: 88,
    }),
    text("ackYear", "Acknowledgment year", "Notarial acknowledgment", {
      inlineLabel: "Year",
      inlineWidth: 52,
    }),
    text("notaryName", "Notary public", "Notarial acknowledgment", {
      placeholder: "Full name of the notary public",
    }),
    text("notaryDocNo", "Document number", "Notarial acknowledgment", {
      inlineLabel: "Doc. No.",
      inlineWidth: 70,
    }),
    text("notaryPageNo", "Page number", "Notarial acknowledgment", {
      inlineLabel: "Page No.",
      inlineWidth: 70,
    }),
    text("notaryBookNo", "Book number", "Notarial acknowledgment", {
      inlineLabel: "Book No.",
      inlineWidth: 70,
    }),
    text("notarySeries", "Series year", "Notarial acknowledgment", {
      inlineLabel: "Series",
      inlineWidth: 54,
    }),
  ],
  tables: [
    {
      name: "acknowledgment",
      section: "Notarial acknowledgment",
      columns: [
        { key: "name", label: "Name", kind: "static", width: 1.3 },
        { key: "id", label: "ID", kind: "static", width: 1 },
        {
          key: "issued",
          label: "Date and Place Issued",
          kind: "static",
          width: 1.9,
        },
      ],
      rows: [
        {
          id: "adviser",
          cells: {
            name: "LUIS V. SANTIAGO",
            id: "School ID",
            issued: "JULY 2026 – CSJDM, BULACAN",
          },
        },
        { id: "blank-one" },
        { id: "blank-two" },
      ],
    },
  ],
  blocks: [
    title("MEMORANDUM OF AGREEMENT", { size: "lg" }),
    p("Known to All Men by These Presents:", { size: "sm", spaceAfter: 4 }),
    inline(
      "This Agreement is entered into this [agreementDay] day of [agreementMonth] [agreementYear], at [agreementVenue] by and between:",
      { size: "sm", spaceAfter: 4 }
    ),
    p(
      "LA CONCEPCION COLLEGE, Inc. is an educational institution duly organized and existing under Philippine Laws with principal office at Kaypian Rd. Corner Quirino Highway, City of San Jose del Monte, Bulacan, herein represented by its External Affairs and Linkages Director, DR. NOEL D. GAPPI, OJT Adviser, LUIS V. SANTIAGO and hereinafter referred to as “LCC – College of Business, Arts and Sciences and/or LCC - CBAS”.",
      { size: "sm", spaceAfter: 4 }
    ),
    inline(
      "[companyName], a corporation duly organized and existing under Philippine Laws with principal office at [companyAddress] herein represented by its [companyRepresentativeTitle], [companyRepresentative] and hereinafter referred to as the Industry Partner.",
      { size: "sm", spaceAfter: 4 }
    ),
    p("WITNESSETH", { align: "center", bold: true, size: "sm", spaceAfter: 4 }),
    p(
      "WHEREAS, LA CONCEPCION COLLEGE (FIRST PARTY) offers in its curriculum the Practicum in Bachelor of Science in Information Systems intended to expose its students to the challenges of the working environment as well as provide the opportunity to collaborate in the education of future professionals;",
      { size: "sm" }
    ),
    inline(
      "WHEREAS, [companyName], (SECOND PARTY), desires and agrees to become the sponsoring company under such terms and conditions as hereinafter agreed by the parties;",
      { size: "sm" }
    ),
    p(
      "NOW THEREFORE, for and in consideration of the foregoing premises, the Parties have agreed as follows;",
      { size: "sm" }
    ),
    p("1. Responsibilities of La Concepcion College (FIRST PARTY)", {
      bold: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p(
      "1.1 Upon a letter of endorsement from La Concepcion College, the OJT adviser shall notify and request the students to report to the Industry Partner for the screening and selection processes.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p(
      "1.2 Likewise, La Concepcion College shall monitor the Intern’s performance through the Intern’s submission of a performance report to their OJT adviser.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p(
      "1.3 For coordination purposes, La Concepcion College designates its Placement Officer as the point person on its behalf, who shall act as liaison between the partners.",
      { indent: 16, size: "sm", spaceAfter: 4 }
    ),
    p("2. Responsibilities of Industry Partner (SECOND PARTY)", {
      bold: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p(
      "2.1 Upon receipt of the endorsement letter, thereafter, it is understood and agreed that Industry Partner shall have the sole discretion and prerogative to select and choose the students who will undergo the Internship Program through its screening and selection process, in accordance with its requirements and based on its standards/qualifications or criteria.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p("2.2 Industry Partner shall undertake the following:", {
      indent: 16,
      size: "sm",
      spaceAfter: 2,
    }),
    p(
      "2.2.1 Assignment of work or task as well as determination of work schedules;\n2.2.2 Screening and supervision of the Interns vis-à-vis work assignments;\n2.2.3 Monitoring and rating of the intern’s work, behavior or attitude and performance through the Internship Performance Evaluation Forms.\n2.2.4 Recommend to La Concepcion College through the OJT adviser the final rating of the Intern following the grade submission upon completion of the prescribed 486 hours.\n2.2.4.1 Credit hours will not exceed 500 hours.",
      { indent: 34, size: "sm", spaceAfter: 2 }
    ),
    p(
      "2.3 Upon the completion of the intern’s training, Industry Partner shall issue, through its human resources division, a “Certificate of Completion” showing the number of hours rendered by the Intern, the period covered, the department where the student-trainee was assigned, and other pertinent details relevant to the said internship training.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p(
      "2.4 Interns will no longer undergo a case study since they already undertake such while enrolled under their curriculum.",
      { indent: 16, size: "sm", spaceAfter: 4 }
    ),
    p("3. Other Provisions", { bold: true, size: "sm", spaceAfter: 2 }),
    p(
      "3.1 The parties understand and agree that La Concepcion College Interns are not employees of Industry Partner and therefore no employer-employee relationship exists between them and Industry Partner. However, Industry Partner may grant subsidies, allowances, or stipends to Interns, at its sole prerogative, in accordance with and subject to the company’s policies, procedures, and practices.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p(
      "Likewise, La Concepcion College interns are subject to the rules and regulations, as well as policies and procedures of Industry Partner. Upon acceptance of their internship, Industry Partner shall advise all Interns of these Company rules and regulations and policies and require from each their compliance with said rules and regulations.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p(
      "3.2 All Interns shall strictly abide by the principles of confidentiality with respect to any restricted material or confidential information of the company. For this purpose, La Concepcion College and the Industry Partner shall ensure that Interns shall be properly briefed and advised on the prohibition against disclosure of confidential or restricted information acquired during their internship as well as the consequences of such violation. Any liability arising from the violation of this provision on confidentiality shall be the responsibility of the Intern to La Concepcion College and the Industry Partner.",
      { indent: 16, size: "sm", spaceAfter: 2 }
    ),
    p(
      "3.3 In addition, all interns shall exercise due diligence and care in handling company equipment, materials, resources, or any other company property which they have handled or used in connection with or in the course of their internship with the Company. For this purpose, La Concepcion College and Industry Partner shall ensure that Interns shall be properly briefed, reminded, and advised on the proper handling and use of company equipment, materials, or resources. Any liability arising from any violation of this provision shall be the responsibility of the Intern to La Concepcion College and Industry Partner.",
      { indent: 16, size: "sm", spaceAfter: 4 }
    ),
    p(
      "4. Notify the First Party and provide at least 30 working days of the student’s breach of contract or misconduct in the internship premises before the decision to suspend or terminate the contract.",
      { size: "sm" }
    ),
    p(
      "5. In the absence of due diligence of the student trainees and the Second Party during the apprenticeship program, the Second Party hereby holds the First Party free from any claims, demands, liabilities, causes of action arising from the death, any physical injury suffered by the student-trainee in the course of the subject training conducted by the Second Party.",
      { size: "sm" }
    ),
    p(
      "6. The Second Party hereby holds the First Party free from liability on any damage to property of whatever kind or nature, intentional or unintentional, caused by the student-trainee in the course of the training conducted by the Second Party.",
      { size: "sm" }
    ),
    p(
      "7. In connection with the CMO No.9 S. 2022, Section E as written;\nOff-campus activities for the completion of course requirements (i.e., National Service Training Program [NSTP], internship/ practicum, training, fieldwork, etc.) are allowed subject to the approval of the LGU, where off-campus activities will be held.",
      { size: "sm" }
    ),
    p(
      "8. This Memorandum of Agreement shall become effective upon signature of both parties, and implementation will begin immediately and shall continue to be valid hereafter until written notice is given by either party thirty (30) days before the date of intended termination.",
      { size: "sm" }
    ),
    p(
      "IN WITNESS WHEREOF, the Parties have signed this Agreement on the date and place first above-mentioned.",
      { size: "sm" }
    ),
    spacer(8),
    signature([
      {
        caption: "LA CONCEPCION COLLEGE, INC.",
        nameField: "lccDirectorName",
        titleField: "lccDirectorTitle",
      },
      {
        caption: "NAME OF COMPANY",
        nameField: "companyRepresentative",
        titleField: "companyRepresentativeTitle",
      },
    ]),
    signature([
      {
        caption: "Witness for La Concepcion College",
        nameField: "adviserName",
        role: "OJT Adviser",
      },
      {
        caption: "Witness for the Industry Partner",
        nameField: "witnessName",
        titleField: "witnessTitle",
      },
    ]),
    pageBreak(),
    title("ACKNOWLEDGEMENT", { size: "md" }),
    p("(REPUBLIC OF THE PHILIPPINES)", { size: "sm" }),
    inline("([ackVenue]) S.S", { size: "sm" }),
    spacer(4),
    inline(
      "BEFORE ME, a Notary Public in [ackVenue], Philippines, this [ackDay] day of [ackMonth], [ackYear], personally appeared the following:",
      { size: "sm" }
    ),
    spacer(8),
    table("acknowledgment"),
    spacer(6),
    p(
      "Known to me and to me known to be the same persons who executed the foregoing instrument, who acknowledged to me that the same is their own free and voluntary act and deed and that of the corporations represented.",
      { size: "sm" }
    ),
    p(
      "This Memorandum of Agreement, consisting of five (5) pages, including the page where this Acknowledgement is written, has been duly signed by the parties and their witnesses, as well as on every page thereof.",
      { size: "sm" }
    ),
    p("WITNESS MY HAND on the date and in the place hereinabove written.", {
      size: "sm",
    }),
    spacer(6),
    signature(
      [
        {
          caption: "Notary Public",
          nameField: "notaryName",
        },
      ],
      { align: "right", widthRatio: 0.5 }
    ),
    inline("Doc. No. [notaryDocNo]", { size: "sm", spaceAfter: 1 }),
    inline("Page No. [notaryPageNo]", { size: "sm", spaceAfter: 1 }),
    inline("Book No. [notaryBookNo]", { size: "sm", spaceAfter: 1 }),
    inline("Series of 20[notarySeries]", { size: "sm", spaceAfter: 1 }),
  ],
};

const scr: OjtFormDef = {
  id: "scr",
  number: "3",
  category: "pre",
  title: "Statement of Co-Responsibility",
  shortTitle: "SCR",
  description:
    "Commit the student, parent or guardian, and adviser to shared responsibility.",
  fileName: "3-Statement-of-Co-Responsibility.pdf",
  inlineFieldsFixed: true,
  fields: [
    text("subject", "Subject", "Course details", {
      inlineLabel: "Subject",
      inlineWidth: 228,
    }),
    text("division", "Division", "Course details", {
      inlineLabel: "Division",
      inlineWidth: 132,
    }),
    text("day", "Day", "Course details", {
      inlineLabel: "Day",
      inlineWidth: 154,
    }),
    text("time", "Time", "Course details", {
      inlineLabel: "Time",
      inlineWidth: 140,
    }),
    text("adviserName", "Apprenticeship adviser", "Course details", {
      inlineLabel: "Apprenticeship Adviser",
      inlineWidth: 158,
    }),
    text("studentName", "Student", "Signatories"),
    text("studentDate", "Student date signed", "Signatories"),
    text("parentGuardian", "Parent or guardian", "Signatories"),
    text("parentDate", "Parent or guardian date signed", "Signatories"),
  ],
  tables: [],
  blocks: [
    letterhead("classic"),
    spacer(8),
    inline("Subject: [subject]        Division: [division]", { size: "sm" }),
    inline("Day: [day]        Time: [time]", { size: "sm" }),
    inline("Apprenticeship Adviser: [adviserName]", { size: "sm" }),
    spacer(4),
    p(
      "The Student Apprenticeship Program (SAP) is a partial realization of the commitment of LA CONCEPCION COLLEGE to providing its students with a good balance of theory and practice in their chosen field.",
      { size: "sm" }
    ),
    p(
      "The Apprenticeship adviser, under the supervision of the apprenticeship coordinator placed by the school, shall observe due diligence in supervising our student-trainees. The Apprenticeship adviser and La Concepcion College, however, shall not be held liable for any untoward incident which is due to negligence or any deliberate act on the part of the student or third party.",
      { size: "sm" }
    ),
    p(
      "In sum, LA CONCEPCION COLLEGE faculty shall observe due diligence but at the same time, shall expect the same observance and responsibility of the student-trainee to avoid any untoward incident.",
      { size: "sm" }
    ),
    p(
      "In the absence of due diligence from the student, the apprenticeship adviser and the institution shall not be held accountable.",
      { size: "sm" }
    ),
    p(
      "In conformity with this shared responsibility, we, the student, parent-guardian, and apprenticeship adviser, shall now commit and accept our co-responsibility.",
      { size: "sm" }
    ),
    p(
      "Signed at LA CONCEPCION COLLEGE, Kaypian Rd. cor. Quirino Highway, City of San Jose del Monte, Bulacan",
      { bold: true, size: "sm" }
    ),
    spacer(14),
    signature([
      {
        caption: "Student",
        nameField: "studentName",
        dateField: "studentDate",
        role: "Signature over Printed Name",
      },
      {
        caption: "Parent-Guardian",
        nameField: "parentGuardian",
        dateField: "parentDate",
        role: "Signature over Printed Name",
      },
      {
        caption: "Apprenticeship Adviser",
        nameField: "adviserName",
        role: "Signature over Printed Name",
      },
    ]),
    p("Statement of Co-Responsibility", {
      align: "center",
      italic: true,
      size: "sm",
      spaceAfter: 0,
    }),
  ],
};

const ledger: OjtFormDef = {
  id: "ledger",
  number: "4",
  category: "during",
  title: "Apprentice Ledger",
  shortTitle: "Apprentice Ledger",
  description:
    "Record trainee details, supervision, and department assignments.",
  fileName: "4-Apprentice-Ledger.pdf",
  inlineFieldsFixed: true,
  fields: [
    field("photo", "photo", "2x2 photo", "Photo", {
      hint: "Upload a recent 2x2 photo in casual or formal attire. It is cropped square and placed on your Ledger.",
    }),
    text("studentName", "Student name", "Student details", {
      inlineLabel: "Name",
    }),
    text("studentAddress", "Home address", "Student details", {
      inlineLabel: "Address",
    }),
    text("contactNumber", "Contact number", "Student details", {
      inlineLabel: "Cell Phone No.",
      inlineWidth: 104,
    }),
    text("email", "Email address", "Student details", {
      inlineLabel: "E-Mail",
      inlineWidth: 170,
    }),
    text("emergencyContact", "Emergency contact", "Student details", {
      inlineLabel: "Contact person",
      inlineWidth: 200,
    }),
    text("supervisorName", "Supervisor", "Supervision", {
      inlineLabel: "Supervising Officer",
      inlineWidth: 156,
    }),
    text("supervisorTitle", "Supervisor position", "Supervision", {
      inlineLabel: "Position",
      inlineWidth: 146,
    }),
    text("department", "Department or section", "Supervision", {
      inlineLabel: "Department",
      inlineWidth: 156,
    }),
    text("supervisorPhone", "Supervisor telephone", "Supervision", {
      inlineLabel: "Telephone Number/s",
      inlineWidth: 150,
    }),
    date("dateStarted", "Date started", "Training period", {
      inlineLabel: "Date started",
      inlineWidth: 104,
    }),
    date("dateCompleted", "Date completed", "Training period", {
      inlineLabel: "Date completed",
      inlineWidth: 104,
    }),
    text("reportingDays", "Reporting days", "Training period", {
      inlineLabel: "Reporting Days",
      inlineWidth: 176,
    }),
    text("dayOff", "Day off", "Training period", {
      inlineLabel: "Day Off",
      inlineWidth: 120,
    }),
  ],
  tables: [
    {
      name: "ledger",
      section: "Department assignments",
      variant: "dashed",
      columns: [
        {
          key: "department",
          label: "Department / Section Assigned",
          kind: "text",
          width: 2.2,
          align: "center",
        },
        {
          key: "inclusiveDates",
          label: "Inclusive Dates",
          kind: "text",
          width: 1.8,
          align: "center",
        },
      ],
      rows: [{ id: "first" }, { id: "second" }],
    },
  ],
  blocks: [
    spacer(4),
    {
      kind: "photoHeader",
      title: "APPRENTICE LEDGER",
      nameField: "studentName",
      addressField: "studentAddress",
      photoField: "photo",
      photoNote: [
        "Attach your latest",
        "2 x 2 photo here",
        "(IN CASUAL/FORMAL ATTIRE)",
      ],
    },
    spacer(10),
    p("Contact Details:", { size: "sm", spaceAfter: 2 }),
    inline("Cell Phone No.: [contactNumber]        E-Mail: [email]", {
      size: "sm",
      spaceAfter: 0,
    }),
    inline("In case of emergency, contact person: [emergencyContact]", {
      size: "sm",
    }),
    spacer(8),
    p("APPRENTICESHIP COORDINATOR", {
      align: "center",
      bold: true,
      size: "sm",
      spaceAfter: 2,
    }),
    inline("Supervising Officer: [supervisorName]", {
      size: "sm",
      spaceAfter: 0,
    }),
    inline("Position: [supervisorTitle]        Department: [department]", {
      size: "sm",
      spaceAfter: 0,
    }),
    inline("Telephone Number/s: [supervisorPhone]", { size: "sm" }),
    spacer(8),
    p("APPRENTICESHIP TRAINING PERIOD", {
      align: "center",
      bold: true,
      size: "sm",
      spaceAfter: 2,
    }),
    inline(
      "Date started: [dateStarted]        Date completed: [dateCompleted]",
      {
        size: "sm",
        spaceAfter: 0,
      }
    ),
    inline("Reporting Days: [reportingDays]        Day Off: [dayOff]", {
      size: "sm",
    }),
    spacer(12),
    table("ledger"),
    spacer(14),
    p("Annex C: Apprentice Ledger Form", { italic: true, size: "sm" }),
  ],
};

const warHours = (values: FormValues) => {
  const [tableDef] = war.tables;

  if (tableDef === undefined) {
    return "0H";
  }

  let total = 0;

  for (const row of tableDef.rows) {
    total += parseHours(
      valueOf(values, cellName(tableDef.name, row.id, "hours"))
    );
  }

  return formatHours(total);
};

const war: OjtFormDef = {
  id: "war",
  number: "5",
  category: "during",
  title: "Weekly Accomplishment Report",
  shortTitle: "Weekly Report",
  description:
    "Record daily tasks, time, and total rendered hours for one week.",
  fileName: "5-Weekly-Accomplishment-Report.pdf",
  inlineFieldsFixed: true,
  fields: [
    text("traineeName", "Trainee", "Report details", {
      inlineLabel: "Trainee",
      inlineWidth: 166,
    }),
    text("weekNumber", "Week number", "Report details", {
      inlineLabel: "Week No.",
      inlineWidth: 46,
    }),
    text("companyName", "Company", "Report details", {
      inlineLabel: "Company",
      inlineWidth: 164,
    }),
    text("department", "Department", "Report details", {
      inlineLabel: "Department",
      inlineWidth: 154,
    }),
    text("supervisorName", "Supervisor", "Weekly verification", {
      inlineLabel: "Supervisor",
      inlineWidth: 176,
    }),
    text("supervisorContact", "Supervisor contact", "Weekly verification", {
      inlineLabel: "Contact No. or Email Address",
      inlineWidth: 190,
    }),
  ],
  tables: [
    {
      name: "war",
      section: "Daily work activities",
      columns: [
        { key: "day", label: "DAY", kind: "static", width: 0.75 },
        { key: "date", label: "DATE", kind: "text", width: 1.15 },
        { key: "time", label: "TIME", kind: "text", width: 1.35 },
        {
          key: "accomplishment",
          label: "ACCOMPLISHMENT/S",
          kind: "textarea",
          width: 3.1,
        },
        {
          key: "hours",
          label: "NO. OF HOURS",
          kind: "text",
          width: 0.95,
          align: "center",
        },
      ],
      rows: [
        { id: "mon", cells: { day: "MON" } },
        { id: "tue", cells: { day: "TUE" } },
        { id: "wed", cells: { day: "WED" } },
        { id: "thu", cells: { day: "THU" } },
        { id: "fri", cells: { day: "FRI" } },
        { id: "sat", cells: { day: "SAT" } },
        { id: "sun", cells: { day: "SUN" } },
      ],
      summary: {
        label: "Total no. of hours rendered in a week",
        compute: warHours,
      },
    },
  ],
  blocks: [
    spacer(12),
    title("ACCOMPLISHMENT REPORT", { size: "md" }),
    spacer(4),
    inline("Trainee: [traineeName]", { size: "sm", spaceAfter: 0 }),
    inline("Company: [companyName]", { size: "sm", spaceAfter: 0 }),
    inline("Department: [department]", { size: "sm", spaceAfter: 0 }),
    p("DAILY WORK ACTIVITIES", {
      align: "center",
      bold: true,
      size: "sm",
      spaceAfter: 0,
    }),
    inline("WEEK No. [weekNumber]", { align: "center", size: "sm" }),
    table("war"),
    spacer(4),
    p("Verified by:", { bold: true, size: "sm", spaceAfter: 2 }),
    signature(
      [
        {
          caption: "Supervisor",
          nameField: "supervisorName",
          role: "Signature over printed name of Supervisor",
        },
      ],
      { align: "right", widthRatio: 0.55 }
    ),
    inline("Contact No. or Email Address: [supervisorContact]", { size: "sm" }),
  ],
};

const pefDescriptions = {
  knowledge: {
    factor: "Work Performance",
    label: "1. Knowledge of work (able to grasp as instructed)",
    max: "10",
  },
  qualityDemand: {
    factor: "",
    label:
      "2. Quality of work (can cope with the demand of additional unexpected work load in a limited time)",
    max: "10",
  },
  qualityEfficiency: {
    factor: "",
    label:
      "3. Quality of work (perform an assigned job efficiently as possible)",
    max: "10",
  },
  attendance: {
    factor: "",
    label: "4. Attendance (follows assigned work schedule)",
    max: "10",
  },
  punctuality: {
    factor: "",
    label: "5. Punctuality (reports to work assignment/schedule)",
    max: "10",
  },
  appearance: {
    factor: "Personality Traits",
    label:
      "1. Physical appearance (personally well-groomed and wears appropriate dress)",
    max: "5",
  },
  attitude: {
    factor: "",
    label: "2. Attitude towards work (always shows enthusiasm and interest)",
    max: "5",
  },
  courtesy: {
    factor: "",
    label: "3. Courtesy (shows respect for authority at all times)",
    max: "5",
  },
  conduct: {
    factor: "",
    label: "4. Conduct (observes rules and regulations of establishment)",
    max: "5",
  },
  perseverance: {
    factor: "",
    label:
      "5. Perseverance and industriousness (shows initiative and interests in work over and above what is assigned)",
    max: "5",
  },
  leadership: {
    factor: "",
    label: "6. Drive and leadership (inquisitive and aggressiveness)",
    max: "5",
  },
  maturity: {
    factor: "",
    label: "7. Mental maturity (effective and calm under pressure)",
    max: "5",
  },
  sociability: {
    factor: "",
    label: "8. Sociability (can work harmoniously with other employees)",
    max: "5",
  },
  reliability: {
    factor: "",
    label:
      "9. Reliability (trusted to be left alone to use or operate office equipment)",
    max: "5",
  },
  traits: {
    factor: "",
    label:
      "10. Possession of traits necessary for employment in this kind of work.",
    max: "5",
  },
};

const pef: OjtFormDef = {
  id: "pef",
  number: "6",
  category: "during",
  title: "Performance Evaluation Form",
  shortTitle: "PEF",
  description:
    "Rate the trainee on work performance and personality traits out of 100.",
  fileName: "6-Performance-Evaluation-Form.pdf",
  inlineFieldsFixed: true,
  fields: [
    text("studentName", "Student name", "Evaluation details", {
      inlineLabel: "Name of Trainee",
      inlineWidth: 176,
    }),
    text("course", "Course", "Evaluation details", {
      inlineLabel: "Course",
      inlineWidth: 170,
    }),
    text("evaluatorName", "Evaluator", "Evaluation details", {
      inlineLabel: "Name of Evaluator",
      inlineWidth: 182,
    }),
    text("evaluatorPosition", "Evaluator position", "Evaluation details", {
      inlineLabel: "Position of Evaluator",
      inlineWidth: 160,
    }),
    text("companyName", "Company", "Evaluation details", {
      inlineLabel: "Name of Company",
      inlineWidth: 182,
    }),
    text("department", "Department", "Evaluation details", {
      inlineLabel: "Department",
      inlineWidth: 150,
    }),
    date("periodFrom", "Evaluation period from", "Evaluation details", {
      inlineLabel: "FROM",
      inlineWidth: 88,
    }),
    date("periodTo", "Evaluation period to", "Evaluation details", {
      inlineLabel: "TO",
      inlineWidth: 88,
    }),
    text("totalHours", "Total hours rendered", "Evaluation details", {
      inlineLabel: "Total number of Hours",
      inlineWidth: 58,
    }),
    textarea("jobDescription", "Brief job description", "Evaluation details", {
      display: "underline",
      inlineLabel: "Brief Job Description of Trainee (Nature of Work)",
      rows: 2,
    }),
    text("adviserName", "OJT adviser", "Sign-off"),
    date("evaluatorDate", "Evaluator date signed", "Sign-off"),
    date("adviserDate", "Adviser date signed", "Sign-off"),
  ],
  tables: [
    {
      name: "pef",
      section: "Rating",
      columns: [
        { key: "factor", label: "Job Factors", kind: "static", width: 7.2 },
        {
          key: "maxPoints",
          label: "Max. points to be given",
          kind: "static",
          width: 1.45,
          align: "center",
        },
        {
          key: "rating",
          label: "Rating",
          kind: "number",
          width: 1.35,
          align: "center",
        },
      ],
      rows: [
        {
          id: "group-work",
          group: true,
          cells: { factor: "A.  Work Performance" },
        },
        ...Object.entries(pefDescriptions)
          .slice(0, 5)
          .map(([id, item]) => ({
            id,
            cells: { factor: item.label, maxPoints: item.max },
          })),
        {
          id: "group-traits",
          group: true,
          cells: { factor: "B.  Personality Traits" },
        },
        ...Object.entries(pefDescriptions)
          .slice(5)
          .map(([id, item]) => ({
            id,
            cells: { factor: item.label, maxPoints: item.max },
          })),
      ],
      summary: {
        label: "TOTAL :",
        compute: (values) => {
          const [tableDef] = pef.tables;

          if (tableDef === undefined) {
            return "0 / 100";
          }

          let total = 0;

          for (const row of tableDef.rows) {
            const raw = valueOf(values, cellName("pef", row.id, "rating"));
            const parsed = Number(raw);

            if (Number.isFinite(parsed)) {
              total += parsed;
            }
          }

          return `${total} / 100`;
        },
      },
    },
  ],
  blocks: [
    letterhead("classic"),
    title("PERFORMANCE EVALUATION FORM", {
      size: "md",
      subtitle: "(for Practicum Students)",
    }),
    spacer(8),
    inline("Name of Trainee: [studentName]        Course: [course]", {
      size: "sm",
      spaceAfter: 0,
    }),
    inline("Name of Evaluator: [evaluatorName]", {
      size: "sm",
      spaceAfter: 0,
    }),
    inline("Position of Evaluator: [evaluatorPosition]", {
      size: "sm",
      spaceAfter: 0,
    }),
    inline("Name of Company: [companyName]", { size: "sm", spaceAfter: 0 }),
    inline("Department: [department]", { size: "sm", spaceAfter: 0 }),
    inline(
      "Evaluation Period: FROM [periodFrom] TO [periodTo]        Total number of Hours: [totalHours]",
      { size: "sm" }
    ),
    fields("jobDescription"),
    spacer(2),
    p(
      "Direction: This form seeks your objective, honest and fair evaluation of the Student-Trainee’s performance. Please indicate your rating on the different items using appropriate number indicated herewith.",
      { align: "center", size: "sm", spaceAfter: 3 }
    ),
    table("pef"),
    ruledLines(4, "Other comments:"),
    signature(
      [
        {
          caption: "Signature of Evaluator",
          nameField: "evaluatorName",
          dateField: "evaluatorDate",
        },
      ],
      { align: "right", widthRatio: 0.55 }
    ),
    p("Noted by:", { bold: true, size: "sm", spaceAfter: 2 }),
    signature(
      [
        {
          caption: "OJT Adviser",
          nameField: "adviserName",
          dateField: "adviserDate",
        },
      ],
      { align: "left", widthRatio: 0.5 }
    ),
  ],
};

const narrative: OjtFormDef = {
  id: "narrative",
  number: "7",
  category: "during",
  title: "OJT Narrative Report",
  shortTitle: "Narrative Report",
  description:
    "Draft the company profile, narrative, learning, and appendices checklist.",
  bodyFont: "sans",
  fileName: "7-OJT-Narrative-Report.pdf",
  fields: [
    text("studentName", "Student name", "Title page", {
      inlineLabel: "Name of trainee",
      inlineWidth: 170,
    }),
    text("companyName", "Company name", "Title page", {
      inlineLabel: "Name of company",
      inlineWidth: 182,
    }),
    text("companyAddress", "Company address", "Title page", {
      inlineLabel: "Company address",
      inlineWidth: 190,
    }),
    text("year", "Year", "Title page", {
      inlineLabel: "Year",
      inlineWidth: 52,
    }),
    textarea("companyProfile", "Company profile", "Company profile", {
      display: "plain",
      rows: 4,
    }),
    textarea("companyHistory", "History of the company", "Company profile", {
      display: "plain",
      rows: 4,
    }),
    textarea("missionVision", "Mission and vision", "Company profile", {
      display: "plain",
      rows: 4,
    }),
    textarea("coreValues", "Core values", "Company profile", {
      display: "plain",
      rows: 3,
    }),
    textarea(
      "orgChart",
      "Organizational chart description",
      "Company profile",
      {
        display: "plain",
        rows: 3,
        hint: "Describe the assigned department only. Attach the chart in the appendices.",
      }
    ),
    textarea("narrativeReport", "Narrative report", "Narrative report", {
      display: "plain",
      rows: 5,
    }),
    textarea(
      "learningConclusion",
      "Learning and conclusion during and after the practicum",
      "Learning and conclusion",
      { display: "plain", rows: 5 }
    ),
    textarea("acknowledgment", "Acknowledgment", "Acknowledgment", {
      display: "plain",
      rows: 4,
    }),
    checkbox("resume", "Resume", "Appendices"),
    checkbox("acceptanceForm", "Company Acceptance Form", "Appendices"),
    checkbox("companyId", "Company ID", "Appendices"),
    checkbox("ledger", "Apprentice Ledger", "Appendices"),
    checkbox("scr", "Statement of Co-Responsibility (SCR)", "Appendices"),
    checkbox("moa", "Memorandum of Agreement", "Appendices"),
    checkbox("pef", "Performance Evaluation Form", "Appendices"),
    checkbox(
      "certificate",
      "Certificate of Attendance or Completion",
      "Appendices"
    ),
    checkbox("dtr", "Daily Time Record", "Appendices"),
    checkbox("pictures", "Pictures and samples of work", "Appendices"),
  ],
  tables: [],
  blocks: [
    spacer(96),
    title("A Narrative Report in IS 181", {
      size: "lg",
      subtitle: "(On-the-Job Training Course)",
    }),
    spacer(14),
    inline("Under taken at [companyName]\nLocated at [companyAddress]", {
      align: "center",
    }),
    spacer(22),
    p(
      "Presented to the faculty of\nInformation Technology Division, La Concepcion College\nKaypian Rd. cor. Quirino Highway,\nCity of San Jose del Monte, Bulacan",
      { align: "center", bold: true, size: "sm" }
    ),
    spacer(16),
    p(
      "In partial fulfillment of the requirements\nfor the Degree\nBachelor of Science in Information Systems",
      { align: "center", bold: true, size: "sm" }
    ),
    spacer(22),
    inline("by\n[studentName]\n\n[year]", { align: "center" }),
    pageBreak(),
    title("TABLE OF CONTENTS", { size: "md" }),
    p("Company Profile", { bold: true, size: "sm", spaceAfter: 2 }),
    p("History of the Company  ·  1", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Mission and Vision  ·  2", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Core Values  ·  2", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Organizational Chart (Department In-charged)  ·  3", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 8,
    }),
    p("Narrative Report  ·  9", { bold: true, size: "sm", spaceAfter: 2 }),
    p("Weekly Accomplishment Reports  ·  10", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Learning and Conclusion  ·  22", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 8,
    }),
    p("Appendices  ·  24", { bold: true, size: "sm", spaceAfter: 2 }),
    p("Resume  ·  25", { indent: 24, italic: true, size: "sm", spaceAfter: 2 }),
    p("Company Acceptance Form  ·  26", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Company ID  ·  27", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Apprentice Ledger  ·  28", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Statement of Co-Responsibility (SCR)  ·  29", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Memorandum of Agreement  ·  30", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Performance Evaluation Form  ·  31", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Certificate of Attendance/Completion  ·  32", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Daily Time Record  ·  34", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 2,
    }),
    p("Pictures  ·  35", {
      indent: 24,
      italic: true,
      size: "sm",
      spaceAfter: 10,
    }),
    p(
      "Add page numbers to the final bound report. Weekly Accomplishment Reports are inserted as separate sheets.",
      { size: "xs", tone: "muted" }
    ),
    pageBreak(),
    title("COMPANY PROFILE", { size: "md" }),
    p("Company Profile", { bold: true, size: "sm", spaceAfter: 1 }),
    fields("companyProfile"),
    p("History of the Company", { bold: true, size: "sm", spaceAfter: 1 }),
    fields("companyHistory"),
    p("Mission and Vision", { bold: true, size: "sm", spaceAfter: 1 }),
    fields("missionVision"),
    p("Core Values", { bold: true, size: "sm", spaceAfter: 1 }),
    fields("coreValues"),
    p("Organizational Chart (Department In-Charged)", {
      bold: true,
      size: "sm",
      spaceAfter: 1,
    }),
    fields("orgChart"),
    pageBreak(),
    title("NARRATIVE REPORT", { size: "md" }),
    fields("narrativeReport"),
    spacer(8),
    p("Learning and Conclusion during and after the Practicum", {
      align: "center",
      bold: true,
      size: "sm",
      spaceAfter: 2,
    }),
    fields("learningConclusion"),
    p("Acknowledgment", { bold: true, size: "sm", spaceAfter: 1 }),
    fields("acknowledgment"),
    pageBreak(),
    title("APPENDICES", { size: "md" }),
    p("Check the attachments included with the bound report:", {
      size: "sm",
    }),
    checklist([
      "resume",
      "acceptanceForm",
      "companyId",
      "ledger",
      "scr",
      "moa",
      "pef",
      "certificate",
      "dtr",
      "pictures",
    ]),
    spacer(8),
    p(
      "Final output: short bond paper, clear front cover, gray back cover, and page numbers on every page except the Weekly Accomplishment Reports.",
      { size: "xs", tone: "muted" }
    ),
  ],
};

export const ojtForms: OjtFormDef[] = [
  endorsement,
  acceptance,
  moa,
  scr,
  ledger,
  war,
  pef,
  narrative,
];

export const defaultOjtForm = endorsement;

export const formById = (id: string) => ojtForms.find((form) => form.id === id);

const weekOneDays = {
  mon: {
    date: "Sep 7, 2026",
    time: "8:00 AM – 5:00 PM",
    hours: "8H",
    accomplishment:
      "Set up workstation, reviewed company onboarding checklist, and configured network credentials.",
  },
  tue: {
    date: "Sep 8, 2026",
    time: "8:00 AM – 5:00 PM",
    hours: "8H",
    accomplishment:
      "Inventoried 24 laptop units and updated the asset tracking spreadsheet.",
  },
  wed: {
    date: "Sep 9, 2026",
    time: "8:00 AM – 5:00 PM",
    hours: "8H",
    accomplishment:
      "Installed operating system updates and antivirus definitions on 12 office computers.",
  },
  thu: {
    date: "Sep 10, 2026",
    time: "8:00 AM – 5:00 PM",
    hours: "8H",
    accomplishment:
      "Assisted the help desk with 9 ticket requests and documented common printer issues.",
  },
  fri: {
    date: "Sep 11, 2026",
    time: "8:00 AM – 5:00 PM",
    hours: "8H",
    accomplishment:
      "Prepared replacement routers, labeled network cables, and updated the port directory.",
  },
  sat: {
    date: "Sep 12, 2026",
    time: "8:00 AM – 12:00 PM",
    hours: "4H",
    accomplishment:
      "Encoded 18 employee profiles and organized the hardware storage room.",
  },
  sun: {
    date: "Sep 13, 2026",
    time: "Rest day",
    hours: "0H",
    accomplishment: "No duty. Rest day.",
  },
};

const warSample: FormValues = {
  traineeName: studentName,
  weekNumber: "1",
  companyName,
  department,
  supervisorName,
  supervisorContact: "0917 555 0142 · paolo.mendoza@northstar.example",
};

for (const [rowId, item] of Object.entries(weekOneDays)) {
  warSample[cellName("war", rowId, "date")] = item.date;
  warSample[cellName("war", rowId, "time")] = item.time;
  warSample[cellName("war", rowId, "accomplishment")] = item.accomplishment;
  warSample[cellName("war", rowId, "hours")] = item.hours;
}

const pefRatings = {
  knowledge: "9",
  qualityDemand: "8",
  qualityEfficiency: "9",
  attendance: "10",
  punctuality: "10",
  appearance: "5",
  attitude: "5",
  courtesy: "5",
  conduct: "5",
  perseverance: "4",
  leadership: "4",
  maturity: "4",
  sociability: "5",
  reliability: "5",
  traits: "5",
};

const pefSample: FormValues = {
  studentName,
  course: "BS in Information Systems",
  evaluatorName: supervisorName,
  evaluatorPosition: supervisorTitle,
  companyName,
  department,
  periodFrom: "2026-09-07",
  periodTo: "2026-11-20",
  totalHours: "486",
  jobDescription:
    "Assisted the IT Operations and Support team with hardware setup, asset inventory, help desk tickets, and network documentation.",
  adviserName,
  evaluatorDate: "2026-11-20",
  adviserDate: "2026-11-24",
};

for (const [rowId, rating] of Object.entries(pefRatings)) {
  pefSample[cellName("pef", rowId, "rating")] = rating;
}

const sampleData = {
  endorsement: {
    letterDate: "2026-08-10",
    recipientName: "Maria Clara S. Reyes",
    recipientTitle: companyRepresentativeTitle,
    companyName,
    companyAddress,
    studentName,
    trainingHours: "486 hours",
    adviserName,
  },
  acceptance: {
    studentName,
    companyName,
    companyAddress,
    startDate: "2026-09-07",
    signedDay: "5",
    signedMonth: "September",
    signedYear: "26",
    companyRepresentative,
  },
  moa: {
    agreementDay: "13",
    agreementMonth: "August",
    agreementYear: "2026",
    agreementVenue: "La Concepcion College",
    companyName,
    companyAddress,
    companyRepresentative,
    companyRepresentativeTitle,
    lccDirectorName: "Dr. Noel D. Gappi",
    lccDirectorTitle: "Director, External Affairs and Linkages",
    adviserName,
    witnessName: "Andrea P. Villanueva",
    witnessTitle: "Assistant HR Manager",
    ackVenue: "San Jose del Monte, Bulacan",
    ackDay: "20",
    ackMonth: "August",
    ackYear: "2026",
    notaryName: "Atty. Ramon C. Dela Peña",
    notaryDocNo: "412",
    notaryPageNo: "18",
    notaryBookNo: "VII",
    notarySeries: "2026",
  },
  scr: {
    subject: "IS 181 - Practicum for Information Systems",
    division: "Information Technology",
    day: "MON",
    time: "5:00 PM – 7:00 PM",
    adviserName,
    studentName,
    studentDate: "2026-08-12",
    parentGuardian,
    parentDate: "2026-08-12",
  },
  ledger: {
    studentName,
    studentAddress:
      "Block 23 Lot 43 Military St., Phase 7B, Brgy. Old Balara, Quezon City",
    contactNumber: "0917 555 0134",
    email: "juan.delacruz@student.example",
    emergencyContact: `${parentGuardian} · 0917 555 0188`,
    supervisorName,
    supervisorTitle,
    department,
    supervisorPhone: "02 8555 0142",
    dateStarted: "2026-09-07",
    dateCompleted: "2026-11-20",
    reportingDays: "Monday to Friday, Saturday half-day",
    dayOff: "Sunday",
    [cellName("ledger", "first", "department")]: "IT Operations and Support",
    [cellName("ledger", "first", "inclusiveDates")]: "Sep 7 – Oct 16, 2026",
    [cellName("ledger", "second", "department")]: "Network and Infrastructure",
    [cellName("ledger", "second", "inclusiveDates")]: "Oct 19 – Nov 20, 2026",
  },
  war: warSample,
  pef: pefSample,
  narrative: {
    studentName,
    companyName,
    companyAddress,
    year: "2026",
    companyProfile:
      "Northstar Digital Solutions, Inc. is a Quezon City-based technology services company that provides managed IT support, cloud migration, and business process automation to small and medium enterprises.",
    companyHistory:
      "Northstar Digital Solutions was established in 2014 as a three-person computer repair shop. It expanded into managed services in 2018 and opened its current operations center at Eton Centris in 2022.",
    missionVision:
      "Mission: To make reliable technology simple for growing Filipino businesses.\nVision: To be the trusted digital operations partner of enterprises across Luzon.",
    coreValues:
      "Malasakit, malinaw na komunikasyon, tapat na serbisyo, at patuloy na pagkatuto.",
    orgChart:
      "The trainee was assigned to the IT Operations and Support department under the IT Operations Supervisor. The team coordinates with the Network and Infrastructure unit and reports to the Assistant Managing Director.",
    narrativeReport:
      "My first week focused on orientation and understanding the service desk workflow. I learned how tickets are logged, prioritized, and escalated. I was given supervised tasks such as workstation setup, asset inventory, and basic troubleshooting.\n\nAs the weeks progressed, I handled more independent tasks, including operating system updates, printer configuration, and network cable labeling. Regular check-ins with my supervisor helped me improve my documentation and time management.",
    learningConclusion:
      "The practicum helped me connect classroom lessons in systems analysis, networking, and project management to daily IT operations. I learned that clear communication and accurate documentation are as important as technical skill.\n\nI also learned to ask questions early, verify changes before applying them, and record what was done so the next person can follow the work. These habits will help me in my capstone project and future employment.",
    acknowledgment:
      "I sincerely thank my OJT adviser, Mr. Luis V. Santiago, for the guidance throughout the practicum. I also thank my supervisor, Mr. Paolo G. Mendoza, and the IT Operations and Support team for their patience and mentorship. Finally, I thank my family for their constant support.",
    resume: "true",
    acceptanceForm: "true",
    companyId: "true",
    ledger: "true",
    scr: "true",
    moa: "true",
    pef: "true",
    certificate: "true",
    dtr: "true",
    pictures: "",
  },
};

export const sampleValues = new Map<string, FormValues>(
  Object.entries(sampleData satisfies Record<string, FormValues>)
);

export const formFileName = (form: OjtFormDef, values: FormValues) => {
  const student = valueOf(values, "studentName").trim();

  const slug = student
    .replaceAll(/[^a-zA-Z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");

  if (slug.length === 0) {
    return form.fileName;
  }

  return `${form.number}-${form.shortTitle.replaceAll(/\s+/gu, "-")}-${slug}.pdf`;
};
