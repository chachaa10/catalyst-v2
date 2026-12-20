import { FilesError } from "files-sdk";
import { describe, expect, it } from "vite-plus/test";

import { fileStorageFailureOf } from "./files-sdk-storage";

describe("files-sdk storage failure classification", () => {
  it("marks a retryable provider failure as transient and keeps its message", () => {
    const cause = new FilesError("Provider", "bucket unavailable");

    expect(fileStorageFailureOf(cause)).toMatchObject({
      _tag: "FileStorageError",
      cause,
      detail: "bucket unavailable",
      reason: "storage_failed",
      transient: true,
    });
  });

  it("marks a permanent provider failure as non-transient", () => {
    const cause = new FilesError("Provider", "corrupt object", undefined, {
      permanent: true,
    });

    expect(fileStorageFailureOf(cause).transient).toBeFalsy();
  });

  it("treats a non-provider files error as non-transient", () => {
    const cause = new FilesError("Invalid", "bad key");

    expect(fileStorageFailureOf(cause).transient).toBeFalsy();
  });

  it("treats plain errors as transient with their message as detail", () => {
    const cause = new Error("network down");

    expect(fileStorageFailureOf(cause)).toMatchObject({
      detail: "network down",
      reason: "storage_failed",
      transient: true,
    });
  });

  it("leaves detail empty for a thrown value without a message", () => {
    const failure = fileStorageFailureOf("boom");

    expect(failure.detail).toBeUndefined();
    expect(failure.transient).toBeTruthy();
  });
});
