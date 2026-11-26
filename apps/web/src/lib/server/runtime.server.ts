import { createAppLayer } from "@catalyst-v2/core/layers";
import { ManagedRuntime } from "effect";

import { db } from "../../services";
import { GmailNoticeMailer } from "./notice-mailer.server.js";

export const runtime = ManagedRuntime.make(
  createAppLayer(db, { noticeMailer: GmailNoticeMailer })
);
