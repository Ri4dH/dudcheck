import type { DiscoveryContext } from "../discovery/types.js";
import type { Download } from "../evidence/download.js";
import type { LoadedIndex } from "../evidence/index-store.js";

/** Everything the command takes from the outside world, so tests can replace it. */
export interface CliContext {
  /** `process.env` */
  env: Readonly<Record<string, string | undefined>>;
  homeDir: string;
  cwd: string;
  platform: NodeJS.Platform;
  /** Folder of the administrator's settings */
  managedDir: string;
  unreadableManaged: readonly string[];
  /** The index in the npm package */
  bundledFile: string;
  /** Whether stdout is a terminal */
  isTerminal: boolean;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  download: Download;
  now: () => number;
}

export interface Flags {
  json: boolean;
  offline: boolean;
  share: boolean;
  /** List every plugin without evidence, instead of counting them */
  all: boolean;
}

/** What each command gets once the arguments are checked and the index is loaded. */
export interface CommandInput {
  cli: CliContext;
  flags: Flags;
  loaded: LoadedIndex;
}

export type ScanInput = CommandInput & { discovery: DiscoveryContext; modelFlag?: string };

/** See "Exit codes" in cli.md. */
export const EXIT = { ok: 0, unexpected: 1, badInput: 2, noIndex: 3 } as const;

export const ISSUES_URL = "https://github.com/Ri4dH/dudcheck/issues";
export const HOME_URL = "https://github.com/Ri4dH/dudcheck";
