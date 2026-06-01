import { sampleAtmosphere } from "./atmosphere";
import { buildGliderDesignSpace } from "./glider";
import { massWithRigging, materializeBalloon, simulateFlight, sphereVolumeFromDiameter } from "./physics";
import type {
  AtmosphereModel,
  BalloonMaterialModel,
  BalloonModel,
  DesignSpaceResult,
  GasModel,
  GliderDesignResult,
  MissionParameters,
  ModelCatalog,
  OptimizationCandidate,
  OptimizationReport
} from "./types";

export const BINARY_SEARCH_STEPS = 28;
const MAX_GLIDER_DESIGNS_FOR_BALLOON_SEARCH = 80;

export function optimizeMission(catalog: ModelCatalog, mission: MissionParameters): OptimizationReport {
  const atmosphere = findById(catalog.atmospheres, mission.atmosphereId);
  const emptyDesignSpace = emptyGliderDesignSpace();

  if (!atmosphere) {
    return {
      best: null,
      candidates: [],
      rejected: [`Atmosphaerenmodell nicht gefunden: ${mission.atmosphereId}`],
      gliderDesignSpace: emptyDesignSpace,
      bestGlider: null
    };
  }

  const gliderDesignSpace = buildGliderDesignSpace(mission, catalog.buildClasses, atmosphere);
  const gliderDesigns = gliderDesignSpace.results
    .filter((design) => design.feasible)
    .sort(gliderSearchSort)
    .slice(0, MAX_GLIDER_DESIGNS_FOR_BALLOON_SEARCH);
  const rejected: string[] = [];
  const candidates: OptimizationCandidate[] = [];

  if (gliderDesigns.length === 0) {
    rejected.push(
      gliderDesignSpace.points
        .slice(0, 6)
        .map((point) => `${point.id}: ${point.dominantIssue}`)
        .join(" | ") || "Kein Gliderdesign erfuellt die aktuellen Constraints."
    );
  }

  const gases = selectByIds(catalog.gases, mission.candidateGasIds);
  const materials = selectByIds(catalog.materials, mission.candidateMaterialIds);
  const balloons = selectByIds(catalog.balloons, mission.candidateBalloonIds);

  for (const gliderDesign of gliderDesigns) {
    for (const balloon of balloons) {
      for (const material of materials) {
        for (const gas of gases) {
          const candidate = optimizeCombination(mission, atmosphere, balloon, material, gas, gliderDesign, rejected);
          if (candidate) {
            candidates.push(candidate);
          }
        }
      }
    }
  }

  candidates.sort((a, b) => a.totalCostEur - b.totalCostEur);
  annotateDesignSpaceCosts(gliderDesignSpace, candidates);

  return {
    best: candidates[0] ?? null,
    candidates,
    rejected,
    gliderDesignSpace,
    bestGlider: gliderDesignSpace.best
  };
}

function optimizeCombination(
  mission: MissionParameters,
  atmosphere: AtmosphereModel,
  balloon: BalloonModel,
  material: BalloonMaterialModel,
  gas: GasModel,
  gliderDesign: GliderDesignResult,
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
  const carriedPayloadKg = massWithRigging(gliderDesign.mass.launchMassKg, mission.riggingMassPct);
  const label = `${balloon.name} / ${material.name} / ${gas.name} / ${gliderDesign.id}`;

  if (maxVolumeM3 <= minVolumeM3) {
    rejected.push(`${label}: Berst- oder Startgrenze laesst keine Fuellung zu.`);
    return null;
  }

  const maxSimulation = simulateFlight({
    mission,
    gas,
    balloon: materializedBalloon,
    glider: gliderDesign,
    carriedPayloadKg,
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
      glider: gliderDesign,
      carriedPayloadKg,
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
    glider: gliderDesign,
    carriedPayloadKg,
    atmosphere,
    launchVolumeM3: high
  });
  const cost = {
    balloonEur: materializedBalloon.costEur,
    gasEur: simulation.gasCostEur,
    gliderEur: gliderDesign.cost.totalEur,
    totalEur: materializedBalloon.costEur + simulation.gasCostEur + gliderDesign.cost.totalEur
  };

  return {
    id: `${balloon.id}:${material.id}:${gas.id}:${gliderDesign.id}`,
    balloonName: balloon.name,
    materialName: material.name,
    gasName: gas.name,
    gliderName: `${gliderDesign.buildClass.name} S=${gliderDesign.design.wingAreaM2.toFixed(2)} AR=${gliderDesign.design.aspectRatio.toFixed(1)}`,
    gliderDesign,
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

function annotateDesignSpaceCosts(space: DesignSpaceResult, candidates: OptimizationCandidate[]): void {
  const bestByGlider = new Map<string, number>();

  for (const candidate of candidates) {
    const current = bestByGlider.get(candidate.gliderDesign.id);
    if (current === undefined || candidate.totalCostEur < current) {
      bestByGlider.set(candidate.gliderDesign.id, candidate.totalCostEur);
    }
  }

  for (const point of space.points) {
    point.totalCostEur = bestByGlider.get(point.id) ?? point.gliderCostEur;
  }
}

function gliderSearchSort(a: GliderDesignResult, b: GliderDesignResult): number {
  return a.cost.totalEur - b.cost.totalEur || a.mass.launchMassKg - b.mass.launchMassKg;
}

function emptyGliderDesignSpace(): DesignSpaceResult {
  return {
    wingAreasM2: [],
    aspectRatios: [],
    points: [],
    results: [],
    best: null,
    feasibleCount: 0
  };
}

function findById<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find((item) => item.id === id);
}

function selectByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const selected = items.filter((item) => ids.includes(item.id));
  return selected.length > 0 ? selected : items;
}
