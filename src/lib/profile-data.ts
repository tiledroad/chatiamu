import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

const PROFILE_GALLERY_BUCKET = "chatiamu-profile-gallery";
const MAX_PROFILE_FILE_SIZE = 50 * 1024 * 1024;
const PROFILE_MEDIA_LIMIT = 10;
const PROFILE_MEDIA_LIMITS: Record<ProfileMediaType, number> = {
  image: PROFILE_MEDIA_LIMIT,
  video: PROFILE_MEDIA_LIMIT,
};
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);
const SUPPORTED_VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);

export type ProfileDetails = Tables<"profile_details">;
export type ProfileGalleryRecord = Tables<"profile_gallery">;
export type ProfileGalleryItem = ProfileGalleryRecord & { signedUrl: string };
export type ProfileMediaType = "image" | "video";

export function createEmptyProfileDetails(userId: string): ProfileDetails {
  return {
    user_id: userId,
    date_of_birth: null,
    gender: "",
    pronouns: "",
    city: "",
    occupation: "",
    education: "",
    height_cm: null,
    relationship_goal: "",
    children: "",
    family_plans: "",
    drinking: "",
    smoking: "",
    exercise: "",
    pets: "",
    religion: "",
    interests: [],
    prompt_one: "",
    answer_one: "",
    prompt_two: "",
    answer_two: "",
    prompt_three: "",
    answer_three: "",
    updated_at: new Date(0).toISOString(),
  };
}

export function canAddProfileMedia(type: ProfileMediaType, currentCount: number): boolean {
  return currentCount < PROFILE_MEDIA_LIMITS[type] && currentCount >= 0;
}

export function profileUploadValidationMessage(
  file: File,
  type: ProfileMediaType,
  currentCount: number,
): string | null {
  if (!canAddProfileMedia(type, currentCount)) {
    return type === "image"
      ? "Your profile already has 10 photos. Remove one before adding another."
      : "Your profile already has 10 videos. Remove one before adding another.";
  }
  const supportedTypes = type === "image" ? SUPPORTED_IMAGE_TYPES : SUPPORTED_VIDEO_TYPES;
  if (!supportedTypes.has(file.type)) {
    return type === "image"
      ? "Choose a JPEG, PNG, WebP, or HEIC photo."
      : "Choose an MP4, MOV, or WebM video.";
  }
  if (file.size === 0 || file.size > MAX_PROFILE_FILE_SIZE) {
    return "Each photo or video must be 50 MB or less.";
  }
  return null;
}

export function calculateProfileAge(dateOfBirth: string | null, now = new Date()): number | null {
  if (dateOfBirth === null) {
    return null;
  }
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.getTime() > now.getTime()) {
    return null;
  }
  let age = now.getFullYear() - birthDate.getFullYear();
  const birthdayHasPassed =
    now.getMonth() > birthDate.getMonth() ||
    (now.getMonth() === birthDate.getMonth() && now.getDate() >= birthDate.getDate());
  if (!birthdayHasPassed) {
    age -= 1;
  }
  return age;
}

export async function loadProfileEditorData(userId: string): Promise<{
  details: ProfileDetails;
  gallery: Array<ProfileGalleryItem>;
}> {
  const [detailsResult, galleryResult] = await Promise.all([
    supabase.from("profile_details").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("profile_gallery").select("*").eq("user_id", userId).order("created_at"),
  ]);
  if (detailsResult.error !== null || galleryResult.error !== null) {
    throw new Error("Your profile details could not be loaded.");
  }
  const gallery = await Promise.all(
    galleryResult.data.map(async (item): Promise<ProfileGalleryItem> => {
      const signed = await supabase.storage
        .from(PROFILE_GALLERY_BUCKET)
        .createSignedUrl(item.storage_path, 3600);
      if (signed.error !== null) {
        throw new Error("A profile photo or video could not be opened.");
      }
      return Object.assign(item, { signedUrl: signed.data.signedUrl });
    }),
  );
  return {
    details: detailsResult.data ?? createEmptyProfileDetails(userId),
    gallery,
  };
}

export async function saveProfileDetails(
  userId: string,
  details: ProfileDetails,
): Promise<ProfileDetails> {
  const result = await supabase
    .from("profile_details")
    .upsert({ ...details, user_id: userId, updated_at: new Date().toISOString() })
    .select("*")
    .single();
  if (result.error !== null) {
    throw new Error("Your dating profile details could not be saved.");
  }
  return result.data;
}

export async function uploadProfileMedia(
  userId: string,
  file: File,
  type: ProfileMediaType,
  currentCount: number,
): Promise<ProfileGalleryItem> {
  const validationMessage = profileUploadValidationMessage(file, type, currentCount);
  if (validationMessage !== null) {
    throw new Error(validationMessage);
  }
  const storagePath = `${userId}/${type}/${crypto.randomUUID()}`;
  const uploaded = await supabase.storage.from(PROFILE_GALLERY_BUCKET).upload(storagePath, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });
  if (uploaded.error !== null) {
    throw new Error("This photo or video could not be uploaded. Please try again.");
  }
  const created = await supabase
    .from("profile_gallery")
    .insert({
      user_id: userId,
      storage_path: storagePath,
      media_type: type,
      file_name: file.name.slice(0, 180) || `${type} upload`,
      file_size: file.size,
    })
    .select("*")
    .single();
  if (created.error !== null) {
    await supabase.storage.from(PROFILE_GALLERY_BUCKET).remove([storagePath]);
    if (created.error.code === "23514") {
      throw new Error(
        type === "image"
          ? "Your profile already has 10 photos. Remove one before adding another."
          : "Your profile already has 10 videos. Remove one before adding another.",
      );
    }
    throw new Error("This photo or video could not be added to your profile.");
  }
  const signed = await supabase.storage
    .from(PROFILE_GALLERY_BUCKET)
    .createSignedUrl(storagePath, 3600);
  if (signed.error !== null) {
    throw new Error("Your upload was saved, but its preview could not be opened.");
  }
  return { ...created.data, signedUrl: signed.data.signedUrl };
}

export async function deleteProfileMedia(item: ProfileGalleryItem): Promise<string | null> {
  const removed = await supabase
    .from("profile_gallery")
    .delete()
    .eq("id", item.id)
    .eq("user_id", item.user_id)
    .select("id")
    .maybeSingle();
  if (removed.error !== null || removed.data === null) {
    throw new Error("This profile item could not be removed.");
  }
  const file = await supabase.storage.from(PROFILE_GALLERY_BUCKET).remove([item.storage_path]);
  return file.error === null ? null : "The item was removed, but its stored file could not be cleared.";
}