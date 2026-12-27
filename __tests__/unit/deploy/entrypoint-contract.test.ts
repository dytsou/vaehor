import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../..");

describe("deploy/docker entrypoint contract", () => {
  const dockerfile = readFileSync(resolve(root, "Dockerfile"), "utf8");

  it("installs postgresql-client and dumb-init in the runner stage", () => {
    expect(dockerfile).toContain("postgresql-client");
    expect(dockerfile).toContain("dumb-init");
  });

  it("installs the migration CLI from its own lockfile, not globally", () => {
    expect(dockerfile).toContain("deploy/migrations/package-lock.json");
    expect(dockerfile).toContain("npm ci --omit=dev --ignore-scripts");
    expect(dockerfile).not.toContain("npm install -g prisma");
  });

  it("applies committed migrations and fails the container on error", () => {
    const entrypoint = readFileSync(
      resolve(root, "scripts/entrypoint.sh"),
      "utf8",
    );
    expect(entrypoint).toContain("prisma db migrate --no-advance-ref");
    expect(entrypoint).not.toMatch(/prisma db (update|push)/);
    expect(entrypoint).not.toContain("continuing");
    expect(entrypoint).toContain("set -e");
  });

  it("copies entrypoint.sh with execute permission", () => {
    expect(dockerfile).toContain(
      "COPY --chown=root:root --chmod=755 scripts/entrypoint.sh /app/entrypoint.sh",
    );
  });

  it("wires dumb-init through entrypoint.sh to node server.js", () => {
    expect(dockerfile).toContain(
      'ENTRYPOINT ["dumb-init", "--", "/app/entrypoint.sh"]',
    );
    expect(dockerfile).toContain('CMD ["node", "server.js"]');
  });
});
