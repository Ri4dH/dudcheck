export interface UserModel {
  /** An exact model id, or a family alias such as "opus" */
  id: string;
  /** `false` for an alias: the model it stands for changes over time and by account */
  exact: boolean;
}

const MODEL_ID = /^claude-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FAMILY_ALIASES: readonly string[] = ["opus", "sonnet", "haiku", "fable"];

/**
 * Understands Claude model ids and family aliases. Anything else gives `undefined`, because the
 * setting can also hold an account's private address, which must not be shown.
 */
export function parseModel(text: string): UserModel | undefined {
  // "[1m]" asks for a longer context window of the same model.
  const id = text.trim().toLowerCase().replace(/\[1m\]$/, "");
  if (FAMILY_ALIASES.includes(id)) return { id, exact: false };
  return id.length <= 60 && MODEL_ID.test(id) ? { id, exact: true } : undefined;
}

/** "claude-opus-5-5" -> "Claude Opus 5.5". Other ids are returned as they are. */
export function modelName(id: string): string {
  const [, family, major, minor] = /^claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?$/.exec(id) ?? [];
  if (family === undefined || major === undefined) return id;
  const version = minor === undefined ? major : `${major}.${minor}`;
  return `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)} ${version}`;
}
