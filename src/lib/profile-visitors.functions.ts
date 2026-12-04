import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { redactProfileVisitor } from "@/lib/profile-visitors";
import type { ProfileVisitor } from "@/lib/profile-visitors";

export const loadProfileVisitors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ offset: z.number().int().min(0).max(10_000), order: z.enum(["newest", "oldest"]) }).parse(input))
  .handler(async ({ data, context }): Promise<{ visitors: Array<ProfileVisitor>; hasMore: boolean }> => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("profile_list_visitors_for_actor", {
      _actor_id: context.userId, _offset: data.offset, _newest_first: data.order === "newest",
    });
    if (result.error !== null) { throw new Error("Your visitors couldn’t be loaded. Please try again."); }
    const visitors = await Promise.all(result.data.slice(0, 30).map(async (row) => {
      let avatarUrl: string | null = null;
      if (!row.is_anonymous && row.avatar_path !== null && row.avatar_path.length > 0) {
        const signed = await supabaseAdmin.storage.from("chatiamu-profile-photos").createSignedUrl(row.avatar_path, 3600);
        if (signed.error === null) { avatarUrl = signed.data.signedUrl; }
      }
      return redactProfileVisitor({ visitId: row.visit_id, visitedAt: row.visited_at,
        isAnonymous: row.is_anonymous, chatiamuId: row.chatiamu_id, displayName: row.display_name, avatarUrl });
    }));
    return { visitors, hasMore: result.data.length > 30 };
  });

export const loadAnonymousBrowsing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<boolean> => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("profile_visit_preferences").select("anonymous_browsing").eq("user_id", context.userId).maybeSingle();
    if (result.error !== null) { throw new Error("Your browsing preference couldn’t be loaded."); }
    return result.data?.anonymous_browsing ?? false;
  });

export const saveAnonymousBrowsing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ enabled: z.boolean() }).parse(input))
  .handler(async ({ data, context }): Promise<boolean> => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.from("profile_visit_preferences").upsert({ user_id: context.userId, anonymous_browsing: data.enabled });
    if (result.error !== null) { throw new Error("Your browsing preference couldn’t be saved."); }
    return data.enabled;
  });