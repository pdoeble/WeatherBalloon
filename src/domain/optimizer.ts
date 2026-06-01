import { sampleAtmosphere } from "./atmosphere";
import {
  materializeBalloon,
  simulateFlight,
  sphereVolumeFromDiameter
} from "./physics";
import type {
  AtmosphereModel,
  BalloonMaterialModel,
  BalloonModel,
  GasModel,
  MissionParameters,
  ModelCatalog,
  OptimizationCandidate,
  OptimizationReport
} from "./types";

export const BINARY_SEARCH_STEPS = 28;

export function optimizeMission(
  catalog: ModelCatalog,
  mission: MissionParameters
): OptimizationReport {
  const atmosphere = findById(catalog.atmospheres, mission.atmosphereId);
  const gases = selectByIds(catalog.gases, mission.candidateGasIds);
  const materials = selectByIds(catalog.materials, mission.candidateMaterialIds);
  const balloons = selectByIds(catalog.balloons, mission.candidateBalloonIds);
  const rejected: string[] = [];
  const candidates: OptimizationCandidate[] = [];

  if (!atmosphere) {
    return {
      best: null,
      candidates: [],
      rejected: [`Atmosphaerenmodell nicht gefunden: ${mission.atmosphereId}`]
    };
  }

  for (const balloon of balloons) {
    for (const material of materials) {
      for (const gas of gases) {
        const candidate = optimizeCombination(
          mission,
          atmosphere,
          balloon,
          material,
          gas,
          rejected
        );
        if (candidate) {
          candidates.push(candidate);
        }
      }
    }
  }

  candidates.sort((a, b) => a.totalCostEur - b.totalCostEur);

  return {
    best: candidates[0] ?? null,
    candidates,
    rejected
  };
}

function optimizeCombination(
  mission: MissionParameters,
  atmosphere: AtmosphereModel,
  balloon: BalloonModel,
  material: BalloonMaterialModel,
  gas: GasModel,
  rejected: string[]
): OptimizationCandidate | null {
  const materializedBalloon = materializeBalloon(balloon, material);
  const minVolumeM3 = sphereVolumeFromDiameter(materializedBalloon.minLaunchDiameterM);
  const launchLimitM3 = sphereVolumeFromDiameter(materializedBalloon.maxLaunchDiameterM);
  const burstLimitM3 = maxLaunchVolumeBeforeTargetBurst(
    materializedBalloon.burstDiameterM,
    atmosphere,
    mission.targetAltitudeM
  );
  const maxVolumeM3 = Math.min(launchLimitM3, burstLimitM3);
  const label = `${balloon.name} / ${material.name} / ${gas.name}`;

  if (maxVolumeM3 <= minVolumeM3) {
    rejected.push(`${label}: Berst- oder Startgrenze laesst keine Fuellung zu.`);
    return null;
  }

  const maxSimulation = simulateFlight({
    mission,
    gas,
    balloon: materializedBalloon,
    atmosphere,
    launchVolumeM3: maxVolumeM3
  });

  if (!maxSimulation.feasible) {
    rejected.push(`${label}: ${maxSimulation.reasons.join(" ")}`);
    return null;
  }

  let low = minVolumeM3;
  let high = maxVolumeM3;

  for (let i = 0; i < BINARY_SEARCH_STEPS; i += 1) {
    const mid = (low + high) / 2;
    const simulation = simulateFlight({
      mission,
      gas,
      balloon: materializedBalloon,
      atmosphere,
      launchVolumeM3: mid
    });

    if (simulation.feasible) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const simulation = simulateFlight({
    mission,
    gas,
    balloon: materializedBalloon,
    atmosphere,
    launchVolumeM3: high
  });

  const cost = {
    balloonEur: materializedBalloon.costEur,
    gasEur: simulation.gasCostEur,
    totalEur: materializedBalloon.costEur + simulation.gasCostEur
  };

  return {
    id: `${balloon.id}:${material.id}:${gas.id}`,
    balloonName: balloon.name,
    materialName: material.name,
    gasName: gas.name,
    launchVolumeM3: high,
    totalCostEur: cost.totalEur,
    cost,
    simulation
  };
}

function maxLaunchVolumeBeforeTargetBurst(
  burstDiameterM: number,
  atmosphere: AtmosphereModel,
  targetAltitudeM: number
): number {
  const ground = sampleAtmosphere(atmosphere, 0);
  const target = sampleAtmosphere(atmosphere, targetAltitudeM);
  const burstVolumeM3 = sphereVolumeFromDiameter(burstDiameterM);
  const expansionFactor =
    (target.temperatureK / target.pressurePa) / (ground.temperatureK / ground.pressurePa);

  return burstVolumeM3 / expansionFactor;
}

function findById<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find((item) => item.id === id);
}

function selectByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const selected = items.filter((item) => ids.includes(item.id));
  return selected.length > 0 ? selected : items;
}
