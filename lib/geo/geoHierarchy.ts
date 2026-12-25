/**
 * @file lib/geo/geoHierarchy.ts
 * @description Administrative Geo Hierarchy Engine: State -> District -> Tehsil -> PINCODE (Active vs Inactive).
 * 
 * Provides:
 * 1. 4-tier Indian administrative territorial structure
 * 2. Active vs Inactive status tracking at individual PIN and bulk-Tehsil levels
 * 3. Demand score and waitlist lead aggregation
 * 4. High-speed lookup and fallback resolution
 */

export type PincodeStatus = "active" | "inactive";
export type HierarchyStatus = "active" | "inactive" | "partial";

export interface PincodeItem {
  pincode: string;
  name: string;
  status: PincodeStatus;
  tehsil: string;
  district: string;
  state: string;
  waitlist_count: number;
  demand_score: number;
  last_updated?: string;
  updated_by?: string;
}

export interface TehsilItem {
  name: string;
  status: HierarchyStatus;
  active_count: number;
  total_count: number;
  waitlist_count: number;
  demand_score: number;
  pincodes: PincodeItem[];
}

export interface DistrictItem {
  name: string;
  state: string;
  status: HierarchyStatus;
  active_count: number;
  total_count: number;
  waitlist_count: number;
  demand_score: number;
  tehsils: TehsilItem[];
}

export interface StateItem {
  name: string;
  status: HierarchyStatus;
  active_count: number;
  total_count: number;
  waitlist_count: number;
  demand_score: number;
  districts: DistrictItem[];
}

export interface HierarchySummary {
  total_states: number;
  total_districts: number;
  total_tehsils: number;
  total_pincodes: number;
  active_pincodes: number;
  inactive_pincodes: number;
  total_waitlist_leads: number;
}

/**
 * Baseline Core Launch Active Pincodes in Jaipur Urban Hub.
 * These are guaranteed active by default for immediate 24-48h site installation.
 */
export const CORE_ACTIVE_PINCODES = new Set<string>([
  "302001", // Jaipur G.P.O. / M.I. Road / Pink City West
  "302002", // Tripolia Bazar / Kishanpole / Walled City
  "302003", // Jaipur City / Ramganj / Ghat Gate / Transport Nagar
  "302004", // Jawahar Nagar H.O. / Raja Park / Adarsh Nagar / Tilak Nagar
  "302005", // Rajasthan Secretariat / Vidhan Sabha / Lal Kothi
  "302006", // Jaipur R.S. / Civil Lines / Hasanpura
  "302012", // Jhotwara / Niwaru Road / Khatipura / Kalwar Road
  "302015", // Gandhi Nagar / Bajaj Nagar / Tonk Phatak
  "302016", // Shastri Nagar H.O. / Bani Park / Collectorate
  "302017", // Malviya Nagar / WTP / Jawahar Circle
  "302018", // Durgapura / Gopalpura Bypass / Triveni Nagar
  "302019", // Shyam Nagar / Sodala / Ram Nagar
  "302020", // Mansarovar / VT Road / Madhyam Marg / Shipra Path
  "302021", // Vaishali Nagar / Chitrakoot / Amrapali Circle
  "302022", // Sitapura Industrial Area / RIICO
  "302025", // Jagatpura / Model Town / NRI Colony
  "302028", // Amer Town (Urban gateway)
  "302029", // Sanganer Bazar / Airport Area
  "302032", // C-Scheme / Statue Circle / Ashok Nagar
  "302034", // Panchyawala / Sirsi Road
  "302039", // Murlipura / Vidhyadhar Nagar / Ambabari
  "302041", // Bindayaka / Dhankya / Mundia Rampura
]);

/**
 * Default Seed Administrative Structure.
 * Pre-populated with actual Indian revenue tehsils and postal classifications.
 */
export interface SeedPinDefinition {
  pincode: string;
  name: string;
  defaultStatus: PincodeStatus;
}

export interface SeedTehsilDefinition {
  name: string;
  pincodes: SeedPinDefinition[];
}

export interface SeedDistrictDefinition {
  name: string;
  tehsils: SeedTehsilDefinition[];
}

export interface SeedStateDefinition {
  name: string;
  districts: SeedDistrictDefinition[];
}

export const BASELINE_GEO_HIERARCHY: SeedStateDefinition[] = [
  {
    name: "Rajasthan",
    districts: [
      {
        name: "Jaipur",
        tehsils: [
          {
            name: "Jaipur Urban",
            pincodes: [
              { pincode: "302001", name: "Jaipur G.P.O. / M.I. Road / Ajmeri Gate", defaultStatus: "active" },
              { pincode: "302002", name: "Tripolia Bazar / Kishanpole / Chaura Rasta", defaultStatus: "active" },
              { pincode: "302003", name: "Jaipur City / Ramganj / Ghat Gate", defaultStatus: "active" },
              { pincode: "302004", name: "Jawahar Nagar / Raja Park / Tilak Nagar", defaultStatus: "active" },
              { pincode: "302005", name: "Rajasthan Secretariat / Lal Kothi / Vidhan Sabha", defaultStatus: "active" },
              { pincode: "302006", name: "Jaipur R.S. / Civil Lines / Hasanpura", defaultStatus: "active" },
              { pincode: "302012", name: "Jhotwara / Niwaru Road / Khatipura", defaultStatus: "active" },
              { pincode: "302015", name: "Gandhi Nagar / Bajaj Nagar / Tonk Phatak", defaultStatus: "active" },
              { pincode: "302016", name: "Shastri Nagar / Bani Park / Collectorate", defaultStatus: "active" },
              { pincode: "302017", name: "Malviya Nagar / WTP / Jawahar Circle", defaultStatus: "active" },
              { pincode: "302018", name: "Durgapura / Gopalpura Bypass / Triveni Nagar", defaultStatus: "active" },
              { pincode: "302019", name: "Shyam Nagar / Sodala / Ram Nagar", defaultStatus: "active" },
              { pincode: "302020", name: "Mansarovar / VT Road / Shipra Path", defaultStatus: "active" },
              { pincode: "302021", name: "Vaishali Nagar / Chitrakoot / Amrapali Circle", defaultStatus: "active" },
              { pincode: "302032", name: "C-Scheme / Statue Circle / Ashok Nagar", defaultStatus: "active" },
              { pincode: "302034", name: "Panchyawala / Sirsi Road", defaultStatus: "active" },
              { pincode: "302039", name: "Murlipura / Vidhyadhar Nagar / Ambabari", defaultStatus: "active" },
              { pincode: "302041", name: "Bindayaka / Dhankya / Sirsi West", defaultStatus: "active" },
            ],
          },
          {
            name: "Sanganer",
            pincodes: [
              { pincode: "302029", name: "Sanganer Bazar / Airport Area", defaultStatus: "active" },
              { pincode: "302022", name: "Sitapura Industrial Area / RIICO", defaultStatus: "active" },
              { pincode: "302025", name: "Jagatpura / Model Town / NRI Colony", defaultStatus: "active" },
              { pincode: "302033", name: "Pratap Nagar Sector 11 / Haldi Ghati Marg", defaultStatus: "inactive" },
              { pincode: "303902", name: "Sanganer Rural / Vatika Road", defaultStatus: "inactive" },
              { pincode: "303904", name: "Shivdaspura / Tonk Road", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Amer",
            pincodes: [
              { pincode: "302028", name: "Amer S.O. / Amber Fort Perimeter", defaultStatus: "active" },
              { pincode: "302038", name: "Kukas / RIICO Industrial Area", defaultStatus: "inactive" },
              { pincode: "303101", name: "Achrol / Delhi Highway", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Jhotwara",
            pincodes: [
              { pincode: "302013", name: "Vishwakarma Industrial Area (VKIA) / Harmada", defaultStatus: "inactive" },
              { pincode: "302044", name: "Govindpura / Kalwar Road / Hathoj", defaultStatus: "inactive" },
              { pincode: "302048", name: "Sun City / Sikar Road", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Chomu",
            pincodes: [
              { pincode: "303702", name: "Chomu Mandi / Court Road", defaultStatus: "inactive" },
              { pincode: "303704", name: "Morija / Chomu Suburb", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Chaksu",
            pincodes: [
              { pincode: "303901", name: "Chaksu Town / Mandi", defaultStatus: "inactive" },
              { pincode: "303903", name: "Chaksu Rural / Kotkhawada", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Bassi",
            pincodes: [
              { pincode: "303301", name: "Bassi Central / Railway Station", defaultStatus: "inactive" },
              { pincode: "303302", name: "Kanota / Agra Road", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Kotputli",
            pincodes: [
              { pincode: "303108", name: "Kotputli Central / Highway", defaultStatus: "inactive" },
            ],
          },
          {
            name: "Jamwa Ramgarh",
            pincodes: [
              { pincode: "303109", name: "Jamwa Ramgarh Dam / Town", defaultStatus: "inactive" },
            ],
          },
        ],
      },
    ],
  },
];

/**
 * Fast in-memory lookup index for PIN -> Hierarchy mapping
 */
export const PIN_METADATA_INDEX = new Map<string, {
  name: string;
  defaultStatus: PincodeStatus;
  tehsil: string;
  district: string;
  state: string;
}>();

// Build index once at module load
for (const state of BASELINE_GEO_HIERARCHY) {
  for (const district of state.districts) {
    for (const tehsil of district.tehsils) {
      for (const pin of tehsil.pincodes) {
        PIN_METADATA_INDEX.set(pin.pincode, {
          name: pin.name,
          defaultStatus: pin.defaultStatus,
          tehsil: tehsil.name,
          district: district.name,
          state: state.name,
        });
      }
    }
  }
}

/**
 * Checks whether a pincode is active by default.
 */
export function isPincodeActiveByDefault(pincode: string): boolean {
  if (CORE_ACTIVE_PINCODES.has(pincode)) return true;
  const meta = PIN_METADATA_INDEX.get(pincode);
  return meta?.defaultStatus === "active";
}

/**
 * Resolves static administrative hierarchy for a pincode if known.
 */
export function resolveStaticHierarchy(pincode: string) {
  return PIN_METADATA_INDEX.get(pincode) || null;
}

/**
 * Computes status for any aggregate node based on active counts.
 */
export function computeAggregateStatus(activeCount: number, totalCount: number): HierarchyStatus {
  if (totalCount === 0) return "inactive";
  if (activeCount === totalCount) return "active";
  if (activeCount > 0) return "partial";
  return "inactive";
}

/**
 * Computes demand score from traffic impressions, intent leads, and confirmed leads.
 */
export function calculateDemandScore(impressions: number, intentLeads: number, confirmedLeads: number): number {
  return Math.round(((impressions * 0.2) + (intentLeads * 0.5) + (confirmedLeads * 0.8)) * 10) / 10;
}
