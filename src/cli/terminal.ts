import { styleText } from "node:util";
import type { Verdict } from "../verdict/combine.js";
import type { CliContext } from "./context.js";

type Format = Parameters<typeof styleText>[0];
export type Paint = (format: Format, text: string) => string;

const VERDICT_FORMAT: Readonly<Record<Verdict, Format>> = {
  HURTS: "red",
  "COSTS MORE": "yellow",
  MIXED: "magenta",
  CONFLICTING: "magenta",
  DUD: "yellow",
  HELPS: "green",
  UNCLEAR: "cyan",
  UNTESTED: "dim",
};

export function createPaint({ isTerminal, env }: CliContext): Paint {
  const colour = isTerminal && !env["NO_COLOR"] && env["TERM"] !== "dumb";
  // The decision is made here, because older Node.js versions don't make it.
  return (format, text) => (colour ? styleText(format, text, { validateStream: false }) : text);
}

export const paintVerdict = (paint: Paint, verdict: Verdict, width = 0): string =>
  paint(VERDICT_FORMAT[verdict], verdict.padEnd(width));

/** Closing the output early, as `dudcheck | head` does, isn't an error. */
export function handleClosedPipe(stream: NodeJS.WriteStream): void {
  stream.on("error", (error: NodeJS.ErrnoException) => {
    process.exit(error.code === "EPIPE" ? 0 : 1);
  });
}

export const toJson = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

export function printNotices({ stderr }: CliContext, notices: readonly string[]): void {
  for (const notice of notices) stderr(`dudcheck: ${notice}\n`);
}
