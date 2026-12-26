export const COUNTIES = [
  "Alameda", "Contra Costa", "Marin", "Napa", "San Francisco", "San Mateo",
  "Santa Clara", "Solano", "Sonoma", "Sacramento", "Yolo",
] as const;

export type Stage = "planned" | "funded" | "opening_soon" | "open" | "ask" | "waitlist_closed";

export interface Listing {
  id: string;
  name: string;
  county: string;
  city: string | null;
  address: string | null;
  developer: string | null;
  stage: Stage;
  units: number | null;
  minAge: number | null;
  timing: string | null;
  applicationDeadline: string | null;
  incomeNote: string | null;
  /** Rent by unit size, only from documents that state it. */
  rent?: string | null;
  notes: string | null;
  sourceName: string;
  sourceUrl: string;
  applyUrl: string | null;
  /** Last day a document's "open" status is relied on. Not sent to clients. */
  trustedUntil?: string;
}

/** Housing set aside for people who are or were homeless is excluded by request. */
export const HOMELESS = /homeless|homekey|permanent(ly)? supportive|supportive housing|coordinated entry|no place like home/i;

export const isCounty = (c: unknown): c is string =>
  typeof c === "string" && (COUNTIES as readonly string[]).includes(c);

export async function fetchOk(url: string): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (family senior housing alerts)" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`${res.status} from ${url}`);
      return res;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

/** Calendar date in California for a timestamp. */
export const pacificDate = (value: string | Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(value));
