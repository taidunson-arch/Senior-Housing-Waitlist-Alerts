/**
 * Downloads from the public sources: each address is fetched once per check,
 * unchanged files are not sent again, and one slow site cannot hold a check up
 * for minutes.
 */
const TIMEOUT_MS = 20_000;
const PAUSES_MS = [500, 1500];
const PER_HOST = 4;
/** After a site stops answering, further requests to it fail at once. */
const DOWN_MS = 60_000;

export class HttpError extends Error {
  constructor(readonly status: number, url: string) {
    super(`${status} from ${url}`);
  }
}

export const isNotFound = (err: unknown) => err instanceof HttpError && err.status === 404;

/** Files the site can tell us are unchanged (ETag or Last-Modified). */
const kept = new Map<string, { etag: string | null; modified: string | null; body: Buffer }>();
const shared = new Map<string, Promise<Buffer>>();
const down = new Map<string, number>();
const hosts = new Map<string, { active: number; waiting: (() => void)[] }>();

/** Called as a check starts, so that each check looks at the sites afresh. */
export function newCheck() {
  shared.clear();
}

async function limited<T>(host: string, work: () => Promise<T>): Promise<T> {
  const queue = hosts.get(host) ?? { active: 0, waiting: [] };
  hosts.set(host, queue);
  if (queue.active >= PER_HOST) await new Promise<void>((go) => queue.waiting.push(go));
  else queue.active++;
  try {
    return await work();
  } finally {
    // A waiting request takes over this one's place.
    const next = queue.waiting.shift();
    if (next) next();
    else queue.active--;
  }
}

async function request(url: string): Promise<Buffer> {
  const host = new URL(url).host;
  let timeouts = 0;
  for (let attempt = 0; ; attempt++) {
    if ((down.get(host) ?? 0) > Date.now()) throw new Error(`${host} is not answering`);
    const old = kept.get(url);
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (family senior housing alerts)",
          ...(old?.etag ? { "If-None-Match": old.etag } : {}),
          ...(old?.modified ? { "If-Modified-Since": old.modified } : {}),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 304 && old) return old.body;
      if (!res.ok) throw new HttpError(res.status, url);
      const body = Buffer.from(await res.arrayBuffer());
      const etag = res.headers.get("etag");
      const modified = res.headers.get("last-modified");
      if (etag || modified) kept.set(url, { etag, modified, body });
      return body;
    } catch (err) {
      // A missing page will not appear by asking again.
      const refused = err instanceof HttpError && err.status < 500 && ![408, 429].includes(err.status);
      if ((err as Error).name === "TimeoutError" && ++timeouts === 2) down.set(host, Date.now() + DOWN_MS);
      if (refused || timeouts === 2 || attempt === PAUSES_MS.length) throw err;
      await new Promise((done) => setTimeout(done, PAUSES_MS[attempt]));
    }
  }
}

export function download(url: string): Promise<Buffer> {
  let result = shared.get(url);
  if (!result) {
    result = limited(new URL(url).host, () => request(url));
    shared.set(url, result);
  }
  return result;
}

export const fetchOk = async (url: string): Promise<Response> => new Response(new Uint8Array(await download(url)));
