import { fetchOk } from "./fetch";
import { HOMELESS, isCounty, pacificDate, type Listing, type Stage } from "./types";

const INCOME_CHECK = "Confirm current income limits with the property.";
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

function stageFor(deadline: string | null, comingSoon: boolean): Stage {
  if (comingSoon) return "opening_soon";
  return deadline && deadline < pacificDate(new Date()) ? "waitlist_closed" : "open";
}

/** A $45,000 yearly income is $3,750 a month. */
function incomeNote(minimums: number[]): string {
  if (!minimums.length) return INCOME_CHECK;
  const low = Math.min(...minimums);
  const warning = low > 3750
    ? " This is above $45,000 a year, so it may not fit without a voucher."
    : "";
  return `Lowest minimum monthly income listed: ${money(low)}.${warning} ${INCOME_CHECK}`;
}

export async function fetchSanFrancisco(rejected: Set<string> = new Set()): Promise<Listing[]> {
  const res = await fetchOk("https://housing.sfgov.org/api/v1/listings.json?type=rental");
  const body = (await res.json()) as { listings: any[] };
  if (!body.listings?.length) throw new Error("San Francisco returned no listings");
  return body.listings.flatMap((l): Listing[] => {
    const senior =
      l.Reserved_community_type === "Senior" ||
      l.reservedDescriptor?.some((d: any) => d.name === "Senior");
    // Every field is searched: a set-aside may only appear in the program rules.
    if (!senior || HOMELESS.test(JSON.stringify(l))) {
      rejected.add(`sf-${l.Id}`);
      return [];
    }
    const deadline = l.Application_Due_Date ? pacificDate(l.Application_Due_Date) : null;
    const units = [...(l.unitSummaries?.general ?? []), ...(l.unitSummaries?.reserved ?? [])];
    const minimums = units.map((u: any) => u.minRentalMinIncome).filter((n: any) => n > 0);
    const url = `https://housing.sfgov.org/listings/${l.Id}`;
    return [{
      id: `sf-${l.Id}`,
      name: l.Name,
      county: "San Francisco",
      city: "San Francisco",
      address: l.Building_Street_Address ?? null,
      developer: null,
      stage: stageFor(deadline, false),
      units: l.Units_Available || null,
      minAge: l.Reserved_community_minimum_age || null,
      timing: l.hasWaitlist ? "Includes a waitlist" : null,
      applicationDeadline: deadline,
      incomeNote: incomeNote(minimums),
      notes: null,
      sourceName: "San Francisco DAHLIA portal",
      sourceUrl: url,
      applyUrl: url,
    }];
  });
}

const CITY_COUNTY: Record<string, string> = {
  oakland: "Alameda", fremont: "Alameda", hayward: "Alameda", berkeley: "Alameda", alameda: "Alameda",
  dublin: "Alameda", pleasanton: "Alameda", livermore: "Alameda", "san leandro": "Alameda",
  "union city": "Alameda", "san jose": "Santa Clara", "san josé": "Santa Clara",
  "san francisco": "San Francisco",
};

export async function fetchBloom(base: string, sourceName: string, rejected: Set<string> = new Set()): Promise<Listing[]> {
  const query = new URLSearchParams({
    limit: "all",
    "filter[0][$comparison]": "=",
    "filter[0][status]": "active",
  });
  const res = await fetchOk(`${base}/api/adapter/listings?${query}`);
  const body = (await res.json()) as { items: any[] };
  if (!body.items?.length) throw new Error(`${sourceName} returned no listings`);
  return body.items.flatMap((l): Listing[] => {
    const types: any[] = [l.reservedCommunityTypes ?? []].flat();
    const type = types.map((t) => String(t?.name ?? "")).find((n) => n.startsWith("senior"));
    if (!type || HOMELESS.test(JSON.stringify(l))) {
      rejected.add(`bloom-${l.id}`);
      return [];
    }
    if (l.status !== "active") return [];
    const addr = l.listingsBuildingAddress ?? {};
    const county = [addr.county, l.jurisdictions?.name, CITY_COUNTY[String(addr.city ?? "").trim().toLowerCase()]].find(isCounty);
    if (!county) return [];
    let deadline = l.applicationDueDate ? pacificDate(l.applicationDueDate) : null;
    // Deadlines more than a year out are placeholders, not real dates.
    if (deadline && deadline > pacificDate(new Date(Date.now() + 365 * 86_400_000))) deadline = null;
    // A waitlist with no vacancy and no date may or may not be taking names.
    const unconfirmed = l.reviewOrderType === "waitlist" && !l.unitsAvailable && !deadline;
    const minimums: number[] = (l.unitsSummarized?.byUnitTypeAndRent ?? [])
      .map((u: any) => Number(String(u.minIncomeRange?.min ?? "").replace(/[^0-9.]/g, "")))
      .filter((n: number) => n > 0);
    const review: Record<string, string> = {
      lottery: "Lottery", firstComeFirstServe: "First come, first served",
      waitlist: "Waitlist", waitlistLottery: "Waitlist lottery",
    };
    const url = `${base}/listing/${l.id}/${l.urlSlug ?? ""}`;
    return [{
      id: `bloom-${l.id}`,
      name: l.name,
      county,
      city: addr.city?.trim() || null,
      address: addr.street || null,
      developer: l.developer || null,
      stage: l.marketingType !== "comingSoon" && unconfirmed ? "ask" : stageFor(deadline, l.marketingType === "comingSoon"),
      units: l.unitsAvailable || null,
      minAge: Number(type.replace("senior", "")) || l.reservedCommunityMinAge || null,
      timing: review[l.reviewOrderType] ?? null,
      applicationDeadline: deadline,
      incomeNote: incomeNote(minimums),
      notes: unconfirmed ? "The portal shows a waitlist but no vacancy or closing date. Call to ask whether it is taking names." : null,
      sourceName,
      sourceUrl: url,
      applyUrl: url,
    }];
  });
}
