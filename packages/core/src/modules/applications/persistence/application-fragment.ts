import type { CollectionRowOf } from "@catalyst-v2/db";

import type { TransactionClient } from "./student-shared";

const applicationSelectFields = [
  "acknowledgedAt",
  "acknowledgmentText",
  "acknowledgmentVersion",
  "appliedAt",
  "branchId",
  "coverNote",
  "decidedAt",
  "decidedById",
  "documentsSnapshot",
  "endorsementFileId",
  "enrollmentId",
  "id",
  "readAt",
  "recordVersion",
  "rejectionReason",
  "resumeFileId",
  "slug",
  "status",
  "studentId",
  "termsSnapshot",
  "withdrawalReason",
  "withdrawnAt",
] as const;

export const applicationFragment = (client: TransactionClient) =>
  client.orm.public.Application.fragment((application) =>
    application
      .select(...applicationSelectFields)
      .include("branch", (branch) =>
        branch
          .select("id")
          .include("location", (location) => location.select("address"))
      )
      .include("endorsementFile", (file) =>
        file.select("createdAt", "id", "originalFilename", "slug")
      )
      .include("enrollment", (enrollment) =>
        enrollment
          .select("programId", "yearLevel")
          .include("program", (program) =>
            program.select(
              "abbreviation",
              "id",
              "name",
              "ojtStartYear",
              "requiredHoursDefault",
              "slug"
            )
          )
          .include("section", (section) => section.select("generatedName"))
      )
      .include("offers", (offer) =>
        offer
          .select(
            "createdAt",
            "declineReason",
            "expiresAt",
            "id",
            "offeredBranchId",
            "previousOfferId",
            "respondedAt",
            "senderNote",
            "slug",
            "status",
            "versionNo",
            "withdrawnReason"
          )
          .orderBy((x) => x.createdAt.desc())
      )
      .include("posting", (posting) =>
        posting
          .select(
            "allowReapply",
            "archivedAt",
            "branchBased",
            "companyId",
            "deadline",
            "id",
            "positionTitle",
            "slug",
            "status",
            "takedownStatus"
          )
          .include("branches", (branch) =>
            branch
              .select(
                "targetReachedAt",
                "keptOpenAt",
                "closedAt",
                "closeReason",
                "id",
                "target"
              )
              .orderBy((x) => x.id.asc())
              .include("location", (location) => location.select("address"))
          )
          .include("company", (company) =>
            company.select("registeredName", "vacantAt")
          )
          .include("postingPrograms", (postingProgram) =>
            postingProgram
              .include("program", (program) =>
                program.select(
                  "abbreviation",
                  "id",
                  "name",
                  "ojtStartYear",
                  "requiredHoursDefault",
                  "slug"
                )
              )
              .orderBy((x) => x.programId.asc())
          )
          .include("postingSkills", (postingSkill) =>
            postingSkill
              .select("skillType")
              .orderBy((x) => x.id.asc())
              .include("skill", (skill) => skill.select("name", "slug"))
          )
      )
      .include("resumeFile", (file) =>
        file.select("createdAt", "id", "originalFilename", "scanStatus", "slug")
      )
      .include("student", (student) =>
        student
          .select("email", "id", "name", "phoneNumber")
          .include("studentProfile", (profile) => profile.select("studentId"))
          .include("studentSkills", (studentSkill) =>
            studentSkill.include("skill", (skill) =>
              skill.select("archivedAt", "name", "slug")
            )
          )
      )
  );

export type ApplicationRecord = CollectionRowOf<
  ReturnType<ReturnType<typeof applicationFragment>>
>;
