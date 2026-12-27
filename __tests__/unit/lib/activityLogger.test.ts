import { describe, it, expect, vi, beforeEach } from "vitest";

/** RFC 5737 TEST-NET-3 address for client-info fixtures. */
const TEST_CLIENT_IP = "203.0.113.5";

const { mockCreate, mockAll, query } = vi.hoisted(() => {
  const mockAll = vi.fn().mockResolvedValue([]);
  const mockDeleteAndCount = vi.fn().mockResolvedValue(0);
  // Chainable query: where/orderBy/limit/offset return itself; terminal calls are mocked.
  const query: Record<string, () => unknown> = {};
  query.where = () => query;
  query.orderBy = () => query;
  query.limit = () => query;
  query.offset = () => query;
  query.all = mockAll;
  query.deleteAndCount = mockDeleteAndCount;
  const mockCreate = vi
    .fn()
    .mockImplementation((data) => Promise.resolve({ id: "mock-id", ...data }));
  return { mockCreate, mockAll, mockDeleteAndCount, query };
});

vi.mock("@/lib/db", () => ({
  db: {
    orm: {
      public: {
        ActivityLog: {
          create: mockCreate,
          where: () => query,
          orderBy: () => query,
        },
      },
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue({
    get: vi.fn().mockImplementation((key: string) => {
      if (key === "x-forwarded-for") return TEST_CLIENT_IP;
      if (key === "user-agent") return "TestAgent/1.0";
      return null;
    }),
  }),
}));

import {
  logActivity,
  getActivityLogs,
  getActivityStats,
  type ActivityType,
} from "@/lib/activityLogger";

describe("activityLogger", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("logActivity", () => {
    it("logs a basic activity", async () => {
      const result = await logActivity("UPLOAD", {
        itemName: "test.pdf",
        userEmail: "user@example.com",
      });

      expect(result).toBeDefined();
      expect(result?.type).toBe("UPLOAD");
      expect(result?.itemName).toBe("test.pdf");
      expect(result?.severity).toBe("info");
      expect(mockCreate).toHaveBeenCalled();
    });

    it("assigns correct severity levels", async () => {
      const testCases: { type: ActivityType; expectedSeverity: string }[] = [
        { type: "UPLOAD", expectedSeverity: "info" },
        { type: "DELETE", expectedSeverity: "warning" },
        { type: "LOGIN_FAILURE", expectedSeverity: "error" },
        { type: "ADMIN_ADDED", expectedSeverity: "critical" },
      ];

      for (const { type, expectedSeverity } of testCases) {
        const result = await logActivity(type, {});
        expect(result?.severity).toBe(expectedSeverity);
      }
    });

    it("logs security events to security log", async () => {
      await logActivity("UNAUTHORIZED_ACCESS", {
        userEmail: "attacker@evil.com",
      });

      expect(mockCreate).toHaveBeenCalled();
    });

    it("logs admin actions to audit log", async () => {
      await logActivity("ADMIN_ADDED", {
        userEmail: "admin@example.com",
        targetUser: "newadmin@example.com",
      });

      expect(mockCreate).toHaveBeenCalled();
    });

    it("includes client info in logs", async () => {
      const result = await logActivity("DOWNLOAD", {
        itemName: "file.zip",
      });

      expect(result?.ipAddress).toBe(TEST_CLIENT_IP);
      expect(result?.userAgent).toBeDefined();
    });

    it("round-trips typed metadata for supported activity types", async () => {
      const result = await logActivity("DOWNLOAD", {
        itemName: "file.zip",
        metadata: {
          fileId: "file-123",
          mimeType: "application/zip",
          rangeRequest: false,
          isShareAccess: true,
          shareLinkId: "share-123",
        },
      });

      expect(result?.metadata).toEqual({
        fileId: "file-123",
        mimeType: "application/zip",
        rangeRequest: false,
        isShareAccess: true,
        shareLinkId: "share-123",
      });
    });
  });

  describe("getActivityLogs", () => {
    it("returns empty array when no logs", async () => {
      const logs = await getActivityLogs();
      expect(logs).toEqual([]);
    });

    it("fetches from db correctly", async () => {
      const mockLogs = [
        {
          id: "1",
          type: "UPLOAD",
          timestamp: Date.now(),
          severity: "info",
          metadata: JSON.stringify({
            operation: "file_upload",
            fileId: "file-1",
            parentId: "folder-1",
          }),
        },
      ];

      mockAll.mockResolvedValueOnce(mockLogs as any);

      const logs = await getActivityLogs();
      expect(logs).toHaveLength(1);
      expect(logs[0].type).toBe("UPLOAD");
      expect(logs[0].metadata).toEqual({
        operation: "file_upload",
        fileId: "file-1",
        parentId: "folder-1",
      });
    });
  });

  describe("getActivityStats", () => {
    it("calculates stats correctly", async () => {
      const now = Date.now();
      const mockLogs = [
        {
          id: "1",
          type: "UPLOAD",
          timestamp: now,
          severity: "info",
        },
        {
          id: "2",
          type: "DOWNLOAD",
          timestamp: now - 1000,
          severity: "info",
        },
        {
          id: "3",
          type: "DELETE",
          timestamp: now - 2000,
          severity: "warning",
        },
      ];

      mockAll.mockResolvedValueOnce(mockLogs as any);

      const stats = await getActivityStats();

      expect(stats.totalLogs).toBe(3);
      expect(stats.byType["UPLOAD"]).toBe(1);
      expect(stats.byType["DOWNLOAD"]).toBe(1);
      expect(stats.bySeverity["info"]).toBe(2);
      expect(stats.bySeverity["warning"]).toBe(1);
      expect(stats.last24Hours).toBe(3);
    });
  });
});
