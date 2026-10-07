export type RumGateMetric = 'lcp' | 'inp' | 'cls';
export type RumGatePolicy = {
  minSamples: number;
  budgets: Record<RumGateMetric, number>;
  maxRegressionPct: Record<RumGateMetric, number>;
};
export type RumGateRow = {
  routeClass: 'home' | 'category' | 'product' | 'cart' | 'checkout';
  deviceClass: 'mobile' | 'desktop';
  metric: RumGateMetric;
  currentSamples: number;
  currentP75: number | null;
  baselineSamples: number;
  baselineP75: number | null;
};
export type RumGateEvaluation = RumGateRow & {
  status: 'pass' | 'fail' | 'insufficient_data';
  budget: number;
  maxRegressionPct: number;
  regressionPct: number | null;
  reasons: string[];
};

function boundedPercent(current: number, baseline: number): number {
  if (baseline <= 0) return current <= baseline ? 0 : Number.POSITIVE_INFINITY;
  return Math.round(((current - baseline) / baseline) * 10_000) / 100;
}

export function evaluateRumReleaseGate(
  rows: RumGateRow[],
  policy: RumGatePolicy,
): RumGateEvaluation[] {
  if (!Number.isSafeInteger(policy.minSamples) || policy.minSamples < 1)
    throw new Error('RUM gate minSamples must be a positive integer');

  return rows.map((row) => {
    const budget = policy.budgets[row.metric];
    const maxRegressionPct = policy.maxRegressionPct[row.metric];
    if (!Number.isFinite(budget) || budget <= 0)
      throw new Error('RUM gate budgets must be positive');
    if (!Number.isFinite(maxRegressionPct) || maxRegressionPct < 0)
      throw new Error('RUM gate regression limits must be non-negative');

    const reasons: string[] = [];
    if (row.currentSamples < policy.minSamples) reasons.push('current_sample_count_below_minimum');
    if (row.baselineSamples < policy.minSamples)
      reasons.push('baseline_sample_count_below_minimum');
    if (row.currentP75 === null) reasons.push('current_p75_missing');
    if (row.baselineP75 === null) reasons.push('baseline_p75_missing');
    if (reasons.length)
      return {
        ...row,
        status: 'insufficient_data' as const,
        budget,
        maxRegressionPct,
        regressionPct: null,
        reasons,
      };

    const regressionPct = boundedPercent(row.currentP75!, row.baselineP75!);
    if (row.currentP75! > budget) reasons.push('budget_exceeded');
    if (regressionPct > maxRegressionPct) reasons.push('release_regression_exceeded');
    return {
      ...row,
      status: reasons.length ? ('fail' as const) : ('pass' as const),
      budget,
      maxRegressionPct,
      regressionPct,
      reasons,
    };
  });
}

export const rumGateRouteClasses = ['home', 'category', 'product', 'cart', 'checkout'] as const;
export const rumGateDeviceClasses = ['mobile', 'desktop'] as const;
export const rumGateMetrics = ['lcp', 'inp', 'cls'] as const;
