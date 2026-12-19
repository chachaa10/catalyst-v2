import {
  builtInPrivacyNotice,
  builtInUpdated,
  builtInVersion,
} from "@catalyst-v2/core/identity";

import type { SchoolDocument } from "./document-content.js";

export const privacyNotice: SchoolDocument = {
  sections: builtInPrivacyNotice.sections,
  summary: builtInPrivacyNotice.summary,
  title: builtInPrivacyNotice.title,
  updated: builtInUpdated,
  version: builtInVersion,
};
