import { createAppLayer } from "@catalyst-v2/core/layers";
import { ManagedRuntime } from "effect";

import { db } from "@/services";

import { R2FilesStorage } from "./file-storage.server.js";
import { GmailNoticeMailer } from "./notice-mailer.server.js";

export const runtime = ManagedRuntime.make(
  createAppLayer(db, {
    fileStorage: R2FilesStorage,
    noticeMailer: GmailNoticeMailer,
  })
);
