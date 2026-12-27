import { NextResponse } from "next/server";
import { createAdminRoute } from "@/lib/api-middleware";
import {
  getHealthServicesSnapshot,
  summarizeLatencies,
} from "@/lib/services/health-service";
import { getErrorRate } from "@/lib/services/error-rate";

export const dynamic = "force-dynamic";

export const GET = createAdminRoute(async () => {
  try {
    const startedAt = performance.now();
    const services = await getHealthServicesSnapshot({
      includeDriveQuota: true,
    });

    const errorRate = await getErrorRate(Date.now());

    const latency = summarizeLatencies(services, performance.now() - startedAt);
    const hasDependencyError = Object.values(services).some(
      (service) => service.status === "unhealthy",
    );

    return NextResponse.json({
      status: hasDependencyError ? "error" : "ok",
      services,
      errorRate,
      latency,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : "Internal Server Error";
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
});
