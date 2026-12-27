import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  // Chainable ORM model: query-building methods return the same model object,
  // terminal methods are spies that each test configures.
  function ormModel() {
    const model = {
      where: vi.fn(),
      with: vi.fn(),
      include: vi.fn(),
      orderBy: vi.fn(),
      limit: vi.fn(),
      first: vi.fn(),
      all: vi.fn(),
      create: vi.fn(),
      updateFirst: vi.fn(),
      updateAll: vi.fn(),
      aggregate: vi.fn(),
    };
    for (const name of [
      "where",
      "with",
      "include",
      "orderBy",
      "limit",
    ] as const) {
      model[name].mockImplementation(() => model);
    }
    return model;
  }

  const alert = ormModel();
  const item = ormModel();
  const attempt = ormModel();
  const query = vi.fn();
  const execute = vi.fn();
  // Stand-in for db.raw.sql`...`: records the SQL so tests can assert on it.
  const rawSql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const plan = { strings: [...strings], values };
    return {
      returnsRow: () => ({ build: () => plan }),
      affectedCount: () => ({ build: () => plan }),
    };
  };
  const client = {
    raw: { sql: rawSql },
    query,
    execute,
    orm: {
      public: {
        ScheduledUploadItem: item,
        ScheduledUploadAdminAlert: alert,
        ScheduledUploadAttempt: attempt,
      },
    },
  };
  return {
    client,
    alert,
    attempt,
    query,
    execute,
    transaction: vi.fn(),
    collectAdminEmails: vi.fn(),
    sendMail: vi.fn(),
    events: [] as string[],
  };
});

vi.mock("@/lib/db", () => ({
  db: {
    ...mocks.client,
    transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/incident-monitor", () => ({
  collectAdminEmails: mocks.collectAdminEmails,
}));

vi.mock("@/lib/mailer", () => ({
  sendMail: mocks.sendMail,
}));

import {
  deliverNextScheduledUploadAdminAlertEmail,
  listScheduledUploadAdminAlerts,
  updateScheduledUploadAdminAlertStatus,
} from "@/lib/services/scheduled-upload-admin-alert";
import { finishScheduledUploadReleaseClaim } from "@/lib/services/scheduled-upload";

function sqlText(plan: unknown) {
  return (plan as { strings: string[] }).strings.join("");
}

describe("scheduled upload admin alerts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.events.length = 0;
    mocks.transaction.mockImplementation(async (callback) =>
      callback(mocks.client),
    );
    mocks.query.mockImplementation(async () => {
      mocks.events.push("claim");
      return [{ roleRevocationCount: 1 }];
    });
    mocks.execute.mockResolvedValue({ affectedRows: 1 });
    mocks.alert.create.mockImplementation(async () => {
      mocks.events.push("alert");
      return { id: "alert-1" };
    });
    mocks.attempt.updateAll.mockImplementation(async () => {
      mocks.events.push("attempt");
      return [];
    });
    mocks.alert.all.mockResolvedValue([]);
    mocks.alert.updateFirst.mockResolvedValue({ id: "alert-1" });
    mocks.collectAdminEmails.mockResolvedValue(["admin@example.com"]);
    mocks.sendMail.mockResolvedValue(true);
  });

  it("commits a role-revoked alert in the same transaction as the pause", async () => {
    await expect(
      finishScheduledUploadReleaseClaim({
        scheduleId: "schedule-1",
        leaseToken: "lease-1",
        attemptId: "attempt-1",
        status: "NEEDS_ATTENTION",
        errorCode: "CREATOR_ROLE_REVOKED",
        errorMessage: "The creator no longer has editor access.",
        adminAlertReason: "CREATOR_ROLE_REVOKED",
      }),
    ).resolves.toBe(true);

    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.events).toEqual(["claim", "alert", "attempt"]);
    expect(mocks.alert.create).toHaveBeenCalledWith({
      scheduleId: "schedule-1",
      occurrence: 1,
      reasonCode: "CREATOR_ROLE_REVOKED",
    });
  });

  it("persists failed email delivery with a retryable outbox state", async () => {
    mocks.query.mockResolvedValueOnce([
      {
        id: "alert-1",
        scheduleId: "schedule-1",
        occurrence: 1,
        reasonCode: "CREATOR_ROLE_REVOKED",
        emailAttempts: 1,
      },
    ]);
    mocks.sendMail.mockResolvedValue(false);

    await expect(deliverNextScheduledUploadAdminAlertEmail()).resolves.toEqual({
      processed: 1,
      sent: 0,
      failed: 1,
    });

    expect(mocks.collectAdminEmails).toHaveBeenCalledOnce();
    expect(mocks.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["admin@example.com"],
        subject: "[vaehor Alert] Scheduled upload needs attention",
      }),
    );
    expect(mocks.execute).toHaveBeenCalledOnce();
    const failureSql = sqlText(mocks.execute.mock.calls[0]?.[0]);
    expect(failureSql).toContain("\"emailStatus\" = 'FAILED'");
    expect(failureSql).toContain('"emailRetryAfter"');
  });

  it("delivers at most one queued email per tick and persists success", async () => {
    mocks.query.mockResolvedValueOnce([
      {
        id: "alert-1",
        scheduleId: "schedule-1",
        occurrence: 1,
        reasonCode: "CREATOR_ROLE_REVOKED",
        emailAttempts: 1,
      },
    ]);

    await expect(deliverNextScheduledUploadAdminAlertEmail()).resolves.toEqual({
      processed: 1,
      sent: 1,
      failed: 0,
    });

    expect(mocks.sendMail).toHaveBeenCalledOnce();
    expect(mocks.execute).toHaveBeenCalledOnce();
    const sentSql = sqlText(mocks.execute.mock.calls[0]?.[0]);
    expect(sentSql).toContain("\"emailStatus\" = 'SENT'");
  });

  it("describes destination access revocation in the admin email", async () => {
    mocks.query.mockResolvedValueOnce([
      {
        id: "alert-2",
        scheduleId: "schedule-2",
        occurrence: 1,
        reasonCode: "DESTINATION_ACCESS_REVOKED",
        emailAttempts: 1,
      },
    ]);

    await expect(deliverNextScheduledUploadAdminAlertEmail()).resolves.toEqual({
      processed: 1,
      sent: 1,
      failed: 0,
    });

    expect(mocks.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(
          "the creator no longer has access to the selected destination folder",
        ),
      }),
    );
    expect(mocks.sendMail.mock.calls[0]?.[0].html).not.toContain(
      "no longer has editor access",
    );
  });

  it("uses neutral copy for admin alerts with other reason codes", async () => {
    mocks.query.mockResolvedValueOnce([
      {
        id: "alert-3",
        scheduleId: "schedule-3",
        occurrence: 1,
        reasonCode: "STAGE_INTEGRITY_FAILED",
        emailAttempts: 1,
      },
    ]);

    await expect(deliverNextScheduledUploadAdminAlertEmail()).resolves.toEqual({
      processed: 1,
      sent: 1,
      failed: 0,
    });

    expect(mocks.sendMail.mock.calls[0]?.[0].html).toContain(
      "the scheduled upload needs administrator attention",
    );
    expect(mocks.sendMail.mock.calls[0]?.[0].html).not.toContain(
      "no longer has editor access",
    );
  });

  it("lists only administrative metadata and supports durable acknowledgment", async () => {
    const alert = {
      id: "alert-1",
      scheduleId: "schedule-1",
      status: "OPEN",
      schedule: {
        id: "schedule-1",
        status: "NEEDS_ATTENTION",
        creatorEmail: "owner@example.com",
        scheduledAt: new Date("2026-09-30T12:00:00.000Z"),
      },
    };
    mocks.alert.all.mockResolvedValue([alert]);
    mocks.alert.first
      .mockResolvedValueOnce(alert)
      .mockResolvedValueOnce({ ...alert, status: "ACKNOWLEDGED" });

    await expect(listScheduledUploadAdminAlerts("OPEN")).resolves.toEqual([
      alert,
    ]);
    expect(mocks.alert.include).toHaveBeenCalledWith(
      "schedule",
      expect.any(Function),
    );
    expect(mocks.alert.limit).toHaveBeenCalledWith(100);

    await expect(
      updateScheduledUploadAdminAlertStatus({
        alertId: "alert-1",
        status: "ACKNOWLEDGED",
        actorEmail: "admin@example.com",
      }),
    ).resolves.toMatchObject({ status: "ACKNOWLEDGED" });
    expect(mocks.alert.where).toHaveBeenCalledWith({
      id: "alert-1",
      status: "OPEN",
    });
    expect(mocks.alert.updateFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "ACKNOWLEDGED",
        acknowledgedByEmail: "admin@example.com",
      }),
    );
  });
});
