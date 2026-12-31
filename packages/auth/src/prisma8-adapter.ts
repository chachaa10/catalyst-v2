import type { DatabaseClient } from "@catalyst-v2/db";
import type { CustomAdapter } from "better-auth/adapters";
import { createAdapterFactory } from "better-auth/adapters";

type AuthValue =
  | Date
  | Uint8Array
  | bigint
  | boolean
  | number
  | string
  | null
  | undefined;

type AuthRow = Record<string, AuthValue>;

type SqlLiteral = string | number | bigint | boolean | Uint8Array;

type WhereValue = AuthValue | readonly AuthValue[];

type AuthTable = keyof DatabaseClient["sql"]["public"];

type AuthOperator =
  | "contains"
  | "ends_with"
  | "eq"
  | "gt"
  | "gte"
  | "in"
  | "lt"
  | "lte"
  | "ne"
  | "not_in"
  | "starts_with";

type ComparisonOperator = Exclude<
  AuthOperator,
  "contains" | "ends_with" | "in" | "not_in" | "starts_with"
>;

type AuthCodec =
  | "pg/bool@1"
  | "pg/date-string@1"
  | "pg/enum@1"
  | "pg/int4@1"
  | "pg/int8@1"
  | "pg/text@1"
  | "pg/timestamptz-date@1"
  | "sql/varchar@1";

type AuthRowSpec = Readonly<
  Record<string, { readonly codecId: AuthCodec; readonly nullable: boolean }>
>;

const authCodecs = [
  "pg/bool@1",
  "pg/date-string@1",
  "pg/enum@1",
  "pg/int4@1",
  "pg/int8@1",
  "pg/text@1",
  "pg/timestamptz-date@1",
  "sql/varchar@1",
] as const satisfies readonly AuthCodec[];

const isAuthCodec = (value: string): value is AuthCodec =>
  authCodecs.some((codec) => codec === value);

interface WhereCondition {
  connector?: "AND" | "OR" | undefined;
  field: string;
  mode?: "insensitive" | "sensitive" | undefined;
  operator?: AuthOperator | undefined;
  value: WhereValue;
}

const isSqlLiteral = (value: WhereValue): value is SqlLiteral =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "bigint" ||
  typeof value === "boolean" ||
  value instanceof Uint8Array;

const sqlLiteral = (value: WhereValue) => {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (isSqlLiteral(value)) {
    return value;
  }

  throw new Error("Unsupported SQL parameter value.");
};

const isAuthValue = (value: unknown): value is AuthValue =>
  value === null ||
  value === undefined ||
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "bigint" ||
  typeof value === "boolean" ||
  value instanceof Date ||
  value instanceof Uint8Array;

const isAuthRow = (value: unknown): value is AuthRow =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value).every(isAuthValue);

const isComparisonOperator = (
  operator: AuthOperator
): operator is ComparisonOperator =>
  operator === "eq" ||
  operator === "ne" ||
  operator === "gt" ||
  operator === "gte" ||
  operator === "lt" ||
  operator === "lte";

const isColumnRef = (
  value: unknown
): value is { readonly codecId: string; readonly nullable: boolean } =>
  typeof value === "object" &&
  value !== null &&
  "codecId" in value &&
  typeof value.codecId === "string" &&
  "nullable" in value &&
  typeof value.nullable === "boolean";

const authColumnFor = (
  client: DatabaseClient,
  table: AuthTable,
  alias: string
) => {
  const column = fieldColumn(alias);

  const ref: unknown = Object.entries(client.sql.public[table].columns).find(
    ([name]) => name === column
  )?.[1];

  if (!isColumnRef(ref)) {
    throw new Error(`Unknown column: ${table}.${column}`);
  }

  const codec: string = ref.codecId;
  const nullable: boolean = ref.nullable;

  if (!isAuthCodec(codec)) {
    throw new Error(`Unknown column codec: ${table}.${column}`);
  }

  const rowCodec = codec === "pg/enum@1" ? "pg/text@1" : codec;
  const cast = codec === "pg/enum@1" ? "::text" : "";

  return { alias, cast, codec, column, nullable, rowCodec };
};

class SqlStatement {
  readonly fragments: string[] = [""];
  readonly values: SqlLiteral[] = [];

  text(value: string) {
    this.fragments[this.fragments.length - 1] += value;

    return this;
  }

  param(value: WhereValue) {
    this.values.push(sqlLiteral(value));
    this.fragments.push("");

    return this;
  }
}

const tableNames = {
  account: "accounts",
  session: "sessions",
  twofactor: "two_factors",
  user: "users",
  verification: "verifications",
} satisfies Record<string, AuthTable>;

const columnOverrides = {
  impersonatedById: "impersonated_by",
} satisfies Record<string, string>;

const comparisonSql = {
  eq: "=",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  ne: "<>",
} satisfies Record<ComparisonOperator, string>;

const quote = (identifier: string) => `"${identifier.replaceAll('"', '""')}"`;

const rawTag = (statement: SqlStatement) =>
  Object.assign([...statement.fragments], { raw: [...statement.fragments] });

const overrideColumn = (field: string) =>
  Object.entries(columnOverrides).find(([name]) => name === field)?.[1];

const fieldColumn = (field: string) =>
  overrideColumn(field) ??
  field.replaceAll(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`);

const isAuthValueList = (value: WhereValue): value is readonly AuthValue[] =>
  Array.isArray(value);

const escapeLike = (value: AuthValue) => {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Uint8Array) {
    return new TextDecoder().decode(value);
  }

  return String(value).replaceAll(/[\\%_]/gu, (match) => `\\${match}`);
};

const likePattern = (
  operator: "contains" | "starts_with" | "ends_with",
  text: string
) => {
  if (operator === "contains") {
    return `%${text}%`;
  }

  if (operator === "starts_with") {
    return `${text}%`;
  }

  return `%${text}`;
};

const inListSql = (
  statement: SqlStatement,
  column: string,
  negated: boolean,
  value: WhereValue
) => {
  const items = isAuthValueList(value)
    ? value.filter((item) => item !== null && item !== undefined)
    : [];

  if (items.length === 0) {
    statement.text(negated ? "TRUE" : "FALSE");

    return;
  }

  statement.text(`${column} ${negated ? "NOT IN" : "IN"} (`);

  for (const [index, item] of items.entries()) {
    if (index > 0) {
      statement.text(", ");
    }

    statement.param(item);
  }

  statement.text(")");
};

const comparisonSign = (operator: AuthOperator) => {
  if (!isComparisonOperator(operator)) {
    throw new Error(`Unsupported SQL operator: ${operator}`);
  }

  return Object.entries(comparisonSql).find(([name]) => name === operator)?.[1];
};

const conditionSql = (condition: WhereCondition, statement: SqlStatement) => {
  const column = quote(fieldColumn(condition.field));
  const operator = condition.operator ?? "eq";
  const insensitive = condition.mode === "insensitive";

  if (operator === "eq" && condition.value === null) {
    statement.text(`${column} IS NULL`);

    return;
  }

  if (operator === "ne" && condition.value === null) {
    statement.text(`${column} IS NOT NULL`);

    return;
  }

  if (operator === "in" || operator === "not_in") {
    inListSql(statement, column, operator === "not_in", condition.value);

    return;
  }

  if (
    operator === "contains" ||
    operator === "starts_with" ||
    operator === "ends_with"
  ) {
    statement.text(`${column} ${insensitive ? "ILIKE" : "LIKE"} `);
    statement.param(
      likePattern(
        operator,
        escapeLike(isAuthValueList(condition.value) ? "" : condition.value)
      )
    );
    statement.text(" ESCAPE '\\'");

    return;
  }

  const sign = comparisonSign(operator) ?? "=";

  if (insensitive && (operator === "eq" || operator === "ne")) {
    statement.text(`LOWER(${column}) ${sign} LOWER(`);
    statement.param(condition.value);
    statement.text(")");

    return;
  }

  statement.text(`${column} ${sign} `);
  statement.param(condition.value);
};

const appendStatement = (target: SqlStatement, part: SqlStatement) => {
  target.fragments[target.fragments.length - 1] += part.fragments[0] ?? "";
  target.fragments.push(...part.fragments.slice(1));
  target.values.push(...part.values);
};

const whereSql = (
  where: WhereCondition[] | undefined,
  statement: SqlStatement
) => {
  if (where === undefined || where.length === 0) {
    return;
  }

  const andParts: SqlStatement[] = [];
  let orParts: SqlStatement[] = [];

  const flushOr = () => {
    if (orParts.length > 0) {
      const combined = new SqlStatement();
      combined.text("(");

      for (const [index, part] of orParts.entries()) {
        if (index > 0) {
          combined.text(" OR ");
        }

        appendStatement(combined, part);
      }

      combined.text(")");
      andParts.push(combined);
      orParts = [];
    }
  };

  for (const condition of where) {
    const part = new SqlStatement();
    conditionSql(condition, part);

    if (condition.connector === "OR") {
      orParts.push(part);
      continue;
    }

    flushOr();
    andParts.push(part);
  }

  flushOr();

  if (andParts.length === 0) {
    return;
  }

  statement.text(" WHERE ");

  for (const [index, part] of andParts.entries()) {
    if (index > 0) {
      statement.text(" AND ");
    }

    appendStatement(statement, part);
  }
};

const rawPlan = (client: DatabaseClient, statement: SqlStatement) =>
  client.raw.sql(rawTag(statement), ...statement.values);

const runRows = async (
  client: DatabaseClient,
  statement: SqlStatement,
  spec: AuthRowSpec
) => {
  const plan = rawPlan(client, statement).returnsRow(spec).build();
  const rows = await client.query(plan);

  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([field, value]) => [
        field,
        isAuthValue(value) ? value : String(value),
      ])
    )
  );
};

const runCount = async (client: DatabaseClient, statement: SqlStatement) => {
  const plan = rawPlan(client, statement)
    .returnsRow({ total: "pg/int8number@1" })
    .build();

  const rows = await client.query(plan);

  return rows[0]?.total ?? 0;
};

const runAffected = async (client: DatabaseClient, statement: SqlStatement) => {
  const plan = rawPlan(client, statement).affectedCount().build();
  const result = await client.execute(plan);

  return result.affectedRows;
};

const setClause = (data: AuthRow, statement: SqlStatement) => {
  const entries = Object.entries(data).filter(
    ([, value]) => value !== undefined
  );

  for (const [index, [field, value]] of entries.entries()) {
    if (index > 0) {
      statement.text(", ");
    }

    const column = quote(fieldColumn(field));

    if (value === null) {
      statement.text(`${column} = NULL`);

      continue;
    }

    statement.text(`${column} = `);
    statement.param(value);
  }
};

const insertColumnsSql = (
  statement: SqlStatement,
  columns: readonly { readonly column: string }[]
) => {
  for (const [index, { column }] of columns.entries()) {
    if (index > 0) {
      statement.text(", ");
    }

    statement.text(quote(column));
  }
};

const insertValuesSql = (
  statement: SqlStatement,
  values: AuthRow,
  columns: readonly { readonly alias: string }[]
) => {
  for (const [index, { alias }] of columns.entries()) {
    if (index > 0) {
      statement.text(", ");
    }

    statement.param(values[alias]);
  }
};

function authRow<T>(
  row: AuthRow,
  fields: readonly (keyof T & string)[] | readonly string[]
): T;
function authRow(row: AuthRow, fields: readonly string[]) {
  return Object.fromEntries(fields.map((field) => [field, row[field]]));
}

export const createPrisma8Adapter = (client: DatabaseClient) =>
  createAdapterFactory({
    config: {
      adapterId: "prisma8",
      adapterName: "Prisma 8 Adapter",
      supportsArrays: true,
      supportsNumericIds: true,
      supportsUUIDs: true,
      transaction: false,
      usePlural: false,
    },
    adapter: ({ getDefaultModelName, schema }) => {
      const tableOf = (model: string) => {
        const key = getDefaultModelName(model).toLowerCase();

        const table = Object.entries(tableNames).find(
          ([name]) => name === key
        )?.[1];

        if (table === undefined) {
          throw new Error(`Unknown Better Auth model: ${model}`);
        }

        return table;
      };

      const fieldsOf = (model: string) => {
        const defaultName = getDefaultModelName(model);
        const fields = schema[defaultName]?.fields ?? {};

        return Object.keys(fields);
      };

      const columnsFor = (model: string, select?: string[]) => {
        const table = tableOf(model);
        const fields = select ?? fieldsOf(model);

        const columns = fields.map((field) =>
          authColumnFor(client, table, field)
        );

        return {
          aliases: columns.map(({ alias }) => alias),
          columns,
          rowSpec: Object.fromEntries(
            columns.map(({ alias, nullable, rowCodec }) => [
              alias,
              { codecId: rowCodec, nullable },
            ])
          ),
          selectSql: columns
            .map(
              ({ alias, cast, column }) =>
                `${quote(column)}${cast} AS ${quote(alias)}`
            )
            .join(", "),
          table,
        };
      };

      const adapter: CustomAdapter = {
        async create({ data, model }) {
          const { aliases, columns, rowSpec, selectSql, table } =
            columnsFor(model);

          const values: AuthRow = data;

          const inserted = columns.filter(({ alias }) => {
            const value = values[alias];

            return value !== null && value !== undefined;
          });

          const statement = new SqlStatement();

          statement.text(`INSERT INTO ${quote(table)} (`);
          insertColumnsSql(statement, inserted);
          statement.text(") VALUES (");
          insertValuesSql(statement, values, inserted);
          statement.text(`) RETURNING ${selectSql}`);

          const [row] = await runRows(client, statement, rowSpec);

          return await authRow(row ?? {}, aliases);
        },

        async update({ model, update, where }) {
          const { aliases, rowSpec, selectSql, table } = columnsFor(model);
          const statement = new SqlStatement();

          statement.text(`UPDATE ${quote(table)} SET `);

          if (!isAuthRow(update)) {
            throw new Error("Invalid Better Auth update payload.");
          }

          setClause(update, statement);
          whereSql(where, statement);
          statement.text(` RETURNING ${selectSql}`);

          const [row] = await runRows(client, statement, rowSpec);

          return await (row === undefined ? null : authRow(row, aliases));
        },

        async updateMany({ model, update, where }) {
          const statement = new SqlStatement();

          statement.text(`UPDATE ${quote(tableOf(model))} SET `);

          if (!isAuthRow(update)) {
            throw new Error("Invalid Better Auth update payload.");
          }

          setClause(update, statement);
          whereSql(where, statement);

          return await runAffected(client, statement);
        },

        async findOne({ model, select, where }) {
          const { aliases, rowSpec, selectSql, table } = columnsFor(
            model,
            select
          );

          const statement = new SqlStatement();

          statement.text(`SELECT ${selectSql} FROM ${quote(table)}`);
          whereSql(where, statement);
          statement.text(" LIMIT 1");

          const [row] = await runRows(client, statement, rowSpec);

          return await (row === undefined ? null : authRow(row, aliases));
        },

        async findMany({ limit, model, offset, select, sortBy, where }) {
          const { aliases, rowSpec, selectSql, table } = columnsFor(
            model,
            select
          );

          const statement = new SqlStatement();

          statement.text(`SELECT ${selectSql} FROM ${quote(table)}`);
          whereSql(where, statement);

          if (sortBy?.field !== undefined) {
            statement.text(
              ` ORDER BY ${quote(fieldColumn(sortBy.field))} ${sortBy.direction === "desc" ? "DESC" : "ASC"}`
            );
          }

          statement.text(" LIMIT ");
          statement.param(limit ?? 100);
          statement.text(" OFFSET ");
          statement.param(offset ?? 0);

          const rows = await runRows(client, statement, rowSpec);

          return await Promise.resolve(
            rows.map((row) => authRow(row, aliases))
          );
        },

        async delete({ model, where }) {
          const statement = new SqlStatement();

          statement.text(`DELETE FROM ${quote(tableOf(model))}`);
          whereSql(where, statement);
          await runAffected(client, statement);
        },

        async deleteMany({ model, where }) {
          const statement = new SqlStatement();

          statement.text(`DELETE FROM ${quote(tableOf(model))}`);
          whereSql(where, statement);

          return await runAffected(client, statement);
        },

        async count({ model, where }) {
          const statement = new SqlStatement();

          statement.text(
            `SELECT COUNT(*) AS "total" FROM ${quote(tableOf(model))}`
          );
          whereSql(where, statement);

          return await runCount(client, statement);
        },

        async consumeOne({ model, where }) {
          const { aliases, rowSpec, selectSql, table } = columnsFor(model);
          const target = new SqlStatement();

          target.text(`SELECT ctid FROM ${quote(table)}`);
          whereSql(where, target);
          target.text(" LIMIT 1");

          const statement = new SqlStatement();

          statement.text("WITH target AS (");
          appendStatement(statement, target);
          statement.text(
            `) DELETE FROM ${quote(table)} AS t USING target WHERE t.ctid = target.ctid RETURNING ${selectSql}`
          );

          const [row] = await runRows(client, statement, rowSpec);

          return await (row === undefined ? null : authRow(row, aliases));
        },
      };

      return adapter;
    },
  });
