#!/usr/bin/env -S bun
import { Migration, MigrationCLI } from "@prisma/orm-postgres/migration";

import type { Contract as End } from "../../snapshots/28026a4ac31937e35893693890d57f419e9605690bfddfa32b7a072a0cf59f1d/contract";
import endContract from "../../snapshots/28026a4ac31937e35893693890d57f419e9605690bfddfa32b7a072a0cf59f1d/contract.json" with { type: "json" };
import type { Contract as Start } from "../../snapshots/a7eedf3e227df40142b3b2103d1b1ee0b16035ab37865d057dc42048595f20fa/contract";
import startContract from "../../snapshots/a7eedf3e227df40142b3b2103d1b1ee0b16035ab37865d057dc42048595f20fa/contract.json" with { type: "json" };

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      ...this.renameColumn({
        schema: "public",
        table: "users",
        column: "gender",
        to: "sex",
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
