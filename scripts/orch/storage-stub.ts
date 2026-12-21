import { startStorageStub } from "../../apps/web/test/e2e/storage-stub.ts";

await startStorageStub();

console.log("storage stub listening on 127.0.0.1:9000");
