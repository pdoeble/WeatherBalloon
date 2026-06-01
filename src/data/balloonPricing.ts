import type { BalloonCostModel } from "../domain/types";

export type BalloonPriceMarketKey =
  | "balanced-us-market"
  | "high-altitude-science"
  | "hwoyee"
  | "overlook-horizon"
  | "rocketman-kaymont"
  | "stratoflights";

export interface BalloonPriceSample {
  provider: string;
  marketKey: Exclude<BalloonPriceMarketKey, "balanced-us-market">;
  massKg: number;
  priceEur: number;
}

export const BALLOON_PRICE_FIT_ID = "m8-2026-06-01";

export const BALLOON_PRICE_FIT_M8 = {
  id: BALLOON_PRICE_FIT_ID,
  basisDate: "2026-06-01",
  sourceCurrency: "USD",
  currency: "EUR",
  usdToEur: 0.860995,
  floorEur: 4.515469324779874,
  exponent: 0.956,
  meanAbsoluteErrorPercent: 10.8,
  medianAbsoluteErrorPercent: 6.06,
  providerMeanAbsoluteErrorPercent: {
    "high-altitude-science": 3.87,
    hwoyee: 8.21,
    "overlook-horizon": 13.86,
    "rocketman-kaymont": 5.51,
    stratoflights: 21.15
  },
  marketFactorsEur: {
    "balanced-us-market": 90.74623285525014,
    "high-altitude-science": 88.51803537381925,
    hwoyee: 66.3898365581189,
    "overlook-horizon": 120.79988566267482,
    "rocketman-kaymont": 87.27717382638761,
    stratoflights: 180.42666174788792
  } satisfies Record<BalloonPriceMarketKey, number>
} as const;

export const BALLOON_PRICE_SAMPLES: readonly BalloonPriceSample[] = [
  ...priceSamples("Stratoflights", "stratoflights", [
    [200, 29.95, "EUR"],
    [800, 149, "EUR"],
    [1600, 249, "EUR"],
    [2000, 399, "EUR"],
    [3000, 799, "EUR"]
  ]),
  ...priceSamples("High Altitude Science", "high-altitude-science", [
    [200, 29, "USD"],
    [350, 39, "USD"],
    [600, 69, "USD"],
    [1200, 129, "USD"],
    [1500, 159, "USD"]
  ]),
  ...priceSamples("Hwoyee/weatherballoons.net", "hwoyee", [
    [50, 9.99, "USD"],
    [100, 12.99, "USD"],
    [200, 22.99, "USD"],
    [300, 27.99, "USD"],
    [500, 37.99, "USD"],
    [600, 52.99, "USD"],
    [1000, 99.99, "USD"]
  ]),
  ...priceSamples("Rocketman/Kaymont", "rocketman-kaymont", [
    [600, 70, "USD"],
    [800, 90, "USD"],
    [1000, 110, "USD"],
    [1200, 130, "USD"],
    [1500, 135, "USD"]
  ]),
  ...priceSamples("Overlook Horizon", "overlook-horizon", [
    [150, 40, "USD"],
    [200, 45, "USD"],
    [300, 50, "USD"],
    [350, 55, "USD"],
    [600, 74.99, "USD"],
    [800, 109.99, "USD"],
    [1000, 134.99, "USD"],
    [1200, 159.99, "USD"],
    [1500, 169.99, "USD"]
  ])
] as const;

export function estimateBalloonPriceEur(
  massKg: number,
  marketKey: BalloonPriceMarketKey = "balanced-us-market"
): number {
  if (!Number.isFinite(massKg) || massKg <= 0) {
    return 0;
  }

  const marketFactorEur = BALLOON_PRICE_FIT_M8.marketFactorsEur[marketKey];
  return BALLOON_PRICE_FIT_M8.floorEur + marketFactorEur * Math.pow(massKg, BALLOON_PRICE_FIT_M8.exponent);
}

export function resolveBalloonCostEur(
  massKg: number,
  baseCostEur: number,
  costModel?: BalloonCostModel
): number {
  if (!costModel) {
    return baseCostEur;
  }

  if (costModel.modelType === "fixed-offer") {
    return costModel.fixedCostEur;
  }

  return estimateBalloonPriceEur(massKg, normalizeMarketKey(costModel.marketKey));
}

export function normalizeMarketKey(marketKey: string): BalloonPriceMarketKey {
  return isBalloonPriceMarketKey(marketKey) ? marketKey : "balanced-us-market";
}

function isBalloonPriceMarketKey(marketKey: string): marketKey is BalloonPriceMarketKey {
  return Object.prototype.hasOwnProperty.call(BALLOON_PRICE_FIT_M8.marketFactorsEur, marketKey);
}

function priceSamples(
  provider: string,
  marketKey: Exclude<BalloonPriceMarketKey, "balanced-us-market">,
  samples: [number, number, "EUR" | "USD"][]
): BalloonPriceSample[] {
  return samples.map(([massG, price, currency]) => ({
    provider,
    marketKey,
    massKg: massG / 1000,
    priceEur: currency === "EUR" ? price : price * BALLOON_PRICE_FIT_M8.usdToEur
  }));
}
