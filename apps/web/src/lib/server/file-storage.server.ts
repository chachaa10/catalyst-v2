import { createFilesSdkStorage } from "@catalyst-v2/core/documents";

import { ENV } from "@/env.server";

export const FilesSdkStorage = createFilesSdkStorage({
  get accessKeyId() {
    return ENV.AWS_ACCESS_KEY_ID;
  },
  bucket: "assets",
  get endpoint() {
    return ENV.AWS_ENDPOINT_URL_S3;
  },
  get region() {
    return ENV.AWS_REGION;
  },
  get secretAccessKey() {
    return ENV.AWS_SECRET_ACCESS_KEY;
  },
});
