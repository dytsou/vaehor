import type { Scalars } from "@prisma/orm-postgres/components/runtime";
import postgres, { type PostgresClient } from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import { applyDatabaseUrlFromPostgres } from "@/lib/env-url";
import type { Contract, Models } from "@/prisma/contract";
import contractJson from "@/prisma/contract.json" with { type: "json" };

export type ShareLink = Scalars<Models.public_ShareLink>;
export type ActivityLog = Scalars<Models.public_ActivityLog>;

// API routes can import db without going through lib/env first.
applyDatabaseUrlFromPostgres();

const globalForDb = globalThis as unknown as {
  db: PostgresClient<Contract> | undefined;
};

export const db: PostgresClient<Contract> =
  globalForDb.db ??
  postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: process.env.DATABASE_URL!,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.db = db;
}
