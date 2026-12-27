export const dynamic = "force-dynamic";

import { createPublicRoute } from "@/lib/api-middleware";
import { db } from "@/lib/db";
import { jwtVerify } from "jose";
import { shareTokenRequestSchema } from "@/lib/link-payloads";

export const POST = createPublicRoute(
  async ({ body }) => {
    try {
      const { shareToken } = body;

      const secret = new TextEncoder().encode(process.env.SHARE_SECRET_KEY!);
      const { payload } = await jwtVerify(shareToken, secret);
      const jti = payload.jti;
      if (!jti) return new Response(null, { status: 204 });

      await db.orm.public.ShareLink.where({ jti })
        .updateFirst((s, { fns }) => ({
          views: fns.raw`${s.views} + 1`.returns("pg/int4@1"),
        }))
        .catch(() => {});

      return new Response(null, { status: 204 });
    } catch (error) {
      console.error("Share link tracking error:", error);
      return new Response(null, { status: 204 });
    }
  },
  { rateLimit: false, bodySchema: shareTokenRequestSchema },
);
