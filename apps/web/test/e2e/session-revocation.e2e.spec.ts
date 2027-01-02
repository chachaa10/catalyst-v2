import { readFile } from "node:fs/promises";

import type { APIRequestContext } from "@playwright/test";

import { emailOtpForChallenge } from "./admin.fixture";
import type { AuthRoleUser } from "./auth-roles.fixture";
import { baseURL, e2eDatabaseUrl } from "./env";
import { expect, resetRateLimits, test } from "./rate-limit.fixture";
import {
  seedSessionRevocationFixture,
  uploadedFileSlug,
} from "./session-revocation.fixture";

const raw = { maxRedirects: 0 };
const formPost = { ...raw, headers: { accept: "text/html", origin: baseURL } };

const signInStudent = async (
  request: APIRequestContext,
  { email, password }: AuthRoleUser
) => {
  const login = await request.post("/login?/signIn", {
    ...formPost,
    form: { email, password },
  });

  expect(login.status()).toBe(303);
  expect(login.headers()["location"]).toBe("/login/mfa?method=otp");

  const verify = await request.post("/login/mfa?method=otp&/otp", {
    ...formPost,
    form: { code: await emailOtpForChallenge(request) },
  });

  expect(verify.status()).toBe(303);
  expect(verify.headers()["location"]).toBe("/");
};

const assertRecordAccess = async (
  request: APIRequestContext,
  record: string,
  deniedRecord: string,
  title: string
) => {
  await resetRateLimits();

  const detail = await request.get(record, raw);
  expect(detail.status()).toBe(200);
  const csv = await request.get(`${record}/export?format=csv`, raw);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain(title);

  const otherDetail = await request.get(deniedRecord, raw);
  const otherCsv = await request.get(`${deniedRecord}/export?format=csv`, raw);
  expect(otherDetail.status()).toBe(404);
  expect(otherCsv.status()).toBe(404);
};

for (const path of ["internal", "external"] as const) {
  test(`revoked student session loses its record, export, notice and private file on the ${
    path
  } path`, async ({ browser, context: stale }) => {
    test.setTimeout(120_000);

    const fixture = await seedSessionRevocationFixture(e2eDatabaseUrl());

    const [owned, foreign, owner, other] =
      path === "internal"
        ? [fixture.internal, fixture.external, fixture.owner, fixture.other]
        : [fixture.external, fixture.internal, fixture.other, fixture.owner];

    const record = `/student/records/${owned.slug}`;
    const deniedRecord = `/student/records/${foreign.slug}`;
    const notices = `/student/notifications?q=${fixture.key}`;
    const title = `Private update ${fixture.key} ${path}`;
    const current = await browser.newContext({ baseURL });
    const unrelated = await browser.newContext({ baseURL });

    try {
      await signInStudent(stale.request, owner);
      await assertRecordAccess(
        stale.request,
        record,
        deniedRecord,
        owned.positionTitle
      );

      const name = "session-boundary.jpg";

      const bytes = await readFile(
        new URL("../registration-1.jpg", import.meta.url)
      );

      const upload = await stale.request.post(
        "/student/documents?/uploadSupporting",
        {
          ...formPost,
          multipart: {
            supporting: { buffer: bytes, mimeType: "image/jpeg", name },
          },
        }
      );

      expect(upload.status()).toBe(200);

      const fileSlug = await uploadedFileSlug(
        e2eDatabaseUrl(),
        owner.slug,
        name
      );

      const filePath = `/student/files/${fileSlug}`;
      const file = await stale.request.get(filePath, raw);
      expect(file.status()).toBe(303);
      const grantPath = file.headers()["location"] ?? "";
      expect(grantPath).toMatch(/^\/files\//u);
      const download = await stale.request.get(grantPath, raw);
      expect(download.status()).toBe(200);
      const downloadedBytes = await download.body();
      expect(downloadedBytes.equals(bytes)).toBe(true);

      await signInStudent(current.request, owner);
      await signInStudent(unrelated.request, other);
      const otherFile = await unrelated.request.get(filePath, raw);
      expect(otherFile.status()).toBe(404);
      await assertRecordAccess(
        unrelated.request,
        deniedRecord,
        record,
        foreign.positionTitle
      );
      await assertRecordAccess(
        stale.request,
        record,
        deniedRecord,
        owned.positionTitle
      );
      const mine = await stale.request.get(notices, raw);
      expect(await mine.text()).toContain(title);
      const theirs = await unrelated.request.get(notices, raw);
      expect(await theirs.text()).not.toContain(title);
      const oldCookies = await stale.cookies();

      const revoked = await current.request.post(
        "/student/security?/revokeOtherSessions",
        {
          ...formPost,
          form: {},
        }
      );

      expect(revoked.status()).toBe(303);
      expect(revoked.headers()["location"]).toBe("/student/security");

      const requestWithRevokedCookies = async (url: string) => {
        await stale.addCookies(oldCookies);

        return await stale.request.get(url, raw);
      };

      const assertLoginRedirect = async (url: string) => {
        const rejected = await requestWithRevokedCookies(url);
        expect(rejected.status(), url).toBe(303);
        expect(rejected.headers()["location"]).toBe("/login");
      };

      await assertLoginRedirect(notices);
      await assertLoginRedirect(record);
      await assertLoginRedirect(`${record}/export?format=csv`);
      await assertLoginRedirect(filePath);
      const revokedDownload = await requestWithRevokedCookies(grantPath);
      expect(revokedDownload.status()).toBe(404);

      await assertRecordAccess(
        current.request,
        record,
        deniedRecord,
        owned.positionTitle
      );
      await assertRecordAccess(
        unrelated.request,
        deniedRecord,
        record,
        foreign.positionTitle
      );
      const activeNotices = await current.request.get(notices, raw);
      expect(await activeNotices.text()).toContain(title);
      const stillAvailable = await current.request.get(grantPath, raw);
      expect(stillAvailable.status()).toBe(200);
      const stillAvailableBytes = await stillAvailable.body();
      expect(stillAvailableBytes.equals(bytes)).toBe(true);
    } finally {
      await Promise.all([current.close(), unrelated.close()]);
    }
  });
}
