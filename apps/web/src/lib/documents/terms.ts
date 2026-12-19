import {
  builtInTerms,
  builtInUpdated,
  builtInVersion,
} from "@catalyst-v2/core/identity-client";

import type { SchoolDocument } from "./document-content.js";

export const schoolTerms: SchoolDocument = {
  sections: builtInTerms.sections,
  summary: builtInTerms.summary,
  title: builtInTerms.title,
  updated: builtInUpdated,
  version: builtInVersion,
};
