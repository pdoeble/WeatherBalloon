import {
  G0,
  MOLAR_MASS_AIR_KG_PER_MOL,
  R_UNIVERSAL,
  sampleAtmosphere
} from "./atmosphere";
import type {
  BalloonMaterialModel,
  BalloonModel,
  GasModel,
  MaterializedBalloon,
  SimulationInput,
  SimulationResult,
  TrajectoryPoint
} from "./types";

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
  return {
    id: `${balloon.id}:${material.id}`,
    name: balloon.name,
    massKg: balloon.baseMassKg * material.massMultiplier,
    costEur: balloon.baseCostEur * material.costMultiplier,
    burstDiameterM: balloon.baseBurstDiameterM * material.burstDiameterMultiplier,
    minLaunchDiameterM: balloon.minLaunchDiameterM,
    maxLaunchDiameterM: balloon.maxLaunchDiameterM,
    ratedPayloadKg: balloon.ratedPayloadKg,
    dragCoefficient: balloon.dragCoefficient,
    materialName: material.name
  };
}

export function effectiveGasMolarMass(gas: GasModel): number {
  const purity = clamp(gas.purity, 0, 1);
  return gas.molarMassKgPerMol * purity + MOLAR_MASS_AIR_KG_PER_MOL * (1 - purity);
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
  if (mission.payloadKg > balloon.ratedPayloadKg) {
    reasons.push("Nutzlast liegt ueber der angegebenen Ballon-Nutzlast.");
  }

  const gasMoles = (ground.pressurePa * launchVolumeM3) / (R_UNIVERSAL * ground.temperatureK);
  const gasMassKg = gasMoles * effectiveGasMolarMass(gas);
  const dryMassKg = mission.payloadKg + mission.riggingMassKg + balloon.massKg;
  const dryMassWithMarginKg = dryMassKg * (1 + mission.safetyMarginPct / 100);
  const gasCostEur = gas.handlingCostEur + launchVolumeM3 * gas.costPerM3Eur;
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
  const maxDurationSeconds = mission.maxDurationMin * 60;
  const downrangeDriftM = mission.tailwindMps * elapsedSeconds;
  const crossrangeDriftM = mission.crosswindMps * elapsedSeconds;
  const horizontalDriftM = Math.hypot(downrangeDriftM, crossrangeDriftM);
  const horizontalWindMps = Math.hypot(mission.tailwindMps, mission.crosswindMps);

  if (elapsedSeconds > maxDurationSeconds) {
    reasons.push("Zielhoehe wird nicht innerhalb der Missionszeit erreicht.");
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
    gasCostEur,
    trajectory
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}
