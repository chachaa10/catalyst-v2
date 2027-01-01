import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { PostgresContractSerializer } from "@prisma/orm-target-postgres/target/runtime";
import { Schema } from "effect";

class ContractNormalizer extends PostgresContractSerializer {
  parse(input: Schema.JsonObject) {
    return this.parseSqlContractStructure(input);
  }
}

const contractPath = path.join(
  import.meta.dirname,
  "..",
  "prisma",
  "generated8",
  "contract.json"
);

const parsed: unknown = JSON.parse(readFileSync(contractPath, "utf-8"));
const contractJson = Schema.decodeUnknownSync(Schema.JsonObject)(parsed);
const { formatVersion, ...document } = contractJson;
const normalizer = new ContractNormalizer();

const normalized = {
  formatVersion,
  ...normalizer.parse(document),
};

writeFileSync(contractPath, JSON.stringify(normalized, null, 2));
