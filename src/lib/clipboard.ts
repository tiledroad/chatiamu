export type ClipboardCopyResult = "copied" | "manual" | "unavailable";

export async function copyToClipboard(value: string): Promise<ClipboardCopyResult> {
  if (typeof navigator !== "undefined" && navigator.clipboard !== undefined) {
    try {
      await navigator.clipboard.writeText(value);
      return "copied";
    } catch {
      // Fall through to the browser prompt on restricted browsers.
    }
  }
  if (typeof window === "undefined") {
    return "unavailable";
  }
  return window.prompt("Copy this value", value) === null ? "unavailable" : "manual";
}