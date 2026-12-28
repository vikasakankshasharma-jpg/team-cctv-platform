/**
 * @file lib/quotation/margin-guard.ts
 * @description Pure deterministic Margin Floor Guard for discount stacking protection.
 * Prevents stacking Smart Pay (2% upfront discount) on top of referral/negotiated
 * discounts or thin-margin quotes when true net pocket profit drops below 5% or ₹500.
 * Zero Firebase / framework imports — safe in Server Components, API routes, and unit tests.
 */

export interface MarginGuardSettings {
  payment_gateway_fee_percent?: number | null;
  warranty_reserve_percent?: number | null;
  logistics_consumables_per_job?: number | null;
}

export interface DiscountStackSafetyInput {
  /** Final GST-inclusive customer payable BEFORE optional Smart Pay discount */
  totalPayable: number;
  /** GST-inclusive total purchase + labor cost (`pricingSnapshot.total_purchase_cost`) */
  totalCost: number;
  /** Optional already-applied referral / manual discount (informational) */
  existingDiscountAmount?: number;
  /** Partner/B2B/B2C referral commission deducted from pocket profit (₹) */
  referralCommissionAmount?: number;
  settings?: MarginGuardSettings | null;
  smartPayPercent?: number;
  floorPercent?: number;
  floorAmount?: number;
  includeConsumables?: boolean;
}

export interface DiscountStackSafetyResult {
  allowSmartPayDiscount: boolean;
  evaluated: boolean;
  smartPayDiscountAmount: number;
  netProfitNormal: number;
  netMarginPercentNormal: number;
  netProfitWithSmartPay: number;
  netMarginPercentWithSmartPay: number;
  floorPercent: number;
  floorAmount: number;
  reason?: string;
}

export function evaluateDiscountStackSafety(
  input: DiscountStackSafetyInput
): DiscountStackSafetyResult {
  const totalPayable = Math.max(0, Math.round(Number(input.totalPayable || 0)));
  const totalCost = Number(input.totalCost || 0);
  const referralCommission = Math.max(0, Math.round(Number(input.referralCommissionAmount || 0)));
  const smartPayPercent = input.smartPayPercent ?? 2;
  const floorPercent = input.floorPercent ?? 5;
  const floorAmount = input.floorAmount ?? 500;
  const smartPayDiscountAmount = Math.round(totalPayable * (smartPayPercent / 100));

  if (!Number.isFinite(totalCost) || totalCost <= 0 || totalPayable <= 0) {
    return {
      allowSmartPayDiscount: true,
      evaluated: false,
      smartPayDiscountAmount,
      netProfitNormal: 0,
      netMarginPercentNormal: 0,
      netProfitWithSmartPay: 0,
      netMarginPercentWithSmartPay: 0,
      floorPercent,
      floorAmount,
      reason: "cost_unavailable",
    };
  }

  const pgFeePercent = Number(input.settings?.payment_gateway_fee_percent ?? 2.36);
  const warrantyReservePercent = Number(input.settings?.warranty_reserve_percent ?? 2);
  const consumables = input.includeConsumables === false
    ? 0
    : Math.max(0, Number(input.settings?.logistics_consumables_per_job ?? 150));

  const pgFeeNormal = totalPayable * (pgFeePercent / 100);
  const warrantyNormal = totalPayable * (warrantyReservePercent / 100);
  const netProfitNormal = Math.round(
    totalPayable - totalCost - referralCommission - pgFeeNormal - warrantyNormal - consumables
  );
  const netMarginPercentNormal = totalPayable > 0
    ? Number(((netProfitNormal / totalPayable) * 100).toFixed(2))
    : 0;

  const discountedPayable = Math.max(0, totalPayable - smartPayDiscountAmount);
  const pgFeeDisc = discountedPayable * (pgFeePercent / 100);
  const warrantyDisc = discountedPayable * (warrantyReservePercent / 100);
  const netProfitWithSmartPay = Math.round(
    discountedPayable - totalCost - referralCommission - pgFeeDisc - warrantyDisc - consumables
  );
  const netMarginPercentWithSmartPay = discountedPayable > 0
    ? Number(((netProfitWithSmartPay / discountedPayable) * 100).toFixed(2))
    : 0;

  const belowAmount = netProfitWithSmartPay < floorAmount;
  const belowPercent = netMarginPercentWithSmartPay < floorPercent;
  const allowSmartPayDiscount = !belowAmount && !belowPercent;

  let reason: string | undefined;
  if (!allowSmartPayDiscount) {
    const hasStacked = (Number(input.existingDiscountAmount || 0) > 0) || referralCommission > 0;
    reason = hasStacked
      ? `Extra ${smartPayPercent}% Smart Pay discount cannot be stacked on this discounted / referral quote (protects service & warranty floor).`
      : `Extra ${smartPayPercent}% Smart Pay discount is unavailable on this ultra-value configuration (already priced at our lowest floor).`;
  }

  return {
    allowSmartPayDiscount,
    evaluated: true,
    smartPayDiscountAmount,
    netProfitNormal,
    netMarginPercentNormal,
    netProfitWithSmartPay,
    netMarginPercentWithSmartPay,
    floorPercent,
    floorAmount,
    reason,
  };
}
