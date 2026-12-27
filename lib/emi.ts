import type { AppSettings } from "@/types";

export const VALID_EMI_TENURES = [3, 6, 9, 12, 18, 24] as const;
export type EmiTenure = (typeof VALID_EMI_TENURES)[number];

export type EmiEligibilityTier =
  | "disabled"
  | "ineligible"
  | "limited"
  | "standard"
  | "full";

export interface EmiConfig {
  emi_enabled: boolean;
  emi_annual_interest_rate: number;
  emi_min_order_amount: number;
  emi_limited_min_amount: number;
  emi_cardless_min_amount: number;
  no_cost_emi_enabled: boolean;
  no_cost_emi_tenures: number[];
  no_cost_emi_min_amount: number;
}

export const DEFAULT_EMI_CONFIG: EmiConfig = {
  emi_enabled: true,
  emi_annual_interest_rate: 14,
  emi_min_order_amount: 3000,
  emi_limited_min_amount: 1000,
  emi_cardless_min_amount: 5000,
  no_cost_emi_enabled: false,
  no_cost_emi_tenures: [3, 6],
  no_cost_emi_min_amount: 5000,
};

export interface EmiPlan {
  months: number;
  monthly: number;
  totalCost: number;
  interest: number;
  estimatedGstOnInterest: number;
  annualRatePct: number;
  isNoCost: boolean;
  selectCardsOnly: boolean;
  eligible: boolean;
  minAmountRequired: number;
  bankCount?: number;
  lowestRateBankName?: string;
}

export interface EmiBankOption {
  name: string;
  code: string;
  minAmount: number;
  kind: "card" | "cardless";
  eligible: boolean;
  processingFeeLabel?: string;
}

export interface RazorpayLiveEmiPlanEntry {
  code: string;
  name: string;
  minAmount: number;
  plans: Record<number, number>;
  processingFeeLabel?: string;
}

export interface RazorpayLiveProvider {
  code: string;
  name: string;
  minAmount?: number;
}

export interface RazorpayLiveEmiSnapshot {
  source: "razorpay_methods" | "fallback";
  mode: "test" | "live" | "unknown";
  fetchedAt: string;
  emiEnabled: boolean;
  debitEmiEnabled: boolean;
  lowestMinAmount: number;
  banks: RazorpayLiveEmiPlanEntry[];
  cardlessProviders: Array<{ code: string; name: string; minAmount: number }>;
  paylaterProviders: RazorpayLiveProvider[];
}

export interface EmiPlanSummary {
  principal: number;
  tier: EmiEligibilityTier;
  eligible: boolean;
  hasNoCostOffer: boolean;
  maxTenureMonths: number;
  headlinePlan: EmiPlan | null;
  plans: EmiPlan[];
  banks: EmiBankOption[];
  cardlessEligible: boolean;
  cardlessMinAmount: number;
  config: EmiConfig;
  dataSource: "razorpay_methods" | "fallback";
  dataMode: "test" | "live" | "unknown";
  debitEmiEnabled: boolean;
  paylaterProviders: RazorpayLiveProvider[];
  fetchedAt?: string;
}

const RAZORPAY_BANK_NAMES: Record<string, string> = {
  HDFC: "HDFC Bank",
  ICIC: "ICICI Bank",
  UTIB: "Axis Bank",
  SBIN: "State Bank of India",
  KKBK: "Kotak Mahindra",
  BARB: "Bank of Baroda",
  FDRL: "Federal Bank",
  SCBL: "Standard Chartered",
  AMEX: "American Express",
  HSBC: "HSBC Bank",
  INDB: "IndusInd Bank",
  RATN: "RBL Bank",
  YESB: "YES Bank",
  AUBL: "AU Small Finance Bank",
  IDFB: "IDFC FIRST Bank",
  ONECARD: "OneCard",
  BAJAJ: "Bajaj Finserv",
  CITI: "Citibank",
};

const RAZORPAY_CARDLESS_META: Record<string, { name: string; minAmount: number }> = {
  hdfc: { name: "HDFC Cardless", minAmount: 5000 },
  idfb: { name: "IDFC Cardless", minAmount: 5000 },
  icic: { name: "ICICI Cardless", minAmount: 7000 },
  walnut369: { name: "Axio (Walnut369)", minAmount: 1000 },
  axio: { name: "Axio Cardless", minAmount: 1000 },
  earlysalary: { name: "Fibe (EarlySalary)", minAmount: 1500 },
  zestmoney: { name: "ZestMoney", minAmount: 1000 },
  snapmint: { name: "Snapmint", minAmount: 1000 },
  shopse: { name: "ShopSe", minAmount: 2000 },
  tvsc: { name: "TVS Credit", minAmount: 3000 },
  kotak: { name: "Kotak Cardless", minAmount: 5000 },
  bajaj: { name: "Bajaj Cardless", minAmount: 3000 },
  cashe: { name: "CASHe", minAmount: 1500 },
};

const RAZORPAY_PAYLATER_NAMES: Record<string, string> = {
  lazypay: "LazyPay",
  amazonpay: "Amazon Pay Later",
  simpl: "Simpl",
  icic: "ICICI PayLater",
  hdfc: "HDFC FlexiPay",
  epaylater: "ePayLater",
  olapostpaid: "Ola Postpaid",
  getsimpl: "Simpl",
  freecharge: "Freecharge Pay Later",
  paytm: "Paytm Postpaid",
};

function formatProcessingFeePlan(feePlan: any): string | undefined {
  if (!feePlan || typeof feePlan !== "object") return undefined;
  const type = String(feePlan.type || "").toLowerCase();
  const pct = Number(feePlan.percentage);
  const fixedRs = Number(feePlan.amount) > 0 ? Math.round(Number(feePlan.amount) / 100) : 0;
  if (type === "fixed" && fixedRs > 0) return `₹${fixedRs} bank fee`;
  if (type === "percentage" && Number.isFinite(pct) && pct > 0) {
    return `${Number(pct.toFixed(2))}% bank fee`;
  }
  if (type === "combination") {
    const parts: string[] = [];
    if (Number.isFinite(pct) && pct > 0) parts.push(`${Number(pct.toFixed(2))}%`);
    if (fixedRs > 0) parts.push(`₹${fixedRs}`);
    if (parts.length > 0) return `${parts.join(" + ")} fee`;
  }
  return undefined;
}

/**
 * Parses raw Razorpay `GET /v1/methods` JSON into a compact, UI-ready live EMI snapshot.
 * Zero secrets required — `/v1/methods` uses only the public Key ID.
 */
export function parseRazorpayMethodsPayload(
  payload: any,
  mode: "test" | "live" | "unknown" = "unknown",
  fetchedAt: string = new Date().toISOString()
): RazorpayLiveEmiSnapshot {
  const emiEnabled =
    payload?.emi === true ||
    payload?.card?.emi === true ||
    Boolean(payload?.emi_plans && typeof payload.emi_plans === "object" && Object.keys(payload.emi_plans).length > 0);

  const debitEmiEnabled =
    payload?.emi_types?.debit === true ||
    Boolean(
      payload?.debit_emi_providers &&
        typeof payload.debit_emi_providers === "object" &&
        Object.values(payload.debit_emi_providers).some((v) => v === true || (typeof v === "number" && v > 0))
    );

  const rawPlansObj = payload?.emi_plans && typeof payload.emi_plans === "object" ? payload.emi_plans : {};
  const rawOptionsObj = payload?.emi_options && typeof payload.emi_options === "object" ? payload.emi_options : {};

  const banks: RazorpayLiveEmiPlanEntry[] = [];
  for (const [rawCode, entry] of Object.entries<any>(rawPlansObj)) {
    if (!entry || typeof entry !== "object") continue;
    const upperCode = rawCode.toUpperCase();
    const minAmount = Math.max(500, Math.round(Number(entry.min_amount || 0) / 100));
    const plans: Record<number, number> = {};
    if (entry.plans && typeof entry.plans === "object") {
      for (const [durKey, rateVal] of Object.entries(entry.plans)) {
        const months = Math.round(Number(durKey));
        const rate = Number(rateVal);
        if ((VALID_EMI_TENURES as readonly number[]).includes(months) && Number.isFinite(rate) && rate >= 0 && rate <= 60) {
          plans[months] = Number(rate.toFixed(2));
        }
      }
    }
    if (Object.keys(plans).length === 0) continue;

    // Extract optional bank processing fee label from emi_options
    const optsList = rawOptionsObj[rawCode] || rawOptionsObj[upperCode];
    const firstWithFee = Array.isArray(optsList) ? optsList.find((o: any) => o?.processing_fee_plan) : null;
    const processingFeeLabel = formatProcessingFeePlan(firstWithFee?.processing_fee_plan);

    banks.push({
      code: upperCode,
      name: RAZORPAY_BANK_NAMES[upperCode] || rawCode,
      minAmount,
      plans,
      ...(processingFeeLabel ? { processingFeeLabel } : {}),
    });
  }

  // Sort by lowest min amount, then alphabetically for clean display
  banks.sort((a, b) => a.minAmount - b.minAmount || a.name.localeCompare(b.name));

  const cardlessProviders: Array<{ code: string; name: string; minAmount: number }> = [];
  if (payload?.cardless_emi && typeof payload.cardless_emi === "object") {
    for (const [rawCode, enabled] of Object.entries(payload.cardless_emi)) {
      if (!enabled) continue;
      const key = rawCode.toLowerCase();
      const meta = RAZORPAY_CARDLESS_META[key];
      cardlessProviders.push({
        code: rawCode.toUpperCase(),
        name: meta?.name || `${rawCode.toUpperCase()} Cardless`,
        minAmount: meta?.minAmount ?? 3000,
      });
    }
    cardlessProviders.sort((a, b) => a.minAmount - b.minAmount || a.name.localeCompare(b.name));
  }

  const paylaterProviders: RazorpayLiveProvider[] = [];
  if (payload?.paylater && typeof payload.paylater === "object") {
    for (const [rawCode, enabled] of Object.entries(payload.paylater)) {
      if (!enabled) continue;
      const key = rawCode.toLowerCase();
      paylaterProviders.push({
        code: rawCode.toUpperCase(),
        name: RAZORPAY_PAYLATER_NAMES[key] || rawCode.toUpperCase(),
      });
    }
  }

  const lowestMinAmount =
    banks.length > 0
      ? Math.min(...banks.map((b) => b.minAmount))
      : cardlessProviders.length > 0
      ? Math.min(...cardlessProviders.map((c) => c.minAmount))
      : DEFAULT_EMI_CONFIG.emi_limited_min_amount;

  return {
    source: "razorpay_methods",
    mode,
    fetchedAt,
    emiEnabled,
    debitEmiEnabled,
    lowestMinAmount,
    banks,
    cardlessProviders,
    paylaterProviders,
  };
}

export const EMI_BANK_CATALOG: ReadonlyArray<{
  name: string;
  code: string;
  minAmount: number;
  kind: "card" | "cardless";
}> = [
  { name: "HDFC Bank", code: "HDFC", minAmount: 1000, kind: "card" },
  { name: "ICICI Bank", code: "ICIC", minAmount: 1500, kind: "card" },
  { name: "Axis Bank", code: "UTIB", minAmount: 2500, kind: "card" },
  { name: "SBI Card", code: "SBIN", minAmount: 2500, kind: "card" },
  { name: "Kotak Mahindra", code: "KKBK", minAmount: 3000, kind: "card" },
  { name: "Bank of Baroda", code: "BARB", minAmount: 2500, kind: "card" },
  { name: "Federal Bank", code: "FDRL", minAmount: 3000, kind: "card" },
  { name: "OneCard", code: "ONECARD", minAmount: 3000, kind: "card" },
  { name: "Bajaj Finserv", code: "BAJAJ", minAmount: 3000, kind: "card" },
  { name: "HDFC / IDFC Cardless", code: "CARDLESS", minAmount: 5000, kind: "cardless" },
  { name: "ICICI Cardless", code: "ICIC_CL", minAmount: 7000, kind: "cardless" },
  { name: "Axio Cardless", code: "AXIO", minAmount: 1000, kind: "cardless" },
];

export function resolveEmiConfig(settings?: Partial<AppSettings> | null): EmiConfig {
  const rawRate = Number(settings?.emi_annual_interest_rate);
  const annualRate =
    Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 36
      ? rawRate
      : DEFAULT_EMI_CONFIG.emi_annual_interest_rate;

  const rawMin = Number(settings?.emi_min_order_amount);
  const minOrder =
    Number.isFinite(rawMin) && rawMin >= 500 ? Math.round(rawMin) : DEFAULT_EMI_CONFIG.emi_min_order_amount;

  const rawLimitedMin = Number(settings?.emi_limited_min_amount);
  const limitedMin =
    Number.isFinite(rawLimitedMin) && rawLimitedMin >= 500
      ? Math.min(minOrder, Math.round(rawLimitedMin))
      : Math.min(minOrder, DEFAULT_EMI_CONFIG.emi_limited_min_amount);

  const rawNoCostMin = Number(settings?.no_cost_emi_min_amount);
  const noCostMin =
    Number.isFinite(rawNoCostMin) && rawNoCostMin >= 1000
      ? Math.round(rawNoCostMin)
      : DEFAULT_EMI_CONFIG.no_cost_emi_min_amount;

  const rawTenures = Array.isArray(settings?.no_cost_emi_tenures)
    ? settings!.no_cost_emi_tenures
        .map((n) => Math.round(Number(n)))
        .filter((n) => (VALID_EMI_TENURES as readonly number[]).includes(n))
    : DEFAULT_EMI_CONFIG.no_cost_emi_tenures;

  return {
    emi_enabled: settings?.emi_enabled !== false,
    emi_annual_interest_rate: annualRate,
    emi_min_order_amount: minOrder,
    emi_limited_min_amount: limitedMin,
    emi_cardless_min_amount: DEFAULT_EMI_CONFIG.emi_cardless_min_amount,
    no_cost_emi_enabled: settings?.no_cost_emi_enabled === true,
    no_cost_emi_tenures: rawTenures.length > 0 ? Array.from(new Set(rawTenures)) : DEFAULT_EMI_CONFIG.no_cost_emi_tenures,
    no_cost_emi_min_amount: noCostMin,
  };
}

export function normalizeEmiPrincipal(amount: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

export function normalizeEmiTenure(value: unknown): EmiTenure | null {
  const num = Math.round(Number(value));
  if ((VALID_EMI_TENURES as readonly number[]).includes(num)) {
    return num as EmiTenure;
  }
  return null;
}

/**
 * Standard Indian bank reducing-balance EMI formula:
 *   EMI = P * r * (1+r)^n / ((1+r)^n - 1), where r = annualRatePct / (12 * 100)
 */
export function calculateReducingBalanceEmi(
  amount: number,
  annualRatePct: number,
  months: number
): { monthly: number; totalCost: number; interest: number; estimatedGstOnInterest: number } {
  const principal = normalizeEmiPrincipal(amount);
  const n = Math.max(1, Math.round(Number(months) || 1));
  const rate = Number.isFinite(annualRatePct) && annualRatePct > 0 ? annualRatePct : 0;

  if (principal <= 0) {
    return { monthly: 0, totalCost: 0, interest: 0, estimatedGstOnInterest: 0 };
  }

  if (rate === 0) {
    const monthly = Math.round(principal / n);
    return {
      monthly,
      totalCost: principal,
      interest: 0,
      estimatedGstOnInterest: 0,
    };
  }

  const r = rate / 1200;
  const factor = Math.pow(1 + r, n);
  const monthly = Math.round((principal * r * factor) / (factor - 1));
  const totalCost = Math.max(principal, monthly * n);
  const interest = totalCost - principal;
  // Indian banks levy 18% GST on the interest component billed on card/loan statements
  const estimatedGstOnInterest = Math.round(interest * 0.18);

  return { monthly, totalCost, interest, estimatedGstOnInterest };
}

export function getEmiEligibilityTier(
  amount: number,
  settingsOrConfig?: Partial<AppSettings> | EmiConfig | null
): EmiEligibilityTier {
  const config =
    settingsOrConfig && "emi_cardless_min_amount" in settingsOrConfig
      ? settingsOrConfig
      : resolveEmiConfig(settingsOrConfig);

  if (!config.emi_enabled) return "disabled";

  const principal = normalizeEmiPrincipal(amount);
  if (principal < config.emi_limited_min_amount) return "ineligible";
  if (principal < config.emi_min_order_amount) return "limited";
  if (principal < config.emi_cardless_min_amount) return "standard";
  return "full";
}

function getTenureMinAmount(months: number, config: EmiConfig): number {
  if (months >= 18) return Math.max(config.emi_min_order_amount, 5000);
  if (months >= 12) return config.emi_limited_min_amount;
  return config.emi_limited_min_amount;
}

export function calculateEmiPlans(
  amount: number,
  settingsOrConfig?: Partial<AppSettings> | EmiConfig | null,
  liveSnapshot?: RazorpayLiveEmiSnapshot | null
): EmiPlanSummary {
  const config =
    settingsOrConfig && "emi_cardless_min_amount" in settingsOrConfig
      ? settingsOrConfig
      : resolveEmiConfig(settingsOrConfig);

  const hasLive = Boolean(
    liveSnapshot &&
      liveSnapshot.source === "razorpay_methods" &&
      (liveSnapshot.banks.length > 0 || liveSnapshot.cardlessProviders.length > 0)
  );
  const dataSource: "razorpay_methods" | "fallback" = hasLive ? "razorpay_methods" : "fallback";
  const dataMode: "test" | "live" | "unknown" = hasLive ? liveSnapshot!.mode : "unknown";
  const debitEmiEnabled = hasLive ? liveSnapshot!.debitEmiEnabled : true;
  const paylaterProviders = hasLive ? liveSnapshot!.paylaterProviders : [];

  const effectiveLimitedMin = hasLive
    ? Math.max(config.emi_limited_min_amount, liveSnapshot!.lowestMinAmount)
    : config.emi_limited_min_amount;

  const principal = normalizeEmiPrincipal(amount);
  const effectiveConfig: EmiConfig = hasLive
    ? {
        ...config,
        emi_enabled: config.emi_enabled && liveSnapshot!.emiEnabled,
        emi_limited_min_amount: effectiveLimitedMin,
        emi_min_order_amount: Math.max(config.emi_min_order_amount, effectiveLimitedMin),
      }
    : config;

  const tier = getEmiEligibilityTier(principal, effectiveConfig);
  const eligible = tier !== "disabled" && tier !== "ineligible";

  // Include 24m dynamically when Razorpay reports at least one bank supporting 24m
  const liveHas24m = hasLive && liveSnapshot!.banks.some((b) => typeof b.plans[24] === "number");
  const tenures = liveHas24m ? [3, 6, 9, 12, 18, 24] : [3, 6, 9, 12, 18];

  const plans: EmiPlan[] = tenures.map((months) => {
    if (hasLive && liveSnapshot!.banks.length > 0) {
      const banksOfferingTenure = liveSnapshot!.banks.filter((b) => typeof b.plans[months] === "number");
      const eligibleBanks = banksOfferingTenure.filter((b) => principal >= b.minAmount);
      const minAmountRequired =
        banksOfferingTenure.length > 0
          ? Math.min(...banksOfferingTenure.map((b) => b.minAmount))
          : getTenureMinAmount(months, effectiveConfig);

      const planEligible = eligible && eligibleBanks.length > 0;
      const isNoCost =
        planEligible &&
        effectiveConfig.no_cost_emi_enabled &&
        principal >= effectiveConfig.no_cost_emi_min_amount &&
        effectiveConfig.no_cost_emi_tenures.includes(months);

      // Lowest real annual interest rate across eligible Razorpay banks for this tenure
      let bestBank = eligibleBanks[0] || banksOfferingTenure[0];
      for (const candidate of eligibleBanks) {
        if ((candidate.plans[months] ?? 99) < (bestBank.plans[months] ?? 99)) {
          bestBank = candidate;
        }
      }
      const lowestRate =
        bestBank && typeof bestBank.plans[months] === "number"
          ? bestBank.plans[months]
          : effectiveConfig.emi_annual_interest_rate;
      const effectiveRate = isNoCost ? 0 : lowestRate;
      const calc = calculateReducingBalanceEmi(principal, effectiveRate, months);

      return {
        months,
        monthly: calc.monthly,
        totalCost: calc.totalCost,
        interest: calc.interest,
        estimatedGstOnInterest: calc.estimatedGstOnInterest,
        annualRatePct: effectiveRate,
        isNoCost,
        selectCardsOnly:
          months >= 18 || (banksOfferingTenure.length > 0 && eligibleBanks.length <= 2),
        eligible: planEligible,
        minAmountRequired,
        bankCount: eligibleBanks.length,
        lowestRateBankName: bestBank?.name,
      };
    }

    const minAmountRequired = getTenureMinAmount(months, effectiveConfig);
    const planEligible = eligible && principal >= minAmountRequired;
    const isNoCost =
      planEligible &&
      effectiveConfig.no_cost_emi_enabled &&
      principal >= effectiveConfig.no_cost_emi_min_amount &&
      effectiveConfig.no_cost_emi_tenures.includes(months);
    const effectiveRate = isNoCost ? 0 : effectiveConfig.emi_annual_interest_rate;
    const calc = calculateReducingBalanceEmi(principal, effectiveRate, months);

    return {
      months,
      monthly: calc.monthly,
      totalCost: calc.totalCost,
      interest: calc.interest,
      estimatedGstOnInterest: calc.estimatedGstOnInterest,
      annualRatePct: effectiveRate,
      isNoCost,
      selectCardsOnly: months >= 18,
      eligible: planEligible,
      minAmountRequired,
    };
  });

  const eligiblePlans = plans.filter((p) => p.eligible);
  // Headline shows the lowest monthly installment among eligible plans
  const headlinePlan =
    eligiblePlans.length > 0
      ? eligiblePlans.reduce((best, curr) => (curr.monthly < best.monthly ? curr : best))
      : null;

  const banks: EmiBankOption[] = hasLive
    ? [
        ...liveSnapshot!.banks.map((bank) => ({
          name: bank.name,
          code: bank.code,
          minAmount: bank.minAmount,
          kind: "card" as const,
          eligible: eligible && principal >= bank.minAmount,
          ...(bank.processingFeeLabel ? { processingFeeLabel: bank.processingFeeLabel } : {}),
        })),
        ...liveSnapshot!.cardlessProviders.map((prov) => ({
          name: prov.name,
          code: `CL_${prov.code}`,
          minAmount: prov.minAmount,
          kind: "cardless" as const,
          eligible: eligible && principal >= prov.minAmount,
        })),
      ]
    : EMI_BANK_CATALOG.map((bank) => ({
        ...bank,
        eligible: eligible && principal >= bank.minAmount,
      }));

  const maxTenureMonths =
    eligiblePlans.length > 0 ? Math.max(...eligiblePlans.map((p) => p.months)) : 12;

  const cardlessMinAmount = hasLive && liveSnapshot!.cardlessProviders.length > 0
    ? Math.min(...liveSnapshot!.cardlessProviders.map((c) => c.minAmount))
    : effectiveConfig.emi_cardless_min_amount;

  return {
    principal,
    tier,
    eligible,
    hasNoCostOffer: plans.some((p) => p.isNoCost),
    maxTenureMonths,
    headlinePlan,
    plans,
    banks,
    cardlessEligible: hasLive
      ? banks.some((b) => b.kind === "cardless" && b.eligible)
      : eligible && principal >= effectiveConfig.emi_cardless_min_amount,
    cardlessMinAmount,
    config: effectiveConfig,
    dataSource,
    dataMode,
    debitEmiEnabled,
    paylaterProviders,
    ...(hasLive ? { fetchedAt: liveSnapshot!.fetchedAt } : {}),
  };
}

export function getHeadlineEmi(
  amount: number,
  settingsOrConfig?: Partial<AppSettings> | EmiConfig | null,
  liveSnapshot?: RazorpayLiveEmiSnapshot | null
): {
  eligible: boolean;
  tier: EmiEligibilityTier;
  monthly: number;
  tenureMonths: number;
  hasNoCostOffer: boolean;
  minOrderAmount: number;
  limitedMinAmount: number;
  dataSource: "razorpay_methods" | "fallback";
  dataMode: "test" | "live" | "unknown";
  annualRatePct: number;
  lowestRateBankName?: string;
  cardlessCount: number;
  paylaterCount: number;
} {
  const summary = calculateEmiPlans(amount, settingsOrConfig, liveSnapshot);
  return {
    eligible: summary.eligible && summary.headlinePlan !== null,
    tier: summary.tier,
    monthly: summary.headlinePlan?.monthly ?? 0,
    tenureMonths: summary.headlinePlan?.months ?? 12,
    hasNoCostOffer: summary.hasNoCostOffer,
    minOrderAmount: summary.config.emi_min_order_amount,
    limitedMinAmount: summary.config.emi_limited_min_amount,
    dataSource: summary.dataSource,
    dataMode: summary.dataMode,
    annualRatePct: summary.headlinePlan?.annualRatePct ?? summary.config.emi_annual_interest_rate,
    lowestRateBankName: summary.headlinePlan?.lowestRateBankName,
    cardlessCount: summary.banks.filter((b) => b.kind === "cardless" && b.eligible).length,
    paylaterCount: summary.paylaterProviders.length,
  };
}

/**
 * Configures Razorpay Standard Checkout to spotlight EMI first when the customer
 * explicitly chose EMI, while keeping default blocks visible (`show_default_blocks: true`)
 * so customers can fall back seamlessly to UPI/Card if their card isn't EMI-eligible.
 */
export function buildRazorpayEmiConfig() {
  return {
    display: {
      blocks: {
        preferred_emi: {
          name: "EMI (Credit Card, Debit Card & Cardless)",
          instruments: [
            {
              method: "emi",
            },
          ],
        },
      },
      sequence: ["block.preferred_emi"],
      preferences: {
        show_default_blocks: true,
      },
    },
  };
}
