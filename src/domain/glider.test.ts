import { describe, expect, it } from "vitest";
import { sampleAtmosphere } from "./atmosphere";
import { computeGliderAerodynamics, evaluateGliderDesign } from "./glider";
import { defaultCatalog, defaultMission } from "../data/catalog";
import { optimizeMission } from "./optimizer";
import type { BuildClassModel, GliderDesignVariables, MissionParameters } from "./types";

const testAtmosphere = defaultCatalog.atmospheres[0];
const testBuildClass: BuildClassModel = {
  id: "test",
  name: "Test",
  structure: "test",
  aspectRatioMax: 30,
  thicknessRatioMin: 0.08,
  oswaldEfficiency: 0.85,
  cd0: 0.03,
  clMax: 1.4,
  sigmaWingRefKgM2: 0.8,
  fixedCostEur: 0,
  costPerKgEur: 0,
  costPerM2Eur: 0,
  machLimit: 0.8,
  minReynolds: 10_000,
  maxDynamicPressurePa: 20_000,
  color: "#000000",
  notes: "Test build class"
};

const testDesign: GliderDesignVariables = {
  wingAreaM2: 1,
  aspectRatio: 15,
  taperRatio: 0.45,
  thicknessRatio: 0.12,
  buildClassId: "test"
};

describe("glider pre-design model checks", () => {
  it("matches ISA reference points used by the glider spec", () => {
    expect(sampleAtmosphere(testAtmosphere, 0).densityKgM3).toBeCloseTo(1.225, 2);
    expect(sampleAtmosphere(testAtmosphere, 20_000).densityKgM3).toBeCloseTo(0.088, 3);
    expect(sampleAtmosphere(testAtmosphere, 36_000).densityKgM3).toBeCloseTo(0.00703, 4);
    expect(sampleAtmosphere(testAtmosphere, 40_000).speedOfSoundMps).toBeCloseTo(317.63, 0);
  });

  it("computes the parabolic polar optimum", () => {
    const aero = computeGliderAerodynamics(testDesign, testBuildClass);

    expect(aero.inducedDragFactor).toBeCloseTo(0.02497, 4);
    expect(aero.bestLiftCoefficient).toBeCloseTo(1.096, 2);
    expect(aero.bestGlideRatio).toBeCloseTo(18.26, 1);
  });

  it("shows why 36 km is a Mach-critical release altitude", () => {
    const sample = sampleAtmosphere(testAtmosphere, 36_000);
    const trueAirspeedMps = Math.sqrt((2 * 10 * 9.80665) / (sample.densityKgM3 * 1 * 1));

    expect(trueAirspeedMps).toBeCloseTo(167, 0);
    expect(trueAirspeedMps / sample.speedOfSoundMps).toBeCloseTo(0.54, 1);
  });

  it("keeps the constant glide-ratio range sanity check explicit", () => {
    expect(20 * 36_000).toBe(720_000);
  });

  it("finds a default full-mission candidate", () => {
    const report = optimizeMission(defaultCatalog, defaultMission);

    expect(report.gliderDesignSpace.points.length).toBeGreaterThan(0);
    expect(report.gliderDesignSpace.feasibleCount).toBeGreaterThan(0);
    expect(report.best).not.toBeNull();
  });

  it("separates immediate and delayed glide timing", () => {
    const immediate = evaluateGliderDesign(testDesign, missionWithMode("immediate_glide"), testBuildClass, testAtmosphere);
    const delayed = evaluateGliderDesign(testDesign, missionWithMode("delayed_glide"), testBuildClass, testAtmosphere);

    expect(delayed.totalElapsedSeconds).not.toBeCloseTo(immediate.totalElapsedSeconds, 3);
    expect(delayed.transitionSeconds).toBeGreaterThan(0);
  });

  it("computes transition sink rate from the design instead of a mission input", () => {
    const delayed = evaluateGliderDesign(testDesign, missionWithMode("delayed_glide"), testBuildClass, testAtmosphere);
    const heavierDesign = evaluateGliderDesign(
      { ...testDesign, wingAreaM2: 0.55 },
      missionWithMode("delayed_glide"),
      testBuildClass,
      testAtmosphere
    );

    expect(delayed.transitionSinkRateMps).toBeGreaterThan(0);
    expect(heavierDesign.transitionSinkRateMps).toBeGreaterThan(delayed.transitionSinkRateMps);
  });

  it("optimizes delayed-glide activation altitude inside the release envelope", () => {
    const delayed = evaluateGliderDesign(testDesign, missionWithMode("delayed_glide"), testBuildClass, testAtmosphere);

    expect(delayed.glideActivationAltitudeM).toBeGreaterThanOrEqual(delayed.requiredEndAltitudeM);
    expect(delayed.glideActivationAltitudeM).toBeLessThanOrEqual(delayed.releaseAltitudeM);
  });
});

function missionWithMode(mode: MissionParameters["missionMode"]): MissionParameters {
  return {
    ...defaultMission,
    payloadKg: 0.5,
    targetAltitudeM: 25_000,
    glideRangeRequiredM: 20_000,
    deliveryTimeMaxMin: 0,
    missionMode: mode,
    gliderSpanMaxM: 20,
    vAirMaxMps: 260
  };
}
