import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  MINIMUM_PASSWORD_LENGTH,
  normalizeChatiamuId,
  normalizeUsername,
  usernameValidationMessage,
} from "@/lib/identity";
import type { IdentityMemberProfile } from "@/lib/identity";

const PROFILE_PHOTO_BUCKET = "chatiamu-profile-photos";
const PROFILE_PHOTO_SIGNED_URL_SECONDS = 3600;
const EMPTY_MATCH_ID = "00000000-0000-0000-0000-000000000000";

type IdentitySearchRow = Database["public"]["Functions"]["identity_search_member"]["Returns"][number];
type IdentityProfileRow = Database["public"]["Functions"]["identity_get_member_profile"]["Returns"][number];

type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

function createSupabaseFetch(publishableKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (
      publishableKey.startsWith("sb_") &&
      headers.get("Authorization") === `Bearer ${publishableKey}`
    ) {
      headers.delete("Authorization");
    }
    headers.set("apikey", publishableKey);
    return fetch(input, { ...init, headers });
  };
}

function createCloudAuthClient(url: string, publishableKey: string) {
  return createClient<Database>(url, publishableKey, {
    global: { fetch: createSupabaseFetch(publishableKey) },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export const viewIdentityProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ chatiamuId: z.string().trim().min(1).max(32) }).parse(input))
  .handler(async ({ data, context }): Promise<IdentityMemberProfile | null> => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("identity_get_member_profile", {
      _viewer_id: context.userId, _chatiamu_id: normalizeChatiamuId(data.chatiamuId),
    });
    if (result.error !== null) { throw new Error("This profile couldn’t be opened. Please try again."); }
    const row = result.data[0];
    if (row === undefined) { return null; }
    const recorded = await supabaseAdmin.rpc("profile_record_visit_for_actor", {
      _actor_id: context.userId, _target_chatiamu_id: row.chatiamu_id,
    });
    if (recorded.error !== null) { throw new Error("This profile couldn’t be opened. Please try again."); }
    return mapIdentityRow(row, await signIdentityAvatar(row.avatar_path, supabaseAdmin));
  });

async function hashValue(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function createRateLimitKey(category: string): Promise<string> {
  const address = getRequestHeader("cf-connecting-ip")?.trim() ?? "unknown";
  const hashedAddress = await hashValue(`${category}:${address}`);
  return `ip:${category}:${hashedAddress}`;
}

async function allowRequest(
  admin: SupabaseClient<Database>,
  category: string,
  maximum: number,
  windowSeconds: number,
): Promise<boolean> {
  const requestKey = await createRateLimitKey(category);
  const result = await admin.rpc("identity_consume_rate_limit", {
    _request_key: requestKey,
    _maximum: maximum,
    _window_seconds: windowSeconds,
  });
  return result.error === null && result.data;
}

function createRecoveryMaterial(): Promise<{ code: string; hash: string }> {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const code = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return hashValue(code).then((hash) => ({ code, hash }));
}

function authTokensFromSession(session: {
  access_token: string;
  refresh_token: string;
}): AuthTokens {
  return { accessToken: session.access_token, refreshToken: session.refresh_token };
}

async function signInWithEmailAlias(
  url: string,
  publishableKey: string,
  email: string,
  password: string,
): Promise<{ tokens: AuthTokens; client: ReturnType<typeof createCloudAuthClient> }> {
  const client = createCloudAuthClient(url, publishableKey);
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error !== null || result.data.session === null) {
    throw new Error("We couldn’t sign you in with those details. Please try again.");
  }
  return { tokens: authTokensFromSession(result.data.session), client };
}

function mapIdentityRow(
  row: IdentitySearchRow | IdentityProfileRow,
  signedAvatarUrl: string | null,
): IdentityMemberProfile {
  return {
    chatiamuId: row.chatiamu_id,
    username: row.username.length > 0 ? row.username : null,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: signedAvatarUrl,
    canLike: row.can_like,
    isSelf: row.is_self,
    isMatched: row.is_matched,
    isLiked: row.is_liked,
    matchThreadId: row.match_thread_id === EMPTY_MATCH_ID ? null : row.match_thread_id,
  };
}

async function signIdentityAvatar(
  avatarPath: string,
  admin: SupabaseClient<Database>,
): Promise<string | null> {
  if (avatarPath.length === 0) {
    return null;
  }
  const result = await admin.storage
    .from(PROFILE_PHOTO_BUCKET)
    .createSignedUrl(avatarPath, PROFILE_PHOTO_SIGNED_URL_SECONDS);
  return result.error === null ? result.data.signedUrl : null;
}

export const checkUsernameAvailability = createServerFn({ method: "POST" })
  .validator((input) => z.object({ username: z.string().max(64) }).parse(input))
  .handler(async ({ data }) => {
    const message = usernameValidationMessage(data.username);
    if (message !== null) {
      return { available: false, message };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const withinMinute = await allowRequest(supabaseAdmin, "username-check-minute", 10, 60);
    const withinDay = await allowRequest(supabaseAdmin, "username-check-day", 40, 86_400);
    if (!withinMinute || !withinDay) {
      return { available: false, message: "Please wait a moment before checking again." };
    }
    const result = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", normalizeUsername(data.username))
      .maybeSingle();
    if (result.error !== null) {
      throw new Error("Username availability is unavailable right now.");
    }
    return result.data === null
      ? { available: true, message: "That username is available." }
      : { available: false, message: "That username is already in use." };
  });

export const registerUsernameAccount = createServerFn({ method: "POST" })
  .validator((input) =>
    z
      .object({
        username: z.string().max(64),
        password: z.string().min(MINIMUM_PASSWORD_LENGTH).max(128),
        confirmPassword: z.string().min(MINIMUM_PASSWORD_LENGTH).max(128),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const usernameMessage = usernameValidationMessage(data.username);
    if (usernameMessage !== null) {
      throw new Error(usernameMessage);
    }
    if (data.password !== data.confirmPassword) {
      throw new Error("Your passwords don’t match.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const withinHour = await allowRequest(supabaseAdmin, "signup-hour", 3, 3600);
    const withinDay = await allowRequest(supabaseAdmin, "signup-day", 10, 86_400);
    if (!withinHour || !withinDay) {
      throw new Error("Too many account attempts. Please try again later.");
    }
    const normalizedUsername = normalizeUsername(data.username);
    const existing = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", normalizedUsername)
      .maybeSingle();
    if (existing.error !== null) {
      throw new Error("We couldn’t check that username. Please try again.");
    }
    if (existing.data !== null) {
      throw new Error("That username is already in use.");
    }

    const url = process.env["SUPABASE_URL"];
    const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (url === undefined || publishableKey === undefined) {
      throw new Error("Account creation is unavailable right now.");
    }
    const internalEmail = `${crypto.randomUUID().replaceAll("-", "")}@identity.chatiamu.invalid`;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: internalEmail,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        username: normalizedUsername,
        display_name: data.username.trim(),
      },
    });
    if (created.error !== null || created.data.user === null) {
      throw new Error("We couldn’t create your account. Choose another username and try again.");
    }

    try {
      const signedIn = await signInWithEmailAlias(url, publishableKey, internalEmail, data.password);
      const recovery = await createRecoveryMaterial();
      const stored = await supabaseAdmin.rpc("identity_store_recovery_code_for_user", {
        _user_id: created.data.user.id,
        _code_hash: recovery.hash,
      });
      if (stored.error !== null) {
        throw new Error("Recovery setup failed.");
      }
      return { ...signedIn.tokens, recoveryCode: recovery.code };
    } catch {
      await supabaseAdmin.auth.admin.deleteUser(created.data.user.id);
      throw new Error("We couldn’t finish setting up your account. Please try again.");
    }
  });

export const signInWithUsername = createServerFn({ method: "POST" })
  .validator((input) =>
    z.object({ username: z.string().max(64), password: z.string().min(1).max(128) }).parse(input),
  )
  .handler(async ({ data }) => {
    if (usernameValidationMessage(data.username) !== null) {
      throw new Error("We couldn’t sign you in with those details. Please try again.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const withinMinute = await allowRequest(supabaseAdmin, "signin-minute", 10, 60);
    const withinDay = await allowRequest(supabaseAdmin, "signin-day", 100, 86_400);
    if (!withinMinute || !withinDay) {
      throw new Error("Too many sign-in attempts. Please wait a moment and try again.");
    }
    const profile = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", normalizeUsername(data.username))
      .maybeSingle();
    if (profile.error !== null || profile.data === null) {
      throw new Error("We couldn’t sign you in with those details. Please try again.");
    }
    const account = await supabaseAdmin.auth.admin.getUserById(profile.data.id);
    if (
      account.error !== null ||
      account.data.user.email === null ||
      account.data.user.email === undefined
    ) {
      throw new Error("We couldn’t sign you in with those details. Please try again.");
    }
    const url = process.env["SUPABASE_URL"];
    const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (url === undefined || publishableKey === undefined) {
      throw new Error("Sign-in is unavailable right now.");
    }
    const signedIn = await signInWithEmailAlias(
      url,
      publishableKey,
      account.data.user.email,
      data.password,
    );
    return signedIn.tokens;
  });

export const recoverUsernameAccount = createServerFn({ method: "POST" })
  .validator((input) =>
    z
      .object({
        username: z.string().max(64),
        recoveryCode: z.string().min(16).max(64),
        password: z.string().min(MINIMUM_PASSWORD_LENGTH).max(128),
        confirmPassword: z.string().min(MINIMUM_PASSWORD_LENGTH).max(128),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    if (data.password !== data.confirmPassword) {
      throw new Error("Your passwords don’t match.");
    }
    const username = normalizeUsername(data.username);
    if (usernameValidationMessage(username) !== null) {
      throw new Error("We couldn’t recover that account with those details.");
    }
    const recoveryCode = data.recoveryCode.replaceAll(/[\s-]/gu, "").toUpperCase();
    if (!/^[0-9A-F]{32}$/u.test(recoveryCode)) {
      throw new Error("We couldn’t recover that account with those details.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const withinLimit = await allowRequest(supabaseAdmin, "recovery", 5, 3600);
    if (!withinLimit) {
      throw new Error("Too many recovery attempts. Please try again later.");
    }
    const claimId = crypto.randomUUID();
    const claimed = await supabaseAdmin.rpc("identity_claim_recovery_code", {
      _username: username,
      _code_hash: await hashValue(recoveryCode),
      _claim_id: claimId,
    });
    const userId = claimed.data?.[0]?.user_id;
    if (claimed.error !== null || userId === undefined) {
      throw new Error("We couldn’t recover that account with those details.");
    }
    const account = await supabaseAdmin.auth.admin.getUserById(userId);
    if (
      account.error !== null ||
      account.data.user.email === null ||
      account.data.user.email === undefined
    ) {
      await supabaseAdmin.rpc("identity_release_recovery_code", { _claim_id: claimId });
      throw new Error("We couldn’t recover that account with those details.");
    }
    const passwordUpdated = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: data.password,
    });
    if (passwordUpdated.error !== null) {
      await supabaseAdmin.rpc("identity_release_recovery_code", { _claim_id: claimId });
      throw new Error("We couldn’t update your password. Please try again.");
    }
    const finalized = await supabaseAdmin.rpc("identity_finish_recovery_code", {
      _claim_id: claimId,
    });
    if (finalized.error !== null || !finalized.data) {
      throw new Error("Your password changed. Sign in with it and create a new recovery code.");
    }
    const url = process.env["SUPABASE_URL"];
    const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (url === undefined || publishableKey === undefined) {
      throw new Error("Your password changed. Sign in with it to continue.");
    }
    const signedIn = await signInWithEmailAlias(
      url,
      publishableKey,
      account.data.user.email,
      data.password,
    );
    return signedIn.tokens;
  });

export const createAccountRecoveryCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const recovery = await createRecoveryMaterial();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const stored = await supabaseAdmin.rpc("identity_store_recovery_code_for_user", {
      _user_id: context.userId,
      _code_hash: recovery.hash,
    });
    if (stored.error !== null) {
      throw new Error("A recovery code couldn’t be created. Please try again.");
    }
    return { recoveryCode: recovery.code };
  });

export const searchIdentityProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ query: z.string().trim().min(3).max(32) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("identity_search_member", {
      _viewer_id: context.userId,
      _query: data.query,
    });
    if (result.error !== null) {
      throw new Error("Member search is unavailable right now. Please try again shortly.");
    }
    const row = result.data[0];
    if (row === undefined) {
      return null;
    }
    const avatarUrl = await signIdentityAvatar(row.avatar_path, supabaseAdmin);
    return mapIdentityRow(row, avatarUrl);
  });

export const loadIdentityProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z.object({ chatiamuId: z.string().trim().min(1).max(32) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const chatiamuId = normalizeChatiamuId(data.chatiamuId);
    if (!/^CH[A-Z0-9]{10}$/u.test(chatiamuId)) {
      return null;
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("identity_get_member_profile", {
      _viewer_id: context.userId,
      _chatiamu_id: chatiamuId,
    });
    if (result.error !== null) {
      throw new Error("This profile couldn’t be opened. Please try again.");
    }
    const row = result.data[0];
    if (row === undefined) {
      return null;
    }
    const avatarUrl = await signIdentityAvatar(row.avatar_path, supabaseAdmin);
    return mapIdentityRow(row, avatarUrl);
  });