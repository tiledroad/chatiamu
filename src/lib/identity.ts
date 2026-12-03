export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const MINIMUM_PASSWORD_LENGTH = 8;
export const CHATIAMU_ID_LENGTH = 12;
export const CHATIAMU_ID_EMPTY_MATCH = "00000000-0000-0000-0000-000000000000";

const reservedUsernames = new Set([
  "admin",
  "administrator",
  "api",
  "auth",
  "chatiamu",
  "deleted",
  "help",
  "login",
  "moderator",
  "null",
  "official",
  "privacy",
  "root",
  "search",
  "security",
  "signup",
  "support",
  "system",
  "team",
  "terms",
  "unknown",
]);

export type IdentityMemberProfile = {
  chatiamuId: string;
  username: string | null;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  canLike: boolean;
  isSelf: boolean;
  isMatched: boolean;
  isLiked: boolean;
  matchThreadId: string | null;
};

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function usernameValidationMessage(value: string): string | null {
  const username = normalizeUsername(value);
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return `Use ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters.`;
  }
  if (!/^[a-z0-9_]+$/u.test(username)) {
    return "Use letters, numbers, and underscores only.";
  }
  if (reservedUsernames.has(username)) {
    return "That username is reserved. Choose another.";
  }
  if (/^ch[a-z0-9]{10}$/u.test(username)) {
    return "This username format is reserved for Chatiamu IDs.";
  }
  return null;
}

export function isValidChatiamuId(value: string): boolean {
  const normalized = value.trim().toUpperCase();
  return (
    normalized.length === CHATIAMU_ID_LENGTH &&
    /^CH[A-Z0-9]{10}$/u.test(normalized) &&
    /[0-9]/u.test(normalized)
  );
}

export function normalizeChatiamuId(value: string): string {
  return value.trim().toUpperCase();
}

export function isValidPassword(value: string): boolean {
  return value.length >= MINIMUM_PASSWORD_LENGTH && value.length <= 128;
}