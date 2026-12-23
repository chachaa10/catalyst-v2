interface R2ObjectBody {
  readonly body: ReadableStream<Uint8Array>;
  readonly httpEtag: string;
  readonly size: number;
}

interface R2PutOptions {
  readonly httpMetadata?: {
    readonly cacheControl?: string;
    readonly contentType?: string;
  };
}

interface R2Bucket {
  delete: (key: string) => Promise<void>;
  get: (key: string) => Promise<R2ObjectBody | null>;
  put: (
    key: string,
    value:
      | ArrayBuffer
      | ArrayBufferView
      | Blob
      | ReadableStream
      | string
      | null,
    options?: R2PutOptions
  ) => Promise<void>;
}

declare module "cloudflare:workers" {
  export const env: {
    readonly FILES: R2Bucket;
  };
}
