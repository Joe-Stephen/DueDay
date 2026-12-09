export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  try {
    if (path.includes("oauthredirect")) {
      return initial ? "/(auth)/login" : null;
    }
    return path;
  } catch {
    return "/";
  }
}
