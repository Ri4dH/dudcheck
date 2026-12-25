import { z } from "zod";
import { hasHiddenCharacters } from "../discovery/text.js";

/** Published pass rates have three decimals and differences one, so allow for both roundings. */
const PASS_ROUNDING_PP = 0.15 + 1e-9;

const text = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine(
      (value) => !hasHiddenCharacters(value),
      "must not contain control characters or invisible ones",
    );

/** Safe to use as a file or folder name. */
const slug = z
  .string()
  .max(200)
  .regex(/^[a-z0-9._-]+$/, "only a-z, 0-9, '.', '_' and '-' are allowed")
  .refine((value) => value !== "." && !value.includes(".."), "must not contain '..'");

const repo = z
  .string()
  .max(200)
  .regex(/^[a-z0-9-]+\/[a-z0-9._-]+$/, "must be owner/repo in lower case");

const httpsUrl = z
  .url({ protocol: /^https$/ })
  .max(2000)
  .refine((value) => /^[!-~]+$/.test(value), "must have only plain characters, without spaces");
const commit = z.string().regex(/^[0-9a-f]{40}$/, "must be a full 40-character commit");
const sha256 = z.string().regex(/^sha256:[0-9a-f]{64}$/, "must be sha256:<64 hex digits>");
const count = z.int().positive();
const rate = z.number().min(0).max(1);

const interval = z
  .tuple([z.number(), z.number()])
  .refine(([low, high]) => low <= high, "interval must be ordered low to high");

export type Interval = z.infer<typeof interval>;

const containsEstimate = (range: Interval | null, estimate: number) =>
  range === null || (range[0] <= estimate && estimate <= range[1]);

type ObjectFactory = <T extends z.core.$ZodLooseShape>(shape: T) => z.ZodObject<T>;

/**
 * One definition, built twice: unknown keys are errors in `data/`, but dropped when reading the
 * index, so that old versions of the command keep working.
 */
function buildSchemas(object: ObjectFactory) {
  const plugin = object({
    schemaVersion: z.literal(1),
    id: slug,
    name: text(100),
    repo,
    pluginNames: z.array(text(100)),
    contentHashes: z.array(sha256),
    homepage: httpsUrl,
    authorReply: object({ text: text(500), url: httpsUrl, date: z.iso.date() }).nullable(),
    /** Plugins of this repo that a study passed over for something else, and why. */
    notTested: object({
      pluginNames: z.array(text(100)).min(1),
      /** Where the plugin is installed from: `repo`, and old names that redirect to it. */
      repos: z.array(repo).min(1),
      reason: text(200),
    }).optional(),
  })
    .refine(({ repo, notTested }) => notTested?.repos.includes(repo) ?? true, {
      path: ["notTested", "repos"],
      error: "must include repo",
    })
    .refine(
      ({ pluginNames, notTested }) => {
        const tested = pluginNames.map((name) => name.toLowerCase());
        return !notTested?.pluginNames.some((name) => tested.includes(name.toLowerCase()));
      },
      { path: ["notTested", "pluginNames"], error: "must not include a name in pluginNames" },
    )
    .refine(
    ({ id, repo }) => {
      const base = repo.replace("/", "--");
      return id === base || (id.startsWith(`${base}--`) && id.length > base.length + 2);
    },
    { path: ["id"], error: "must be owner--repo or owner--repo--plugin" },
  );

  const cost = object({ ratio: z.number().positive(), ci95: interval.nullable() }).refine(
    ({ ratio, ci95 }) => containsEstimate(ci95, ratio),
    { path: ["ci95"], error: "must contain ratio" },
  );

  const pass = object({
    plugin: rate,
    comparator: rate,
    diffPp: z.number(),
    ciPp95: interval.nullable(),
  })
    .refine(({ diffPp, ciPp95 }) => containsEstimate(ciPp95, diffPp), {
      path: ["ciPp95"],
      error: "must contain diffPp",
    })
    .refine(
      ({ plugin, comparator, diffPp }) =>
        Math.abs((plugin - comparator) * 100 - diffPp) <= PASS_ROUNDING_PP,
      { path: ["diffPp"], error: "must equal plugin minus comparator, in percentage points" },
    );

  const study = object({
    id: slug,
    title: text(200),
    url: httpsUrl,
    sourceFile: text(500).nullable(),
    sourceCommit: commit.nullable(),
    /** `null` means no license was found: numbers are cited and no files are copied. */
    license: text(100).nullable(),
    date: z.iso.date(),
    relationship: z.enum(["independent", "plugin-author", "competitor"]),
    retrievedAt: z.iso.date().optional(),
    archiveUrl: httpsUrl.optional(),
  }).superRefine((value, ctx) => {
    if (value.sourceCommit !== null) return;
    for (const key of ["retrievedAt", "archiveUrl"] as const) {
      if (value[key] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "is required when sourceCommit is null",
        });
      }
    }
  });

  const evidence = object({
    schemaVersion: z.literal(1),
    pluginId: slug,
    study,
    subject: object({ commit, version: text(100).nullable() }),
    setup: object({
      agent: text(100),
      agentVersion: text(100),
      model: slug,
      effort: text(100).nullable(),
      activation: z.enum(["installed-as-documented", "forced"]),
    }),
    comparator: z.enum(["none", "placebo"]),
    /** What limits who the result applies to. Shown next to every verdict based on it. */
    condition: text(100).optional(),
    sample: object({ tasks: count, runsPlugin: count, runsComparator: count }),
    cost: cost.nullable(),
    pass: pass.nullable(),
    notes: z.array(text(1000)),
  });

  return { plugin, evidence };
}

// Both factories give the same output type; they differ only in how unknown keys are handled.
const strict = buildSchemas(z.strictObject);
const lenient = buildSchemas(z.object);

/** `data/plugins/<id>.json` */
export const pluginFileSchema = strict.plugin;
/** `data/evidence/<plugin-id>/<study>--<model>--<comparator>.json` */
export const evidenceFileSchema = strict.evidence;

/** `index.json`, as read by the command. */
export const indexSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.iso.datetime(),
  dataCommit: commit,
  plugins: z.array(lenient.plugin),
  evidence: z.array(lenient.evidence),
});

export type PluginEntry = z.infer<typeof pluginFileSchema>;
export type Evidence = z.infer<typeof evidenceFileSchema>;
export type EvidenceIndex = z.infer<typeof indexSchema>;
