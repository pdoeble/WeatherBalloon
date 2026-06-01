import { describe, expect, it } from "vitest";
import { defaultCatalog } from "../data/catalog";
import {
  BALLOON_PRICE_SAMPLES,
  estimateBalloonPriceEur
} from "../data/balloonPricing";
import {
  estimateBurstAltitudeFromLaunchVolume,
  materializeBalloon
} from "./physics";

describe("balloon pricing and burst altitude models", () => {
  it("keeps the M8 supplier-aware price fit within the expected error envelope", () => {
    const m8Mape = meanAbsolutePercentError(
      BALLOON_PRICE_SAMPLES.map((sample) => ({
        actual: sample.priceEur,
        predicted: estimateBalloonPriceEur(sample.massKg, sample.marketKey)
      }))
    );
    const globalPowerMape = globalPowerBaselineMape();

    expect(m8Mape).toBeLessThan(11.5);
    expect(globalPowerMape).toBeGreaterThan(m8Mape * 1.5);
  });

  it("assigns positive fitted costs to ISO reference balloons", () => {
    const isoBalloons = defaultCatalog.balloons.filter((balloon) => balloon.id.startsWith("iso-"));

    expect(isoBalloons.length).toBeGreaterThan(0);
    for (const balloon of isoBalloons) {
      expect(balloon.baseCostEur).toBeGreaterThan(0);
      expect(balloon.baseCostEur).toBeLessThan(250);
      expect(balloon.costModel?.modelType).toBe("mass-fit");
    }
  });

  it("recomputes fitted material costs from materialized mass and material multiplier", () => {
    const balloon = required(defaultCatalog.balloons.find((item) => item.id === "iso-t2-1000"));
    const standard = required(defaultCatalog.materials.find((item) => item.id === "latex-standard"));
    const premium = required(defaultCatalog.materials.find((item) => item.id === "latex-premium"));

    const standardBalloon = materializeBalloon(balloon, standard);
    const premiumBalloon = materializeBalloon(balloon, premium);

    expect(standardBalloon.costEur).toBeCloseTo(estimateBalloonPriceEur(1, "balanced-us-market"), 5);
    expect(premiumBalloon.costEur).toBeCloseTo(estimateBalloonPriceEur(1.08, "balanced-us-market") * 1.35, 5);
    expect(premiumBalloon.costEur).toBeGreaterThan(standardBalloon.costEur);
  });

  it("keeps fixed offer balloon costs independent of materialized mass", () => {
    const balloon = required(defaultCatalog.balloons.find((item) => item.id === "stratoflights-200"));
    const light = required(defaultCatalog.materials.find((item) => item.id === "latex-light"));

    const materialized = materializeBalloon(balloon, light);

    expect(materialized.massKg).toBeCloseTo(0.164, 3);
    expect(materialized.costEur).toBeCloseTo(29.95 * 1.12, 5);
  });

  it("estimates Stratoflights 1600 g burst altitude from burst diameter and launch fill", () => {
    const atmosphere = defaultCatalog.atmospheres[0];
    const altitudeM = estimateBurstAltitudeFromLaunchVolume(atmosphere, 4.4, 11.1);

    expect(altitudeM).not.toBeNull();
    expect(altitudeM ?? 0).toBeGreaterThan(34_000);
    expect(altitudeM ?? 0).toBeLessThan(37_000);
  });

  it("computes positive modeled burst altitudes for ISO reference balloons", () => {
    const atmosphere = defaultCatalog.atmospheres[0];
    const isoBalloons = defaultCatalog.balloons.filter((balloon) => balloon.id.startsWith("iso-"));

    for (const balloon of isoBalloons) {
      const altitudeM = estimateBurstAltitudeFromLaunchVolume(
        atmosphere,
        balloon.nominalLaunchVolumeM3,
        balloon.baseBurstDiameterM
      );

      expect(altitudeM).not.toBeNull();
      expect(altitudeM ?? 0).toBeGreaterThan(0);
    }
  });

  it("returns null for invalid or already overfilled burst altitude inputs", () => {
    const atmosphere = defaultCatalog.atmospheres[0];

    expect(estimateBurstAltitudeFromLaunchVolume(atmosphere, undefined, 1)).toBeNull();
    expect(estimateBurstAltitudeFromLaunchVolume(atmosphere, 0, 1)).toBeNull();
    expect(estimateBurstAltitudeFromLaunchVolume(atmosphere, 1, 1)).toBeNull();
  });
});

function meanAbsolutePercentError(values: { actual: number; predicted: number }[]): number {
  return (
    values.reduce((sum, value) => sum + (Math.abs(value.predicted - value.actual) / value.actual) * 100, 0) /
    values.length
  );
}

function globalPowerBaselineMape(): number {
  const logMass = BALLOON_PRICE_SAMPLES.map((sample) => Math.log(sample.massKg));
  const logPrice = BALLOON_PRICE_SAMPLES.map((sample) => Math.log(sample.priceEur));
  const meanMass = mean(logMass);
  const meanPrice = mean(logPrice);
  const slope =
    sum(logMass.map((value, index) => (value - meanMass) * (logPrice[index] - meanPrice))) /
    sum(logMass.map((value) => Math.pow(value - meanMass, 2)));
  const intercept = meanPrice - slope * meanMass;

  return meanAbsolutePercentError(
    BALLOON_PRICE_SAMPLES.map((sample) => ({
      actual: sample.priceEur,
      predicted: Math.exp(intercept + slope * Math.log(sample.massKg))
    }))
  );
}

function mean(values: number[]): number {
  return sum(values) / values.length;
}

function sum(values: number[]): number {
  return values.reduce((accumulator, value) => accumulator + value, 0);
}

function required<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("Required test fixture missing.");
  }
  return value;
}
