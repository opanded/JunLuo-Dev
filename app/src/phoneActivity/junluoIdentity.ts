/**
 * JunLuo's own identity for the phone-usage filters.
 *
 * The app is installed as `io.github.opanded.junluo` (label 「君落」). The
 * earlier optimized build (`com.anonymous.junluo.dev`) and the old trial
 * install (`com.anonymous.junluo.trial`, label 「君落试用」) may still be
 * present on the same device; all three count as JunLuo itself, otherwise
 * a coexisting old install would be listed as a third-party app and could be
 * restricted by the phone-limit rules.
 *
 * Titles cover the launcher labels the native collector reports back; the
 * package list is the authoritative match.
 */
export const JUNLUO_OWN_PACKAGES = [
  'io.github.opanded.junluo',
  'com.anonymous.junluo.dev',
  'com.anonymous.junluo.trial',
];

export const JUNLUO_OWN_TITLES = ['君落', '君落试用', 'junluo'];

export function isJunluoOwnPackage(source?: string | null): boolean {
  const normalized = source?.trim().toLowerCase() ?? '';
  return JUNLUO_OWN_PACKAGES.includes(normalized);
}

export function isJunluoOwnTitle(title?: string | null): boolean {
  const normalized = title?.trim().toLowerCase() ?? '';
  return JUNLUO_OWN_TITLES.includes(normalized);
}
