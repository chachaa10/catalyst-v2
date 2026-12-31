import { Schema } from "effect";

import { isValidIsoDate } from "./week.js";

export const journalEntrySchema = Schema.Struct({
  body: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.isMinLength(1),
      Schema.isMaxLength(4000)
    )
  ),
  entryDate: Schema.String.pipe(
    Schema.check(
      Schema.isTrimmed(),
      Schema.makeFilter((value: string) => isValidIsoDate(value))
    )
  ),
});
