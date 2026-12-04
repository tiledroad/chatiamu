import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const uuidSchema = z.uuid();
const deleteScopeSchema = z.enum(["me", "everyone"]);
const mediaTypeSchema = z.enum(["image", "video", "audio"]);
const messageTypeSchema = z.enum(["text", "image", "video", "audio"]);

export const loadChatNamesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Array<{ thread_id: string; custom_name: string | null; can_customize: boolean }>> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_load_names_for_actor", { _actor_id: context.userId });
    if (result.error !== null) {
      throw new Error("Your chat names could not be loaded.");
    }
    return result.data;
  });

export const saveChatNameFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ threadId: uuidSchema, name: z.string().trim().max(80) }).parse(input))
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_save_name_for_actor", {
      _actor_id: context.userId,
      _thread_id: data.threadId,
      _name: data.name,
    });
    if (result.error !== null) {
      throw new Error("This name could not be saved. Both people must have sent a message first.");
    }
  });

export type ServerPendingDeletion = {
  messageId: string;
  threadId: string;
  scope: "me" | "everyone";
  undoUntil: string;
};

export const createThreadMessageFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z
      .object({
        id: uuidSchema,
        threadId: uuidSchema,
        body: z.string().max(4000),
        messageType: messageTypeSchema,
        replyToMessageId: uuidSchema.nullable(),
        forwardedFromName: z.string().max(80).nullable(),
        forwardedFromSentAt: z.string().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<string> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const args: Database["public"]["Functions"]["chat_create_message_for_actor"]["Args"] = {
      _actor_id: context.userId,
      _message_id: data.id,
      _thread_id: data.threadId,
      _body: data.body,
      _message_type: data.messageType,
    };
    if (data.replyToMessageId !== null) {
      Object.assign(args, { _reply_to_message_id: data.replyToMessageId });
    }
    if (data.forwardedFromName !== null) {
      Object.assign(args, { _forwarded_from_name: data.forwardedFromName });
    }
    if (data.forwardedFromSentAt !== null) {
      Object.assign(args, { _forwarded_from_sent_at: data.forwardedFromSentAt });
    }
    const result = await supabaseAdmin.rpc("chat_create_message_for_actor", args);
    if (result.error !== null) {
      throw new Error("Your message could not be sent.");
    }
    return result.data;
  });

export const editThreadMessageFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z.object({ messageId: uuidSchema, body: z.string().min(1).max(4000) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_edit_message_for_actor", {
      _actor_id: context.userId,
      _message_id: data.messageId,
      _body: data.body,
    });
    if (result.error !== null) {
      throw new Error("This message can no longer be edited.");
    }
  });

export const toggleThreadReactionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z
      .object({
        messageId: uuidSchema,
        emoji: z.string().min(1).max(8),
        active: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_toggle_reaction_for_actor", {
      _actor_id: context.userId,
      _message_id: data.messageId,
      _emoji: data.emoji,
      _active: data.active,
    });
    if (result.error !== null) {
      throw new Error("Your reaction could not be saved.");
    }
  });

export const setThreadMessagePinFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z
      .object({
        messageId: uuidSchema,
        scope: deleteScopeSchema,
        pinned: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_set_message_pin_for_actor", {
      _actor_id: context.userId,
      _message_id: data.messageId,
      _scope: data.scope,
      _pinned: data.pinned,
    });
    if (result.error !== null) {
      throw new Error("Your pin change could not be saved.");
    }
  });

export const deleteThreadMessageFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z.object({ messageId: uuidSchema, scope: deleteScopeSchema }).parse(input),
  )
  .handler(async ({ data, context }): Promise<string> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_delete_message_for_actor", {
      _actor_id: context.userId,
      _message_id: data.messageId,
      _scope: data.scope,
    });
    if (result.error !== null) {
      throw new Error("This message could not be deleted.");
    }
    return result.data;
  });

export const undoThreadMessageDeletionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z.object({ messageId: uuidSchema, scope: deleteScopeSchema }).parse(input),
  )
  .handler(async ({ data, context }): Promise<boolean> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_undo_message_deletion_for_actor", {
      _actor_id: context.userId,
      _message_id: data.messageId,
      _scope: data.scope,
    });
    if (result.error !== null) {
      throw new Error("Undo is no longer available for this message.");
    }
    return result.data;
  });

export const getPendingDeletionsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Array<ServerPendingDeletion>> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_get_pending_deletions_for_actor", {
      _actor_id: context.userId,
    });
    if (result.error !== null) {
      throw new Error("Pending message actions could not be restored.");
    }
    return result.data.map((pending) => ({
      messageId: pending.message_id,
      threadId: pending.thread_id,
      scope: pending.delete_scope === "everyone" ? "everyone" : "me",
      undoUntil: pending.undo_until,
    }));
  });

export const addAttachmentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z
      .object({
        messageId: uuidSchema,
        storagePath: z.string().min(1).max(512),
        mediaType: mediaTypeSchema,
        fileName: z.string().min(1).max(180),
        fileSize: z.number().int().min(1).max(52_428_800),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<string> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_add_attachment_for_actor", {
      _actor_id: context.userId,
      _message_id: data.messageId,
      _storage_path: data.storagePath,
      _media_type: data.mediaType,
      _file_name: data.fileName,
      _file_size: data.fileSize,
    });
    if (result.error !== null) {
      throw new Error("This attachment could not be prepared.");
    }
    return result.data;
  });

export const finalizeAttachmentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ attachmentId: uuidSchema }).parse(input))
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_finalize_attachment_for_actor", {
      _actor_id: context.userId,
      _attachment_id: data.attachmentId,
    });
    if (result.error !== null) {
      throw new Error("The attachment upload could not be confirmed.");
    }
  });

export const removeAttachmentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ attachmentId: uuidSchema }).parse(input))
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_remove_attachment_for_actor", {
      _actor_id: context.userId,
      _attachment_id: data.attachmentId,
    });
    if (result.error !== null) {
      throw new Error("The incomplete attachment could not be removed.");
    }
  });

export const markThreadDeliveredFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ threadId: uuidSchema }).parse(input))
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_mark_thread_delivered_for_actor", {
      _actor_id: context.userId,
      _thread_id: data.threadId,
    });
    if (result.error !== null) {
      throw new Error("Message delivery could not be updated.");
    }
  });

export const markThreadReadFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) => z.object({ threadId: uuidSchema }).parse(input))
  .handler(async ({ data, context }): Promise<void> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("chat_mark_thread_read_for_actor", {
      _actor_id: context.userId,
      _thread_id: data.threadId,
    });
    if (result.error !== null) {
      throw new Error("Read status could not be updated.");
    }
  });

export const likeIdentityMemberFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input) =>
    z.object({ targetChatiamuId: z.string().trim().min(1).max(32) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ matched: boolean; threadId: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("identity_like_member_for_actor", {
      _actor_id: context.userId,
      _target_chatiamu_id: data.targetChatiamuId,
    });
    if (result.error !== null) {
      throw new Error("This member isn’t available for a new connection right now.");
    }
    const match = result.data[0];
    if (match === undefined) {
      throw new Error("Your like could not be confirmed.");
    }
    return { matched: match.matched, threadId: match.thread_id };
  });