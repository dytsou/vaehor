import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const schedule = { where: vi.fn(), include: vi.fn(), first: vi.fn() };
  schedule.where.mockReturnValue(schedule);
  schedule.include.mockReturnValue(schedule);
  const attempt = { create: vi.fn() };
  const query = vi.fn();
  // Stand-in for tx.raw.sql`...`: records the SQL so tests can assert on it.
  const rawSql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const plan = { strings: [...strings], values };
    return { returnsRow: () => ({ build: () => plan }) };
  };
  const client = {
    raw: { sql: rawSql },
    query,
    orm: {
      public: { ScheduledUpload: schedule, ScheduledUploadAttempt: attempt },
    },
  };
  return { client, query, transaction: vi.fn(), schedule, attempt };
});

vi.mock("@/lib/db", () => ({
  db: {
    ...mocks.client,
    transaction: mocks.transaction,
  },
}));

import { claimDueScheduledUploadForRelease } from "@/lib/services/scheduled-upload";

function claimedSchedule() {
  return {
    id: "schedule-race",
    creatorEmail: "owner@example.com",
    destinationId: "destination",
    scheduledAt: new Date("2026-09-30T11:00:00.000Z"),
    status: "RELEASING",
    itemCount: 1,
    totalBytes: 1n,
    stagedBytes: 1n,
    stageCompleteAt: new Date("2026-09-30T10:00:00.000Z"),
    firstWriteAttemptAt: null,
    items: [],
  };
}

describe("scheduled upload database claim", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (callback) =>
      callback(mocks.client),
    );
    mocks.schedule.first.mockResolvedValue(claimedSchedule());
    mocks.attempt.create.mockResolvedValue({ id: "attempt-1" });
  });

  it("grants only one of two racing workers the due row lease", async () => {
    mocks.query
      .mockResolvedValueOnce([{ id: "schedule-race", leaseRecovered: false }])
      .mockResolvedValueOnce([]);

    const results = await Promise.all([
      claimDueScheduledUploadForRelease(),
      claimDueScheduledUploadForRelease(),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(mocks.attempt.create).toHaveBeenCalledOnce();
    for (const [plan] of mocks.query.mock.calls) {
      const sql = (plan as { strings: string[] }).strings.join(" ");
      expect(sql).toMatch(/FOR UPDATE\s+SKIP LOCKED/);
      expect(sql).toContain('"scheduledAt" <= statement_timestamp()');
      expect(sql).toContain('"releaseLeaseUntil" <= statement_timestamp()');
    }
  });

  it("marks an expired RELEASING lease as recovered", async () => {
    mocks.query.mockResolvedValueOnce([
      { id: "schedule-race", leaseRecovered: true },
    ]);

    const result = await claimDueScheduledUploadForRelease();

    expect(result?.leaseRecovered).toBe(true);
    expect(result?.schedule.id).toBe("schedule-race");
    expect(mocks.query).toHaveBeenCalledOnce();
  });
});
