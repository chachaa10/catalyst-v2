import type { CustomAdapter } from "better-auth/adapters";
import { createAdapterFactory } from "better-auth/adapters";

import type { DatabaseClient } from "@catalyst-v2/db";

type WhereCondition = {
  connector?: "AND" | "OR" | undefined;
  field: string;
  mode?: "insensitive" | "sensitive" | undefined;
  operator?:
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
    | "starts_with"
    | undefined;
  value: unknown;
};

class SqlStatement {
  readonly fragments: string[] = [""];
  readonly values: unknown[] = [];

  text(value: string) {
    this.fragments[this.fragments.length - 1] += value;
    return this;
  }

  param(value: unknown) {
    this.values.push(value instanceof Date ? value.toISOString() : value);
    this.fragments.push("");
    return this;
  }
}

const tableNames: Record<string, string> = {
  account: "accounts",
  session: "sessions",
  twofactor: "two_factors",
  user: "users",
  verification: "verifications",
};

const columnOverrides: Record<string, string> = {
  impersonatedById: "impersonated_by",
};

const quote = (identifier: string) => `"${identifier.replaceAll('"', '""')}"`;

const rawTag = (statement: SqlStatement) =>
  Object.assign([...statement.fragments], {
    raw: [...statement.fragments],
  }) as unknown as TemplateStringsArray;

const fieldColumn = (field: string) =>
  columnOverrides[field] ??
  field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

const escapeLike = (value: unknown) =>
  String(value).replace(/[\\%_]/g, (match) => `\\${match}`);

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
    const items = Array.isArray(condition.value)
      ? condition.value.filter((value) => value !== null && value !== undefined)
      : [];

    if (items.length === 0) {
      statement.text(operator === "in" ? "FALSE" : "TRUE");
      return;
    }

    statement.text(`${column} ${operator === "in" ? "IN" : "NOT IN"} (`);
    items.forEach((item, index) => {
      if (index > 0) {
        statement.text(", ");
      }

      statement.param(item);
    });
    statement.text(")");
    return;
  }

  if (
    operator === "contains" ||
    operator === "starts_with" ||
    operator === "ends_with"
  ) {
    const text = escapeLike(condition.value);
    const pattern =
      operator === "contains"
        ? `%${text}%`
        : operator === "starts_with"
          ? `${text}%`
          : `%${text}`;

    statement.text(
      `${column} ${insensitive ? "ILIKE" : "LIKE"} `
    );
    statement.param(pattern);
    statement.text(" ESCAPE '\\'");
    return;
  }

  if (insensitive && (operator === "eq" || operator === "ne")) {
    statement.text(`LOWER(${column}) ${operator === "eq" ? "=" : "<>"} LOWER(`);
    statement.param(condition.value);
    statement.text(")");
    return;
  }

  const sqlOperator =
    operator === "eq"
      ? "="
      : operator === "ne"
        ? "<>"
        : operator === "gt"
          ? ">"
          : operator === "gte"
            ? ">="
            : operator === "lt"
              ? "<"
              : "<=";

  statement.text(`${column} ${sqlOperator} `);
  statement.param(condition.value);
};

const whereSql = (where: WhereCondition[] | undefined, statement: SqlStatement) => {
  if (where === undefined || where.length === 0) {
    return;
  }

  const andParts: SqlStatement[] = [];
  let orParts: SqlStatement[] = [];

  const flushOr = () => {
    if (orParts.length > 0) {
      const combined = new SqlStatement();
      combined.text("(");
      orParts.forEach((part, index) => {
        if (index > 0) {
          combined.text(" OR ");
        }

        combined.fragments[combined.fragments.length - 1] +=
          part.fragments[0] ?? "";
        combined.fragments.push(...part.fragments.slice(1));
        combined.values.push(...part.values);
      });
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
  andParts.forEach((part, index) => {
    if (index > 0) {
      statement.text(" AND ");
    }

    statement.fragments[statement.fragments.length - 1] +=
      part.fragments[0] ?? "";
    statement.fragments.push(...part.fragments.slice(1));
    statement.values.push(...part.values);
  });
};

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
    adapter:
      ({ getDefaultModelName, schema }): CustomAdapter => {
        const tableOf = (model: string) => {
          const key = getDefaultModelName(model).toLowerCase();
          const table = tableNames[key];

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
          const columns = fields.map((field) => ({
            alias: field,
            column: fieldColumn(field),
          }));

          const sqlPublic = client.sql.public as unknown as Record<
            string,
            { columns: Record<string, unknown> }
          >;
          const tableColumns = sqlPublic[table]?.columns ?? {};

          return {
            columns,
            rowSpec: Object.fromEntries(
              columns.map(({ alias, column }) => [alias, tableColumns[column]])
            ),
            selectSql: columns
              .map(({ alias, column }) => `${quote(column)} AS ${quote(alias)}`)
              .join(", "),
            table,
          };
        };

        const runRows = async <T extends Record<string, unknown>>(
          statement: SqlStatement,
          spec: Record<string, unknown>
        ): Promise<T[]> => {
          const plan = client.raw
            .sql(
              rawTag(statement),
              ...(statement.values as Parameters<DatabaseClient["raw"]["sql"]>[1][])
            )
            .returnsRow(spec as never)
            .build();

          return (await client.query(plan)) as T[];
        };

        const runCount = async (statement: SqlStatement): Promise<number> => {
          const plan = client.raw
            .sql(
              rawTag(statement),
              ...(statement.values as Parameters<DatabaseClient["raw"]["sql"]>[1][])
            )
            .returnsRow({ total: "pg/int8number@1" })
            .build();
          const rows = (await client.query(plan)) as { total: number }[];

          return rows[0]?.total ?? 0;
        };

        const runAffected = async (statement: SqlStatement): Promise<number> => {
          const plan = client.raw
            .sql(
              rawTag(statement),
              ...(statement.values as Parameters<DatabaseClient["raw"]["sql"]>[1][])
            )
            .affectedCount()
            .build();

          return (await client.execute(plan)).affectedRows;
        };

        const setClause = (
          data: Record<string, unknown>,
          statement: SqlStatement
        ) => {
          const entries = Object.entries(data).filter(
            ([, value]) => value !== undefined
          );

          entries.forEach(([field, value], index) => {
            if (index > 0) {
              statement.text(", ");
            }

            const column = quote(fieldColumn(field));

            if (value === null) {
              statement.text(`${column} = NULL`);
              return;
            }

            statement.text(`${column} = `);
            statement.param(value);
          });
        };

        return {
          async create({ data, model, select }) {
            const { columns, rowSpec, selectSql, table } = columnsFor(model);
            const values = data as Record<string, unknown>;
            const inserted = columns.filter(({ alias }) => {
              const value = values[alias];
              return value !== null && value !== undefined;
            });
            const statement = new SqlStatement();

            statement.text(`INSERT INTO ${quote(table)} (`);
            inserted.forEach(({ column }, index) => {
              if (index > 0) {
                statement.text(", ");
              }

              statement.text(quote(column));
            });
            statement.text(") VALUES (");
            inserted.forEach(({ alias }, index) => {
              if (index > 0) {
                statement.text(", ");
              }

              statement.param(values[alias]);
            });
            statement.text(`) RETURNING ${selectSql}`);

            const rows = await runRows(statement, rowSpec);
            return rows[0] as never;
          },

          async update({ model, update, where }) {
            const { rowSpec, selectSql, table } = columnsFor(model);
            const statement = new SqlStatement();

            statement.text(`UPDATE ${quote(table)} SET `);
            setClause(update as Record<string, unknown>, statement);
            whereSql(where, statement);
            statement.text(` RETURNING ${selectSql}`);

            const rows = await runRows(statement, rowSpec);
            return (rows[0] ?? null) as never;
          },

          async updateMany({ model, update, where }) {
            const statement = new SqlStatement();

            statement.text(`UPDATE ${quote(tableOf(model))} SET `);
            setClause(update as Record<string, unknown>, statement);
            whereSql(where, statement);

            return runAffected(statement);
          },

          async findOne({ model, select, where }) {
            const { rowSpec, selectSql, table } = columnsFor(model, select);
            const statement = new SqlStatement();

            statement.text(`SELECT ${selectSql} FROM ${quote(table)}`);
            whereSql(where, statement);
            statement.text(" LIMIT 1");

            const rows = await runRows(statement, rowSpec);
            return (rows[0] ?? null) as never;
          },

          async findMany({ limit, model, offset, select, sortBy, where }) {
            const { rowSpec, selectSql, table } = columnsFor(model, select);
            const statement = new SqlStatement();

            statement.text(`SELECT ${selectSql} FROM ${quote(table)}`);
            whereSql(where, statement);

            if (sortBy?.field !== undefined) {
              statement.text(
                ` ORDER BY ${quote(fieldColumn(sortBy.field))} ${sortBy.direction === "desc" ? "DESC" : "ASC"}`
              );
            }

            statement.text(" LIMIT ");
            statement.param(limit || 100);
            statement.text(" OFFSET ");
            statement.param(offset || 0);

            return (await runRows(statement, rowSpec)) as never;
          },

          async delete({ model, where }) {
            const statement = new SqlStatement();

            statement.text(`DELETE FROM ${quote(tableOf(model))}`);
            whereSql(where, statement);
            await runAffected(statement);
          },

          async deleteMany({ model, where }) {
            const statement = new SqlStatement();

            statement.text(`DELETE FROM ${quote(tableOf(model))}`);
            whereSql(where, statement);
            return runAffected(statement);
          },

          async count({ model, where }) {
            const statement = new SqlStatement();

            statement.text(
              `SELECT COUNT(*) AS "total" FROM ${quote(tableOf(model))}`
            );
            whereSql(where, statement);
            return runCount(statement);
          },

          async consumeOne({ model, where }) {
            const { rowSpec, selectSql, table } = columnsFor(model);
            const statement = new SqlStatement();

            statement.text(`DELETE FROM ${quote(table)}`);
            whereSql(where, statement);
            statement.text(` RETURNING ${selectSql} LIMIT 1`);

            const rows = await runRows(statement, rowSpec);
            return (rows[0] ?? null) as never;
          },
        };
      },
  });