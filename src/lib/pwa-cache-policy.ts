const PUBLIC_APP_PATHS = new Set(["/", "/discover", "/premium"]);
const PRIVATE_PATH_PREFIXES = ["/messages", "/likes", "/profile", "/api", "/~oauth"];

export function isPublicOfflinePath(pathname: string): boolean {
  return (
    PUBLIC_APP_PATHS.has(pathname) &&
    !PRIVATE_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  );
}