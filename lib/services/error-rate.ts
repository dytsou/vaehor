import { db } from "@/lib/db";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Error-level activity counts for the last 24h and the 24h before that.
 * Shared by the admin system-health action and its API route.
 */
export async function getErrorRate(now: number) {
  const errorLogsSince = (from: number) =>
    db.orm.public.ActivityLog.where({ severity: "error" }).where((l) =>
      l.timestamp.gte(from),
    );

  const { errors: last24h } = await errorLogsSince(now - ONE_DAY_MS).aggregate(
    (a) => ({ errors: a.count() }),
  );
  const { errors: previous24h } = await errorLogsSince(now - 2 * ONE_DAY_MS)
    .where((l) => l.timestamp.lt(now - ONE_DAY_MS))
    .aggregate((a) => ({ errors: a.count() }));

  return {
    last24h,
    previous24h,
    trendPercentage:
      previous24h > 0 ? ((last24h - previous24h) / previous24h) * 100 : 0,
  };
}
