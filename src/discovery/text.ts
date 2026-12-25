import path from "node:path";

const MAX_NAME_LENGTH = 100;

// Control characters, plus invisible and direction-changing ones that can disguise a name.
const HIDDEN_CHARACTERS =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufffe\uffff]/g;

/** Whether text could disguise itself, or control the terminal. */
export const hasHiddenCharacters = (text: string) => text.search(HIDDEN_CHARACTERS) !== -1;

/** Removes hidden characters, whatever the length. */
export const stripHidden = (text: string) => text.replace(HIDDEN_CHARACTERS, "");

/** Makes text from a file safe to print. */
export function cleanText(text: string): string {
  const clean = stripHidden(text);
  return clean.length > MAX_NAME_LENGTH ? `${clean.slice(0, MAX_NAME_LENGTH)}...` : clean;
}

/** `true` if the text can be used as a name exactly as it is. */
export function isPlainName(text: string): boolean {
  return text.trim() !== "" && cleanText(text) === text;
}

/** A path for a warning: `~/...` with forward slashes when it is in the home folder. */
export function displayPath(target: string, homeDir: string, paths: path.PlatformPath = path) {
  const shown = isInside(homeDir, target, paths)
    ? ["~", ...paths.relative(homeDir, target).split(paths.sep)].filter(Boolean).join("/")
    : target;
  return stripHidden(shown);
}

/** Compares the text of two absolute paths. It doesn't resolve links: see `resolveInside`. */
export function isInside(folder: string, target: string, paths: path.PlatformPath = path): boolean {
  if (!paths.isAbsolute(folder) || !paths.isAbsolute(target)) return false;
  const relative = paths.relative(folder, target);
  return (
    relative !== ".." && !relative.startsWith(`..${paths.sep}`) && !paths.isAbsolute(relative)
  );
}

/** "a, b, c and 4 more" */
export function shortList(names: readonly string[]): string {
  const shown = names.slice(0, 3).map(cleanText).join(", ");
  return names.length > 3 ? `${shown} and ${String(names.length - 3)} more` : shown;
}
