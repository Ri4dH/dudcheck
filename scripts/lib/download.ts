export interface DownloadOptions {
  fetch?: typeof globalThis.fetch | undefined;
  maxBytes?: number;
  timeoutMs?: number;
}

/** Downloads a small file over https. Redirects are refused, so the file comes from the URL given. */
export async function download(
  url: string,
  { fetch = globalThis.fetch, maxBytes = 5_000_000, timeoutMs = 30_000 }: DownloadOptions = {},
): Promise<Uint8Array> {
  if (new URL(url).protocol !== "https:") throw new Error(`Refusing to download ${url}: not https`);
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);

    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of (response.body ?? []) as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new Error(`the file is over ${String(maxBytes)} bytes`);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Couldn't download ${url}: ${reason}`, { cause: error });
  }
}
