import { fetchOk } from "./fetch";
import { HOMELESS, isCounty, type Listing } from "./types";

const SERVICE = "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/HUD_Section_202_Properties/FeatureServer/0/query";
export const HUD_PAGE = "https://hudgis-hud.opendata.arcgis.com/datasets/822a5ca2f29e4ecb8ffd80b90c89b729/explore";

const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s;

/** Existing HUD-assisted buildings for older adults. Waitlist status is not in this data. */
export async function fetchHud(rejected: Set<string> = new Set()): Promise<Listing[]> {
  const query = new URLSearchParams({
    where: "STD_ST='CA' AND CLIENT_GROUP_TYPE='Elderly'",
    outFields: "PROPERTY_ID,PROPERTY_NAME_TEXT,ADDRESS_LINE1_TEXT,STD_CITY,CURCNTY_NM,PROPERTY_ON_SITE_PHONE_NUMBER,TOTAL_UNIT_COUNT,CLIENT_GROUP_NAME,IS_ASSISTED_LIVING_IND,HAS_ACTIVE_ASSISTANCE_IND,MGMT_AGENT_ORG_NAME",
    returnGeometry: "false",
    f: "json",
  });
  const res = await fetchOk(`${SERVICE}?${query}`);
  const body = (await res.json()) as { features?: { attributes: any }[]; exceededTransferLimit?: boolean };
  // A partial answer would wrongly remove properties, so treat it as a failure.
  if (!body.features?.length || body.exceededTransferLimit) throw new Error("HUD returned an incomplete list");
  return body.features.flatMap(({ attributes: a }): Listing[] => {
    const county = String(a.CURCNTY_NM ?? "").trim();
    const name = String(a.PROPERTY_NAME_TEXT ?? "").trim();
    // "Partially elderly" buildings are mixed; assisted living is a different kind of housing.
    if (!isCounty(county) || !name || HOMELESS.test(Object.values(a).join(" "))
      || /partially|assisted/i.test(a.CLIENT_GROUP_NAME ?? "") || a.IS_ASSISTED_LIVING_IND === "Y"
      || a.HAS_ACTIVE_ASSISTANCE_IND !== "Y") {
      rejected.add(`hud-${a.PROPERTY_ID}`);
      return [];
    }
    const phone = String(a.PROPERTY_ON_SITE_PHONE_NUMBER ?? "").trim();
    return [{
      id: `hud-${a.PROPERTY_ID}`,
      name: titleCase(name),
      county,
      city: titleCase(String(a.STD_CITY ?? "").trim()) || null,
      address: String(a.ADDRESS_LINE1_TEXT ?? "").trim() || null,
      developer: a.MGMT_AGENT_ORG_NAME?.trim() || null,
      stage: "ask",
      units: a.TOTAL_UNIT_COUNT || null,
      minAge: null,
      timing: "An existing building. HUD's data does not say whether the waitlist is open.",
      applicationDeadline: null,
      incomeNote: "HUD-assisted. Ask the property about rent and income limits.",
      notes: phone ? `Phone ${phone}. Ask about the age rule and the waitlist.` : "Ask about the age rule and the waitlist.",
      sourceName: "HUD senior property map",
      sourceUrl: HUD_PAGE,
      applyUrl: null,
    }];
  });
}
