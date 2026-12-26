import { pacificDate, type Listing } from "./types";

/**
 * Senior-only properties transcribed from the Openhouse "All County" list,
 * December 2026 edition. Family, veteran, disability, mixed and entries with no
 * stated senior age rule are left out. Replace the rows with each new edition.
 */
const AS_OF = "2026-11-20";
/** After this long, an "open" status from the list is no longer trusted. */
const TRUSTED_UNTIL = "2027-01-20";

const ROWS = [
  {
    "name": "Sacramento Senior Homes",
    "county": "Alameda",
    "city": "Berkeley",
    "address": "1501 Blake St",
    "developer": "SAHA",
    "minAge": 55,
    "phone": "(866) 944-8797",
    "income": "Income up to $4,950 a month for one person. No minimum.",
    "sourceUrl": "https://housingbayarea.mtc.ca.gov/listing/fe7f99be-20f1-4b9f-947e-a584082f7b45/sacramento_senior_homes_1501_blake_street_berkeley_ca",
    "applyUrl": "https://housingbayarea.mtc.ca.gov/sign-in?redirectUrl=/applications/start/choose-language&listingId=fe7f99be-20f1-4b9f-947e-a584082f7b45",
    "note": null
  },
  {
    "name": "Allen Temple Manor",
    "county": "Alameda",
    "city": "Oakland",
    "address": "7607 International Blvd",
    "developer": "HumanGood",
    "minAge": 62,
    "phone": "(510) 567-9782",
    "income": "The list gives no income limit.",
    "sourceUrl": "https://www.humangood.org/allen-temple-manor",
    "applyUrl": "https://www.humangood.org/hubfs/Application%20Package%20Allen%20Temple%20Manor%2004%2025%202022.pdf",
    "note": "Preference for Bay Area residents living with HIV/AIDS."
  },
  {
    "name": "Allen Temple Gardens",
    "county": "Alameda",
    "city": "Oakland",
    "address": "10121 International Blvd",
    "developer": "HumanGood",
    "minAge": 62,
    "phone": "(510) 383-9190",
    "income": "The list gives no income limit.",
    "sourceUrl": "https://www.humangood.org/allen-temple-gardens",
    "applyUrl": "https://www.humangood.org/hubfs/Application%20Package%20Allen%20Temple%20Gardens%2004%2025%202022.pdf",
    "note": null
  },
  {
    "name": "Allen Temple Arms I and II",
    "county": "Alameda",
    "city": "Oakland",
    "address": "8135 International Blvd",
    "developer": "HumanGood",
    "minAge": 62,
    "phone": "(510) 562-2771",
    "income": "The list gives no income limit.",
    "sourceUrl": "https://www.humangood.org/allen-temple-arms-I-and-II",
    "applyUrl": "https://www.humangood.org/hubfs/Application%20Package%20Allen%20Temple%20Arms%20I%20and%20II%2004%2025%202022.pdf",
    "note": null
  },
  {
    "name": "Sojourner Truth Manor",
    "county": "Alameda",
    "city": "Oakland",
    "address": "6015 Martin Luther King Jr. Way",
    "developer": "HumanGood",
    "minAge": 62,
    "phone": "(510) 900-8995",
    "income": "The list gives no income limit. Rent is 30% of income.",
    "sourceUrl": "https://www.humangood.org/sojourner-truth",
    "applyUrl": null,
    "note": "Call the leasing office to ask for an application."
  },
  {
    "name": "Northgate Terrace",
    "county": "Alameda",
    "city": "Oakland",
    "address": "550 24th Street",
    "developer": "Northgate Terrace",
    "minAge": 62,
    "phone": "(510) 465-9346",
    "income": "Income from $2,100 a month up to $62,160 a year for one person.",
    "sourceUrl": "https://www.liveatnorthgateterrace.com/",
    "applyUrl": "https://northgateterrace.apartmentapplication.info/",
    "note": null
  },
  {
    "name": "Sylvester Rutledge Manor",
    "county": "Alameda",
    "city": "Oakland",
    "address": "3255 San Pablo Ave",
    "developer": "Christian Church Homes",
    "minAge": 55,
    "phone": "(510) 595-0293",
    "income": "Minimum $4,250 a month. This is above $45,000 a year, so it may not fit without a voucher.",
    "sourceUrl": "https://wearecch.org/locations/sylvester-rutledge-manor/",
    "applyUrl": "https://wearecch.org/wp-content/uploads/SRM-Application-For-Housing-05112026.pdf",
    "note": null
  },
  {
    "name": "Beth Eden",
    "county": "Alameda",
    "city": "Oakland",
    "address": "1100 Market St",
    "developer": "Christian Church Homes",
    "minAge": 62,
    "phone": "(510) 832-2249",
    "income": "Income up to $51,800 a year for one person.",
    "sourceUrl": "https://www.cchnc.org/locations/beth-eden-housing-development/",
    "applyUrl": null,
    "note": null
  },
  {
    "name": "Bishop Roy C. Nichols",
    "county": "Alameda",
    "city": "Oakland",
    "address": "1027 60th Street",
    "developer": "Christian Church Homes",
    "minAge": 62,
    "phone": "(510) 285-6044",
    "income": "Income up to $46,620 a year for one person.",
    "sourceUrl": "https://www.cchnc.org/locations/bishop-roy-c-nichols/",
    "applyUrl": null,
    "note": null
  },
  {
    "name": "Bancroft Senior Homes",
    "county": "Alameda",
    "city": "Oakland",
    "address": "5636 Bancroft Avenue",
    "developer": "Christian Church Homes",
    "minAge": 62,
    "phone": "(510) 534-4000",
    "income": "Income up to $51,800 a year for one person.",
    "sourceUrl": "https://www.cchnc.org/locations/bancroft-senior-homes/",
    "applyUrl": null,
    "note": null
  },
  {
    "name": "Eskaton Hazel Shirley Manor",
    "county": "Contra Costa",
    "city": "El Cerrito",
    "address": "11025 San Pablo Ave",
    "developer": "Eskaton",
    "minAge": 62,
    "phone": "(510) 232-3430",
    "income": "Income up to $55,900 a year for one person.",
    "sourceUrl": "https://discover.eskaton.org/living-options/affordable-housing/",
    "applyUrl": "https://discover.eskaton.org/wp-content/uploads/2025/08/Eskaton-Hazel-Shirley-Manor-Housing-Application.pdf",
    "note": null
  },
  {
    "name": "Casa Adobe Apartments",
    "county": "Contra Costa",
    "city": "San Pablo",
    "address": "1924 Church Lane",
    "developer": "EAH Housing",
    "minAge": 62,
    "phone": "(510) 236-3153",
    "income": "Income from $26,400 up to $71,280 a year for one person.",
    "sourceUrl": "https://www.eahhousing.org/apartments/casa-adobe/",
    "applyUrl": "https://casa-adobe-rentcafewebsite.securecafe.com/onlineleasing/casa-adobe/guestlogin.aspx",
    "note": null
  },
  {
    "name": "Golden Oak Manor",
    "county": "Contra Costa",
    "city": "Oakley",
    "address": "5000 Kelsey Lane",
    "developer": "EAH Housing",
    "minAge": 62,
    "phone": "(925) 625-5223",
    "income": "Income from $35,640 up to $71,280 a year for one person.",
    "sourceUrl": "https://www.eahhousing.org/apartments/golden-oak-manor/",
    "applyUrl": "https://golden-oak-rentcafewebsite.securecafe.com/onlineleasing/golden-oak/guestlogin.aspx",
    "note": null
  },
  {
    "name": "Nova Ro I, II and III",
    "county": "Marin",
    "city": "Novato",
    "address": "1128 Olive Avenue",
    "developer": "Nova-Ro Corporation",
    "minAge": 62,
    "phone": "(415) 898-4024",
    "income": "Minimum income is twice the rent; rents run $1,000 to $1,400.",
    "sourceUrl": "https://novaro.org/",
    "applyUrl": "https://novaro.temp.hosting.lcs.com/wp-content/uploads/2024/08/Nova-Ro_Application_FORM-FILLABLE_2020.pdf",
    "note": "Requires a sponsor who can help if daily living becomes difficult."
  },
  {
    "name": "Warner Creek",
    "county": "Marin",
    "city": "Novato",
    "address": "806 Diablo Ave",
    "developer": "Eden Housing",
    "minAge": 62,
    "phone": "(415) 895-5544",
    "income": "Income limits are between 50% and 60% of area median income.",
    "sourceUrl": "https://edenhousing.org/properties/warner-creek/",
    "applyUrl": "https://www.on-site.com/",
    "note": null
  },
  {
    "name": "Martinelli House",
    "county": "Marin",
    "city": "San Rafael",
    "address": "1327 Lincoln Avenue",
    "developer": "Mercy Housing",
    "minAge": 62,
    "phone": "(415) 457-9273",
    "income": "Income up to $51,350 a year for one person. Minimum is twice the rent.",
    "sourceUrl": "https://www.mercyhousing.org/california/martinelli-house/",
    "applyUrl": "https://www.mercyhousing.org/wp-content/uploads/2018/10/Martinelli-House-Application-3.pdf",
    "note": null
  },
  {
    "name": "Casa De Redwood",
    "county": "San Mateo",
    "city": "Redwood City",
    "address": "1280 Veterans Blvd",
    "developer": "Casa De Redwood",
    "minAge": 62,
    "phone": "(650) 369-4819",
    "income": "Subsidized units: up to $41,150 a year for one person. Unsubsidized: up to $109,700.",
    "sourceUrl": "https://casaderedwood.org/",
    "applyUrl": null,
    "note": null
  },
  {
    "name": "Rotary Terrace",
    "county": "San Mateo",
    "city": "South San Francisco",
    "address": "310 Miller Avenue",
    "developer": "HumanGood",
    "minAge": 62,
    "phone": "(650) 763-1333",
    "income": "Income from $31,872 up to $68,550 a year for one person.",
    "sourceUrl": "https://www.humangood.org/rotary-terrace",
    "applyUrl": "https://www.humangood.org/hubfs/Application%20Package%20Rotary%20Terrace%2008%2013%202025.pdf",
    "note": null
  },
  {
    "name": "Lesley Plaza",
    "county": "San Mateo",
    "city": "San Mateo",
    "address": "120 North San Mateo Drive",
    "developer": "Lesley Senior Communities",
    "minAge": 62,
    "phone": "(650) 342-2051",
    "income": "Income up to $9,000 a month.",
    "sourceUrl": "https://www.lesleyseniorcommunities.org/lesley-plaza-information.html",
    "applyUrl": "https://www.lesleyseniorcommunities.org/uploads/1/2/2/3/122371896/lesley_towers_studio_application.pdf",
    "note": null
  },
  {
    "name": "Village at the Crossing",
    "county": "San Mateo",
    "city": "San Bruno",
    "address": "1101 National Ave",
    "developer": "Village at the Crossing",
    "minAge": 55,
    "phone": "(650) 410-8915",
    "income": "Minimum income is 1.5 times rent (one bedroom $2,295); up to $94,020 a year for one person.",
    "sourceUrl": "https://www.liveatvillageatthecrossingapts.com/apartments/ca/san-bruno/income-restrictions",
    "applyUrl": "https://www.liveatvillageatthecrossingapts.com/apartments/ca/san-bruno/apply",
    "note": null
  }
];

export async function fetchSeniorList(): Promise<Listing[]> {
  const stale = pacificDate(new Date()) > TRUSTED_UNTIL;
  return ROWS.map(({ phone, income, note, ...row }) => ({
    ...row,
    id: `openhouse-${row.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    stage: stale ? "ask" : "open",
    units: null,
    timing: `Listed as open in mid-November 2026 (${AS_OF}). Call to confirm.`,
    applicationDeadline: null,
    incomeNote: income,
    notes: [`Phone ${phone}.`, note].filter(Boolean).join(" "),
    sourceName: "Openhouse senior housing list, December 2026",
  }));
}
