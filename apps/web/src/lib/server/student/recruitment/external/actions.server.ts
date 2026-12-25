import {
  acknowledgeSchema,
  createDraftNewSchema,
  createDraftVerifiedSchema,
  discardSchema,
  evidenceSchema,
  internshipSchema,
  newCompanySchema,
  supervisorSchema,
  verifiedCompanySelectionSchema,
  withdrawSchema,
} from "@catalyst-v2/core/placements";
import { businessPreview } from "@catalyst-v2/core/verification";
import { fail, redirect } from "@sveltejs/kit";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { readFormFile } from "#lib/server/student/recruitment/shared/upload.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";
import { readFileUpload } from "#lib/server/upload.server.ts";

import {
  companyCandidate,
  decodeForm,
  evidenceCandidate,
  failureResponse,
  fieldError,
  formatSubmittedTimestamp,
  formText,
  internshipCandidate,
  internshipStepProblems,
  supervisorCandidate,
  supervisorStepProblems,
} from "./forms.server.ts";
import { uploadExternalProof } from "./proof-upload.server.ts";
import { externalRegistrationService } from "./service.server.ts";

const newStepUrl = (requestSlug: string | null, step: number) => {
  const base = `/student/external/new?step=${step}`;

  return requestSlug === null || requestSlug.length === 0
    ? base
    : `/student/external/new?request=${encodeURIComponent(requestSlug)}&step=${step}`;
};

const requestIdOf = (requestId: string) =>
  requestId.length > 0 ? requestId : null;

const companyFieldsOf = (value: {
  addressLine: string;
  businessEmail: string;
  businessPhone: string;
  cityMunicipality: string;
  description: string;
  industry: string;
  registeredName: string;
  representativeEmail: string;
  representativeFullName: string;
  representativePhone: string;
  representativePosition: string;
  website: string;
}) => ({
  addressLine: value.addressLine,
  businessEmail: value.businessEmail,
  businessPhone: value.businessPhone,
  cityMunicipality: value.cityMunicipality,
  description: value.description,
  industry: value.industry,
  registeredName: value.registeredName,
  representativeEmail: value.representativeEmail,
  representativeFullName: value.representativeFullName,
  representativePhone: value.representativePhone,
  representativePosition: value.representativePosition,
  website: value.website,
});

const internshipFieldsOf = (value: {
  allowance: string;
  expectedEndDate: string;
  expectedStartDate: string;
  notes: string;
  positionTitle: string;
  responsibilities: string;
  schedule: string;
  workLocation: string;
}) => ({
  allowance: value.allowance,
  expectedEndDate: value.expectedEndDate,
  expectedStartDate: value.expectedStartDate,
  notes: value.notes,
  positionTitle: value.positionTitle,
  responsibilities: value.responsibilities,
  schedule: value.schedule,
  workLocation: value.workLocation,
});

const supervisorFieldsOf = (value: {
  supervisorAdditionalContact: string;
  supervisorDepartment: string;
  supervisorEmail: string;
  supervisorName: string;
  supervisorPhone: string;
  supervisorPosition: string;
}) => ({
  supervisorAdditionalContact: value.supervisorAdditionalContact,
  supervisorDepartment: value.supervisorDepartment,
  supervisorEmail: value.supervisorEmail,
  supervisorName: value.supervisorName,
  supervisorPhone: value.supervisorPhone,
  supervisorPosition: value.supervisorPosition,
});

const evidenceFieldsOf = (value: {
  evidenceType: "acceptance_letter" | "job_offer" | "moa" | "other";
  evidenceVersion: string;
}) => ({
  evidenceType: value.evidenceType,
  evidenceVersion: value.evidenceVersion,
});

const hasProofFile = (formData: FormData) => {
  const value = formData.get("proofFile");

  return value instanceof File && value.size > 0;
};

const proofUploadError = (message: string) =>
  fail(400, {
    error: message,
    fieldErrors: { proofFile: message },
    message,
  });

const saveCompanyStepAction = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData,
  requestId: string
) => {
  const companyMode = formText(formData, "companyMode", "new");

  if (companyMode === "verified") {
    const decoded = await decodeForm(verifiedCompanySelectionSchema, {
      companySlug: formText(formData, "companySlug"),
    });

    if (!decoded.ok) {
      return decoded.response;
    }

    const result = await runServerEffect(
      externalRegistrationService.saveCompanyStep({
        actor,
        company: null,
        companyMode: "verified",
        companySlug: decoded.value.companySlug,
        confirmNewCompany: false,
        requestId: requestIdOf(requestId),
      })
    );

    if (!result.ok) {
      return failureResponse(result.error);
    }

    return redirect(
      303,
      newStepUrl(result.value.requestSlug ?? requestIdOf(requestId), 2)
    );
  }

  if (companyMode !== "new") {
    return fieldError("Choose how to add the company.", {
      companyMode:
        "Choose an existing verified company or propose a new company.",
    });
  }

  const decoded = await decodeForm(
    newCompanySchema,
    companyCandidate(formData)
  );

  if (!decoded.ok) {
    return decoded.response;
  }

  const company = companyFieldsOf(decoded.value);

  const confirmNewCompany = formText(formData, "confirmNewCompany") === "true";

  const result = await runServerEffect(
    externalRegistrationService.saveCompanyStep({
      actor,
      company,
      companyMode: "new",
      companySlug: "",
      confirmNewCompany,
      requestId: requestIdOf(requestId),
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  if (result.value.requiresConfirmation) {
    return fail(409, {
      duplicateMatches: result.value.duplicateMatches,
      error:
        "Possible duplicate company found. Review the verified matches and confirm continuing as a new company.",
      fieldErrors: {
        registeredName:
          "A similar verified company exists. Confirm continuing as a new company.",
      },
    });
  }

  return redirect(
    303,
    newStepUrl(result.value.requestSlug ?? requestIdOf(requestId), 2)
  );
};

const saveInternshipStepAction = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData,
  requestId: string
) => {
  const decoded = await decodeForm(
    internshipSchema,
    internshipCandidate(formData)
  );

  if (!decoded.ok) {
    return decoded.response;
  }

  const internship = internshipFieldsOf(decoded.value);
  const problems = internshipStepProblems(internship);

  if (problems !== null) {
    return fieldError(problems.message, problems.fieldErrors);
  }

  const result = await runServerEffect(
    externalRegistrationService.saveInternshipStep({
      actor,
      internship,
      requestId: requestIdOf(requestId),
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  return redirect(
    303,
    newStepUrl(result.value.requestSlug ?? requestIdOf(requestId), 3)
  );
};

const saveSupervisorStepAction = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData,
  requestId: string
) => {
  const decoded = await decodeForm(
    supervisorSchema,
    supervisorCandidate(formData)
  );

  if (!decoded.ok) {
    return decoded.response;
  }

  const supervisor = supervisorFieldsOf(decoded.value);
  const problems = supervisorStepProblems(supervisor);

  if (problems !== null) {
    return fieldError(problems.message, problems.fieldErrors);
  }

  const result = await runServerEffect(
    externalRegistrationService.saveSupervisorStep({
      actor,
      requestId: requestIdOf(requestId),
      supervisor,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  return redirect(
    303,
    newStepUrl(result.value.requestSlug ?? requestIdOf(requestId), 4)
  );
};

const saveStepAction = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  request: Request;
}) => {
  const actor = await requireStudent(event.locals);
  const formData = await event.request.formData();
  const step = Number(formText(formData, "step", "1"));
  const requestId = formText(formData, "request");

  if (step === 1) {
    return await saveCompanyStepAction(actor, formData, requestId);
  }

  if (step === 2) {
    return await saveInternshipStepAction(actor, formData, requestId);
  }

  if (step === 3) {
    return await saveSupervisorStepAction(actor, formData, requestId);
  }

  return fieldError("Choose a step to save.", {
    step: "Choose a step between 1 and 3.",
  });
};

const uploadProof = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData
) => {
  if (!hasProofFile(formData)) {
    return { fileSlug: null, ok: true as const };
  }

  const read = await readFormFile(formData, "proofFile");

  if (!read.ok) {
    return { failure: proofUploadError(read.message), ok: false as const };
  }

  const stored = await runServerEffect(
    uploadExternalProof({ actor, file: read.file })
  );

  if (!stored.ok) {
    const failure = diagnose(stored.error);
    const status = failure.status ?? 500;

    if (status >= 500) {
      console.error(stored.error);
    }

    return {
      failure: fail(status, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? { proofFile: failure.message },
        message: failure.message,
      }),
      ok: false as const,
    };
  }

  return { fileSlug: stored.value.documentId, ok: true as const };
};

const saveDraftDocumentsAction = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData,
  requestId: string,
  evidence: ReturnType<typeof evidenceFieldsOf>
) => {
  const upload = await uploadProof(actor, formData);

  if (!upload.ok) {
    return upload.failure;
  }

  const result = await runServerEffect(
    externalRegistrationService.saveDocumentsStep({
      actor,
      evidenceType: evidence.evidenceType,
      evidenceVersion: evidence.evidenceVersion,
      proofFileSlug: upload.fileSlug,
      requestId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  return redirect(303, newStepUrl(result.value.requestSlug, 5));
};

const saveVerifiedDraftDocumentsAction = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData
) => {
  const decoded = await decodeForm(createDraftVerifiedSchema, {
    ...evidenceCandidate(formData),
    ...internshipCandidate(formData),
    ...supervisorCandidate(formData),
    companyMode: "verified",
    companySlug: formText(formData, "companySlug"),
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  const internship = internshipFieldsOf(decoded.value);
  const internshipProblems = internshipStepProblems(internship);

  if (internshipProblems !== null) {
    return fieldError(
      internshipProblems.message,
      internshipProblems.fieldErrors
    );
  }

  const supervisor = supervisorFieldsOf(decoded.value);
  const supervisorProblems = supervisorStepProblems(supervisor);

  if (supervisorProblems !== null) {
    return fieldError(
      supervisorProblems.message,
      supervisorProblems.fieldErrors
    );
  }

  if (!hasProofFile(formData)) {
    return proofUploadError("Choose a proof of acceptance file.");
  }

  const upload = await uploadProof(actor, formData);

  if (!upload.ok) {
    return upload.failure;
  }

  if (upload.fileSlug === null) {
    return proofUploadError("Choose a proof of acceptance file.");
  }

  const result = await runServerEffect(
    externalRegistrationService.createDraft({
      actor,
      company: null,
      companyMode: "verified",
      companySlug: decoded.value.companySlug,
      confirmNewCompany: false,
      evidenceType: decoded.value.evidenceType,
      evidenceVersion: decoded.value.evidenceVersion,
      internship,
      proofFileSlug: upload.fileSlug,
      supervisor,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  if (result.value.requestSlug === null) {
    return fieldError("Review the company match before creating the draft.", {
      registeredName: "Confirm continuing as a new company in step 1.",
    });
  }

  return redirect(303, newStepUrl(result.value.requestSlug, 5));
};

const saveNewDraftDocumentsAction = async (
  actor: Awaited<ReturnType<typeof requireStudent>>,
  formData: FormData
) => {
  const decoded = await decodeForm(createDraftNewSchema, {
    ...companyCandidate(formData),
    ...evidenceCandidate(formData),
    ...internshipCandidate(formData),
    ...supervisorCandidate(formData),
    companyMode: "new",
    confirmNewCompany: formText(formData, "confirmNewCompany"),
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  const company = companyFieldsOf(decoded.value);

  const internship = internshipFieldsOf(decoded.value);
  const internshipProblems = internshipStepProblems(internship);

  if (internshipProblems !== null) {
    return fieldError(
      internshipProblems.message,
      internshipProblems.fieldErrors
    );
  }

  const supervisor = supervisorFieldsOf(decoded.value);
  const supervisorProblems = supervisorStepProblems(supervisor);

  if (supervisorProblems !== null) {
    return fieldError(
      supervisorProblems.message,
      supervisorProblems.fieldErrors
    );
  }

  if (!hasProofFile(formData)) {
    return proofUploadError("Choose a proof of acceptance file.");
  }

  const upload = await uploadProof(actor, formData);

  if (!upload.ok) {
    return upload.failure;
  }

  if (upload.fileSlug === null) {
    return proofUploadError("Choose a proof of acceptance file.");
  }

  const result = await runServerEffect(
    externalRegistrationService.createDraft({
      actor,
      company,
      companyMode: "new",
      companySlug: "",
      confirmNewCompany: decoded.value.confirmNewCompany === "true",
      evidenceType: decoded.value.evidenceType,
      evidenceVersion: decoded.value.evidenceVersion,
      internship,
      proofFileSlug: upload.fileSlug,
      supervisor,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  if (result.value.requiresConfirmation) {
    return fail(409, {
      duplicateMatches: result.value.duplicateMatches,
      error:
        "Possible duplicate company found. Go back to step 1 and confirm continuing as a new company.",
      fieldErrors: {
        registeredName:
          "A similar verified company exists. Confirm continuing as a new company in step 1.",
      },
    });
  }

  if (result.value.requestSlug === null) {
    return fieldError("Could not create the draft. Try again.", {});
  }

  return redirect(303, newStepUrl(result.value.requestSlug, 5));
};

const saveDocumentsAction = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  request: Request;
}) => {
  const actor = await requireStudent(event.locals);
  const formData = await event.request.formData();
  const requestId = formText(formData, "request");

  const evidenceDecoded = await decodeForm(
    evidenceSchema,
    evidenceCandidate(formData)
  );

  if (!evidenceDecoded.ok) {
    return evidenceDecoded.response;
  }

  const evidence = evidenceFieldsOf(evidenceDecoded.value);

  if (requestId.length > 0) {
    return await saveDraftDocumentsAction(actor, formData, requestId, evidence);
  }

  const companyMode = formText(formData, "companyMode", "new");

  if (companyMode === "verified") {
    return await saveVerifiedDraftDocumentsAction(actor, formData);
  }

  if (companyMode !== "new") {
    return fieldError("Choose how to add the company.", {
      companyMode:
        "Choose an existing verified company or propose a new company.",
    });
  }

  return await saveNewDraftDocumentsAction(actor, formData);
};

export const saveStep = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  request: Request;
}) => await saveStepAction(event);

export const saveDocuments = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  request: Request;
}) => await saveDocumentsAction(event);

export const submitRequestAction = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  request: Request;
}) => {
  const actor = await requireStudent(event.locals);
  const formData = await event.request.formData();
  const requestId = formText(formData, "request");

  if (requestId.length === 0) {
    return fieldError("Choose the registration request to submit.", {
      request: "Choose a registration request.",
    });
  }

  const upload = await readFileUpload(formData.get("business"), {
    allowedTypes: null,
    maxBytes: 1_200_000,
    messages: { tooLarge: "Choose business evidence up to 1.2 MB." },
  });

  if (upload.problem !== undefined) {
    return fieldError("Choose business evidence up to 1.2 MB.", {
      business: "File too large.",
    });
  }

  let business = "";

  if (upload.file !== undefined) {
    const result = await runServerEffect(businessPreview(upload.file.base64));

    if (!result.ok || !result.value) {
      return fieldError("Upload a valid JPEG of the business evidence.", {
        business: "Choose a JPEG up to 4 megapixels.",
      });
    }

    business = result.value;
  }

  const result = await runServerEffect(
    externalRegistrationService.submitRequest({ actor, requestId, business })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  setStudentFlash(
    event.cookies,
    `Submitted ${result.value.companyName} for ${result.value.positionTitle} on ${formatSubmittedTimestamp(result.value.submittedAt)}.`,
    { tone: "success" }
  );

  return redirect(
    303,
    `/student/external/${encodeURIComponent(result.value.requestSlug)}`
  );
};

export const discardDraftAction = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  request: Request;
}) => {
  const actor = await requireStudent(event.locals);
  const formData = await event.request.formData();

  const decoded = await decodeForm(discardSchema, {
    requestId: formText(formData, "requestId"),
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    externalRegistrationService.discardDraft({
      actor,
      requestId: decoded.value.requestId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  setStudentFlash(
    event.cookies,
    `Discarded the draft request for ${result.value.companyName} (${result.value.positionTitle}).`,
    { tone: "warning" }
  );

  return redirect(303, "/student/external");
};

export const withdrawAction = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  params: { request: string };
  request: Request;
}) => {
  const actor = await requireStudent(event.locals);
  const formData = await event.request.formData();

  const decoded = await decodeForm(withdrawSchema, {
    reason: formText(formData, "reason"),
    requestId: formText(formData, "requestId") || event.params.request,
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    externalRegistrationService.withdrawRequest({
      actor,
      reason: decoded.value.reason,
      requestId: decoded.value.requestId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  setStudentFlash(
    event.cookies,
    `Withdrew the request for ${result.value.companyName} (${result.value.positionTitle}).`,
    { tone: "warning" }
  );

  return redirect(
    303,
    `/student/external/${encodeURIComponent(event.params.request)}`
  );
};

export const confirmPlacementAction = async (event: {
  cookies: Parameters<typeof setStudentFlash>[0];
  locals: App.Locals;
  params: { request: string };
  request: Request;
}) => {
  const actor = await requireStudent(event.locals);
  const formData = await event.request.formData();
  const rawAcknowledged = formText(formData, "acknowledged");

  const decoded = await decodeForm(acknowledgeSchema, {
    acknowledged: rawAcknowledged,
    requestId: formText(formData, "requestId") || event.params.request,
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  if (decoded.value.acknowledged !== "true") {
    return fieldError(
      "Tick the acknowledgment before confirming your placement.",
      {
        acknowledged:
          "Tick the acknowledgment to confirm the placement and close competing records.",
      }
    );
  }

  const result = await runServerEffect(
    externalRegistrationService.confirmPlacement({
      acknowledged: true,
      actor,
      requestId: decoded.value.requestId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error);
  }

  const summary = result.value;
  const closed = summary.closedApplicationCount;
  const offers = summary.withdrawnOfferCount;
  const closedText = `${closed} ${closed === 1 ? "application" : "applications"}`;
  const offersText = `${offers} ${offers === 1 ? "offer" : "offers"}`;
  const base = `${summary.companyName} — ${summary.positionTitle}: placement confirmed.`;
  const counts = ` Closed ${closedText}, withdrew ${offersText}.`;

  const toastText =
    `${base}${counts}`.length <= 120 ? `${base}${counts}` : base;

  setStudentFlash(event.cookies, toastText, { tone: "success" });

  return redirect(
    303,
    `/student/external/${encodeURIComponent(event.params.request)}`
  );
};
