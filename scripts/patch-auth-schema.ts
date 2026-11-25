import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const defaultPath = path.join(
  root,
  "packages",
  "db",
  "prisma",
  "schema",
  "auth.prisma"
);
const schemaPath = process.argv[2] ?? defaultPath;

/**
 * Stop the script with a clear message.
 */
const fail = (message: string): never => {
  console.error(`patch-auth-schema: ${message}`);
  process.exit(1);
};

const schema = readFileSync(schemaPath, "utf-8");
const start = schema.indexOf("model User {");
if (start === -1) {
  fail("The User model is missing.");
}

const end = schema.indexOf("\n}", start);
if (end === -1) {
  fail("The User model is not closed.");
}

let block = schema.slice(start, end);

const addMustChangePassword = (value: string): string => {
  if (value.includes("mustChangePassword")) {
    return value;
  }

  return value.replace(
    /(?<line>\n\s*emailVerified\s+Boolean\s+@default\(false\))/u,
    "$<line>\n  mustChangePassword Boolean   @default(false)"
  );
};

const addRoleAssignments = (value: string): string => {
  if (value.includes("roleAssignments")) {
    return value;
  }

  return value.replace(
    /(?<line>\n\s*accounts\s+Account\[\])/u,
    "$<line>\n  roleAssignments    UserRoleAssignment[]"
  );
};

const addStateFields = (value: string): string => {
  if (value.includes("username")) {
    return value;
  }

  return value.replace(
    /(?<line>\n\s*emailVerified\s+Boolean\s+@default\(false\))/u,
    "$<line>\n  username           String?   @unique\n  state              UserState @default(invited)"
  );
};

const addInvitations = (value: string): string => {
  if (value.includes("invitationsSent")) {
    return value;
  }

  return value.replace(
    /(?<line>\n\s*roleAssignments\s+UserRoleAssignment\[\])/u,
    '$<line>\n  invitationsSent    Invitation[] @relation("InvitationSender")'
  );
};

const addTermsAcceptances = (value: string): string => {
  if (value.includes("termsAcceptances")) {
    return value;
  }

  return value.replace(
    /(?<line>\n\s*invitationsSent\s+Invitation\[\]\s+@relation\("InvitationSender"\))/u,
    "$<line>\n  termsAcceptances   TermsAcceptance[]"
  );
};

const nextBlock = addTermsAcceptances(
  addInvitations(
    addRoleAssignments(addStateFields(addMustChangePassword(block)))
  )
);
if (!nextBlock.includes("mustChangePassword")) {
  fail("The emailVerified field is missing.");
}

if (!nextBlock.includes("username")) {
  fail("The username field is missing.");
}

if (!nextBlock.includes("roleAssignments")) {
  fail("The accounts field is missing.");
}

if (!nextBlock.includes("invitationsSent")) {
  fail("The roleAssignments field is missing.");
}

if (!nextBlock.includes("termsAcceptances")) {
  fail("The termsAcceptances field is missing.");
}

if (nextBlock === block) {
  console.log("patch-auth-schema: No change needed.");
  process.exit(0);
}

block = nextBlock;
writeFileSync(
  schemaPath,
  schema.slice(0, start) + block + schema.slice(end),
  "utf-8"
);
console.log(`patch-auth-schema: Updated ${schemaPath}.`);
