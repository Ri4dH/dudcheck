import path from "node:path";
import { resolveLinks } from "./files.js";
import { readSkillFolder } from "./skill-folder.js";
import type { DiscoveryContext, DiscoveryResult, DiscoverySource } from "./types.js";

const MAX_PARENTS = 64;

/** The user's own skills: `skills/<name>/SKILL.md`. */
export const userSkills: DiscoverySource = {
  id: "user-skills",
  discover: (ctx) =>
    readSkillFolder(ctx, path.join(ctx.configDir, "skills"), {
      scope: "user",
      outsideLinks: "follow",
      plugins: true,
    }),
};

/**
 * Skills in `.claude/skills/` of the project folder and its parents, up to the repository's root.
 * Skills in subfolders aren't included: Claude Code only loads them once it works on files there.
 */
export const projectSkills: DiscoverySource = {
  id: "project-skills",
  async discover(ctx) {
    const result: DiscoveryResult = { plugins: [], warnings: [] };
    const seen = new Set<string>();
    // If the project is the home folder, or links to it, these are the user's skills.
    const user = await resolveLinks(path.join(ctx.configDir, "skills"));
    if (user.status === "ok") seen.add(user.value);

    for (const [index, folder] of (await projectFolders(ctx)).entries()) {
      const skills = path.join(folder, ".claude", "skills");
      const real = await resolveLinks(skills);
      if (real.status !== "ok" || seen.has(real.value)) continue;
      seen.add(real.value);
      const { plugins, warnings } = await readSkillFolder(ctx, skills, {
        scope: "project",
        outsideLinks: "follow",
        // Unlike plain skills, plugins in parent folders aren't loaded.
        plugins: index === 0,
      });
      result.plugins.push(...plugins);
      result.warnings.push(...warnings);
    }
    return result;
  },
};

/** The project folder, then its parents if it is in a Git repository. */
export async function projectFolders(ctx: DiscoveryContext): Promise<string[]> {
  const project = await resolveLinks(ctx.projectDir);
  if (project.status !== "ok") return [];
  const folders: string[] = [];
  let folder = project.value;
  while (folders.length < MAX_PARENTS) {
    folders.push(folder);
    // `.git` is a file in a linked worktree.
    if ((await resolveLinks(path.join(folder, ".git"))).status !== "missing") return folders;
    const parent = path.dirname(folder);
    if (parent === folder) break;
    folder = parent;
  }
  return [project.value];
}
