import "dotenv/config";
import { defineConfig as ormConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";
import { applyDatabaseUrlFromPostgres } from "./lib/env-url";

// Same POSTGRES_* → DATABASE_URL derivation as the Next app (lib/env.ts).
applyDatabaseUrlFromPostgres();

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./prisma/contract.prisma",
    db: {
      connection: process.env["DATABASE_URL"]!,
    },
    migrations: {
      dir: "./prisma/migrations",
    },
  }),
});
