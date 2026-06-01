import {
  G0,
  MOLAR_MASS_AIR_KG_PER_MOL,
  R_UNIVERSAL,
  STANDARD_PRESSURE_PA,
  STANDARD_TEMPERATURE_K,
  sampleAtmosphere
} from "./atmosphere";
import type {
  AtmosphereModel,
  BalloonMaterialModel,
  BalloonModel,
  GasModel,
  MaterializedBalloon,
  PriceSample,
  SimulationInput,
  SimulationResult,
  TrajectoryPoint
} from "./types";
import { resolveBalloonCostEur } from "../data/balloonPricing";

export const INTEGRATION_STEPS = 220;

export function sphereVolumeFromDiameter(diameterM: number): number {
  return (Math.PI / 6) * Math.pow(diameterM, 3);
}

export function sphereDiameterFromVolume(volumeM3: number): number {
  return Math.cbrt((6 * volumeM3) / Math.PI);
}

export function materializeBalloon(
  balloon: BalloonModel,
  material: BalloonMaterialModel
): MaterializedBalloon {
  const massKg = balloon.baseMassKg * material.massMultiplier;
  const costEur = resolveBalloonCostEur(massKg, balloon.baseCostEur, balloon.costModel) * material.costMultiplier;

  return {
    id: `${balloon.id}:${material.id}`,
    name: balloon.name,
    massKg,
    costEur,
    burstDiameterM: balloon.baseBurstDiameterM * material.burstDiameterMultiplier,
    minLaunchDiameterM: balloon.minLaunchDiameterM,
    maxLaunchDiameterM: balloon.maxLaunchDiameterM,
    ratedPayloadKg: balloon.ratedPayloadKg,
    dragCoefficient: balloon.dragCoefficient,
    materialName: material.name
  };
}

export function estimateBurstAltitudeFromLaunchVolume(
  atmosphere: AtmosphereModel,
  launchVolumeM3: number | undefined,
  burstDiameterM: number | undefined,
  maxAltitudeM = 50_000
): number | null {
  if (
    launchVolumeM3 === undefined ||
    burstDiameterM === undefined ||
    !Number.isFinite(launchVolumeM3) ||
    !Number.isFinite(burstDiameterM) ||
    !Number.isFinite(maxAltitudeM) ||
    launchVolumeM3 <= 0 ||
    burstDiameterM <= 0 ||
    maxAltitudeM <= 0
  ) {
    return null;
  }

  const burstVolumeM3 = sphereVolumeFromDiameter(burstDiameterM);
  if (launchVolumeM3 >= burstVolumeM3) {
    return null;
  }

  const ground = sampleAtmosphere(atmosphere, 0);
  const expandedVolumeAt = (altitudeM: number): number => {
    const sample = sampleAtmosphere(atmosphere, altitudeM);
    return launchVolumeM3 * (ground.pressurePa / sample.pressurePa) * (sample.temperatureK / ground.temperatureK);
  };

  if (expandedVolumeAt(maxAltitudeM) < burstVolumeM3) {
    return null;
  }

  let lowM = 0;
  let highM = maxAltitudeM;
  for (let i = 0; i < 64; i += 1) {
    const midM = (lowM + highM) / 2;
    if (expandedVolumeAt(midM) >= burstVolumeM3) {
      highM = midM;
    } else {
      lowM = midM;
    }
  }

  return highM;
}

export function getMolarMassKgPerMol(components: GasModel["components"] = []): number {
  return components.reduce((sum, component) => sum + component.volumeFraction * component.molarMassKgPerMol, 0);
}

export function effectiveGasMolarMass(gas: GasModel): number {
  if (gas.components && gas.components.length > 0) {
    return getMolarMassKgPerMol(gas.components);
  }

  const purity = clamp(gas.purity, 0, 1);
  return gas.molarMassKgPerMol * purity + MOLAR_MASS_AIR_KG_PER_MOL * (1 - purity);
}

export function getGasDensityKgPerM3(
  molarMassKgPerMol: number,
  pressurePa = STANDARD_PRESSURE_PA,
  temperatureK = STANDARD_TEMPERATURE_K
): number {
  return (pressurePa * molarMassKgPerMol) / (R_UNIVERSAL * temperatureK);
}

export function getNetLiftKgPerM3(
  gasMolarMassKgPerMol: number,
  airMolarMassKgPerMol = MOLAR_MASS_AIR_KG_PER_MOL,
  pressurePa = STANDARD_PRESSURE_PA,
  temperatureK = STANDARD_TEMPERATURE_K
): number {
  const rhoAir = getGasDensityKgPerM3(airMolarMassKgPerMol, pressurePa, temperatureK);
  const rhoGas = getGasDensityKgPerM3(gasMolarMassKgPerMol, pressurePa, temperatureK);
  return rhoAir - rhoGas;
}

export function getRequiredGasVolumeM3(requiredGrossLiftKg: number, netLiftKgPerM3: number): number {
  if (netLiftKgPerM3 <= 0) {
    throw new Error("Gas has no positive lift under the selected conditions.");
  }

  return requiredGrossLiftKg / netLiftKgPerM3;
}

export function estimateLinearGasCostEur(
  gas: GasModel,
  quantityM3: number
): {
  totalCostEur: number;
  costPerM3EffectiveEur: number;
  warnings: string[];
} {
  const model = gas.costModel ?? {
    modelType: "linear-fit" as const,
    handlingCostEur: gas.handlingCostEur,
    costPerM3Eur: gas.costPerM3Eur,
    validQuantityRangeM3: [0, Number.POSITIVE_INFINITY] as [number, number],
    confidence: "low" as const
  };
  const warnings: string[] = [];

  if (quantityM3 < model.validQuantityRangeM3[0] || quantityM3 > model.validQuantityRangeM3[1]) {
    warnings.push(
      `Quantity ${quantityM3.toFixed(2)} m3 is outside calibrated range ` +
        `${model.validQuantityRangeM3[0]}-${model.validQuantityRangeM3[1]} m3.`
    );
  }

  if (model.confidence === "engineering-estimate") {
    warnings.push("Cost is an engineering estimate, not a public supplier quotation.");
  }

  const totalCostEur = model.handlingCostEur + model.costPerM3Eur * quantityM3;

  return {
    totalCostEur,
    costPerM3EffectiveEur: quantityM3 > 0 ? totalCostEur / quantityM3 : Number.POSITIVE_INFINITY,
    warnings
  };
}

export function estimatePackageGasCostEur(
  samples: PriceSample[] = [],
  quantityM3: number
): {
  totalCostEur: number | null;
  selectedSampleId?: string;
  packageCount?: number;
  warnings: string[];
} {
  const usableSamples = samples.filter((sample) => sample.volumeM3 > 0 && sample.priceEurInclVat > 0);

  if (usableSamples.length === 0) {
    return {
      totalCostEur: null,
      warnings: ["No package price samples available for this gas."]
    };
  }

  let best: { totalCostEur: number; selectedSampleId: string; packageCount: number } | null = null;

  for (const sample of usableSamples) {
    const packageCount = Math.ceil(quantityM3 / sample.volumeM3);
    const totalCostEur = packageCount * sample.priceEurInclVat;

    if (!best || totalCostEur < best.totalCostEur) {
      best = {
        totalCostEur,
        selectedSampleId: sample.id,
        packageCount
      };
    }
  }

  return {
    totalCostEur: best?.totalCostEur ?? null,
    selectedSampleId: best?.selectedSampleId,
    packageCount: best?.packageCount,
    warnings: []
  };
}

export function getGasUiWarnings(gas: GasModel, quantityM3: number): string[] {
  const warnings: string[] = [];

  if (gas.safety?.flammable) {
    warnings.push("Contains hydrogen or flammable gas. Safety review required.");
  }

  if (gas.costModel?.confidence === "engineering-estimate") {
    warnings.push("Cost is estimated from component gases; supplier quote required.");
  }

  const range = gas.costModel?.validQuantityRangeM3;
  if (range && (quantityM3 < range[0] || quantityM3 > range[1])) {
    warnings.push(`Quantity outside calibrated cost range: ${range[0]}-${range[1]} m3.`);
  }

  return warnings;
}

export function riggingMassFromStartMass(baseMassKg: number, riggingMassPct: number): number {
  const fraction = clamp(riggingMassPct / 100, 0, 0.95);
  return (Math.max(0, baseMassKg) * fraction) / Math.max(1e-9, 1 - fraction);
}

export function massWithRigging(baseMassKg: number, riggingMassPct: number): number {
  return Math.max(0, baseMassKg) + riggingMassFromStartMass(baseMassKg, riggingMassPct);
}

export function simulateFlight(input: SimulationInput): SimulationResult {
  const { mission, gas, balloon, atmosphere, launchVolumeM3 } = input;
  const reasons: string[] = [];
  const ground = sampleAtmosphere(atmosphere, 0);
  const launchDiameterM = sphereDiameterFromVolume(launchVolumeM3);
  const minLaunchVolumeM3 = sphereVolumeFromDiameter(balloon.minLaunchDiameterM);
  const maxLaunchVolumeM3 = sphereVolumeFromDiameter(balloon.maxLaunchDiameterM);

  if (launchVolumeM3 < minLaunchVolumeM3) {
    reasons.push("Startfuellung unter Mindestdurchmesser des Ballons.");
  }
  if (launchVolumeM3 > maxLaunchVolumeM3) {
    reasons.push("Startfuellung ueber maximalem Startdurchmesser des Ballons.");
  }
  const carriedPayloadKg = input.carriedPayloadKg ?? massWithRigging(mission.payloadKg, mission.riggingMassPct);

  if (carriedPayloadKg > balloon.ratedPayloadKg) {
    reasons.push(`Ballon-Nutzlastlimit: ${carriedPayloadKg.toFixed(2)} kg > ${balloon.ratedPayloadKg.toFixed(2)} kg.`);
  }

  const gasMoles = (ground.pressurePa * launchVolumeM3) / (R_UNIVERSAL * ground.temperatureK);
  const gasMassKg = gasMoles * effectiveGasMolarMass(gas);
  const dryMassKg = carriedPayloadKg + balloon.massKg;
  const dryMassWithMarginKg = dryMassKg * (1 + mission.safetyMarginPct / 100);
  const smoothGasCost = estimateLinearGasCostEur(gas, launchVolumeM3);
  const packageGasCost = estimatePackageGasCostEur(gas.priceSamples, launchVolumeM3);
  const gasCostWarnings = [
    ...smoothGasCost.warnings,
    ...packageGasCost.warnings,
    ...getGasUiWarnings(gas, launchVolumeM3)
  ];
  const trajectory: TrajectoryPoint[] = [];

  let elapsedSeconds = 0;
  let launchAscentRateMps = 0;
  let maxBalloonDiameterM = launchDiameterM;
  let freeLiftKg = 0;
  let totalLiftMassKg = 0;

  const dz = Math.max(1, mission.targetAltitudeM / INTEGRATION_STEPS);

  for (let step = 0; step <= INTEGRATION_STEPS; step += 1) {
    const altitudeM = Math.min(mission.targetAltitudeM, step * dz);
    const sample = sampleAtmosphere(atmosphere, altitudeM);
    const volumeM3 = (gasMoles * R_UNIVERSAL * sample.temperatureK) / sample.pressurePa;
    const diameterM = sphereDiameterFromVolume(volumeM3);
    const areaM2 = Math.PI * Math.pow(diameterM / 2, 2);
    const displacedMassKg = sample.densityKgM3 * volumeM3;
    const netLiftKg = displacedMassKg - gasMassKg - dryMassWithMarginKg;
    const netLiftN = netLiftKg * G0;
    const ascentRateMps =
      netLiftN > 0
        ? Math.sqrt((2 * netLiftN) / (balloon.dragCoefficient * sample.densityKgM3 * areaM2))
        : 0;

    if (step === 0) {
      launchAscentRateMps = ascentRateMps;
      freeLiftKg = netLiftKg;
      totalLiftMassKg = displacedMassKg - gasMassKg;
    }

    maxBalloonDiameterM = Math.max(maxBalloonDiameterM, diameterM);
    trajectory.push({
      altitudeM,
      elapsedSeconds,
      ascentRateMps,
      balloonDiameterM: diameterM,
      netLiftKg,
      downrangeM: mission.tailwindMps * elapsedSeconds,
      crossrangeM: mission.crosswindMps * elapsedSeconds
    });

    if (diameterM > balloon.burstDiameterM) {
      reasons.push("Ballon wuerde vor Erreichen der Zielhoehe bersten.");
      break;
    }
    if (netLiftKg <= 0) {
      reasons.push("Nettoauftrieb reicht nicht fuer den Aufstieg.");
      break;
    }
    if (step < INTEGRATION_STEPS) {
      elapsedSeconds += dz / ascentRateMps;
    }
  }

  const averageAscentRateMps =
    elapsedSeconds > 0 ? mission.targetAltitudeM / elapsedSeconds : 0;
  const downrangeDriftM = mission.tailwindMps * elapsedSeconds;
  const crossrangeDriftM = mission.crosswindMps * elapsedSeconds;
  const horizontalDriftM = Math.hypot(downrangeDriftM, crossrangeDriftM);
  const horizontalWindMps = Math.hypot(mission.tailwindMps, mission.crosswindMps);

  if (
    input.glider &&
    mission.deliveryTimeMaxMin > 0 &&
    elapsedSeconds + input.glider.totalElapsedSeconds > mission.deliveryTimeMaxMin * 60
  ) {
    reasons.push("Gesamtzeitlimit wird durch Aufstieg plus Gliderprofil ueberschritten.");
  }

  const reachedTarget =
    trajectory.length > 0 &&
    trajectory[trajectory.length - 1].altitudeM >= mission.targetAltitudeM &&
    maxBalloonDiameterM <= balloon.burstDiameterM;
  const feasible = reasons.length === 0 && reachedTarget;

  return {
    feasible,
    reasons: unique(reasons),
    launchVolumeM3,
    launchDiameterM,
    gasMassKg,
    dryMassKg,
    totalLiftMassKg,
    freeLiftKg,
    launchAscentRateMps,
    averageAscentRateMps,
    elapsedSeconds,
    maxBalloonDiameterM,
    burstMarginM: balloon.burstDiameterM - maxBalloonDiameterM,
    downrangeDriftM,
    crossrangeDriftM,
    horizontalDriftM,
    horizontalWindMps,
    carriedPayloadKg,
    glider: input.glider,
    gasCostEur: smoothGasCost.totalCostEur,
    gasPackageCostEur: packageGasCost.totalCostEur,
    gasPackageCostSampleId: packageGasCost.selectedSampleId,
    gasPackageCount: packageGasCost.packageCount,
    gasCostWarnings: unique(gasCostWarnings),
    trajectory
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}
