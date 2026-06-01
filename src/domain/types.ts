export type AtmosphereKind = "isa";

export interface GasModel {
  id: string;
  name: string;
  molarMassKgPerMol: number;
  purity: number;
  costPerM3Eur: number;
  handlingCostEur: number;
  color: string;
}

export interface BalloonMaterialModel {
  id: string;
  name: string;
  massMultiplier: number;
  burstDiameterMultiplier: number;
  costMultiplier: number;
  notes: string;
}

export interface BalloonModel {
  id: string;
  name: string;
  baseMassKg: number;
  baseCostEur: number;
  baseBurstDiameterM: number;
  minLaunchDiameterM: number;
  maxLaunchDiameterM: number;
  ratedPayloadKg: number;
  dragCoefficient: number;
}

export interface AtmosphereModel {
  id: string;
  name: string;
  kind: AtmosphereKind;
  surfaceTemperatureK: number;
  surfacePressurePa: number;
}

export interface ModelCatalog {
  gases: GasModel[];
  materials: BalloonMaterialModel[];
  balloons: BalloonModel[];
  atmospheres: AtmosphereModel[];
}

export interface MissionParameters {
  payloadKg: number;
  targetAltitudeM: number;
  maxDurationMin: number;
  riggingMassKg: number;
  safetyMarginPct: number;
  tailwindMps: number;
  crosswindMps: number;
  atmosphereId: string;
  candidateGasIds: string[];
  candidateMaterialIds: string[];
  candidateBalloonIds: string[];
}

export interface AtmosphereSample {
  altitudeM: number;
  temperatureK: number;
  pressurePa: number;
  densityKgM3: number;
}

export interface MaterializedBalloon {
  id: string;
  name: string;
  massKg: number;
  costEur: number;
  burstDiameterM: number;
  minLaunchDiameterM: number;
  maxLaunchDiameterM: number;
  ratedPayloadKg: number;
  dragCoefficient: number;
  materialName: string;
}

export interface TrajectoryPoint {
  altitudeM: number;
  elapsedSeconds: number;
  ascentRateMps: number;
  balloonDiameterM: number;
  netLiftKg: number;
  downrangeM: number;
  crossrangeM: number;
}

export interface SimulationInput {
  mission: MissionParameters;
  gas: GasModel;
  balloon: MaterializedBalloon;
  atmosphere: AtmosphereModel;
  launchVolumeM3: number;
}

export interface SimulationResult {
  feasible: boolean;
  reasons: string[];
  launchVolumeM3: number;
  launchDiameterM: number;
  gasMassKg: number;
  dryMassKg: number;
  totalLiftMassKg: number;
  freeLiftKg: number;
  launchAscentRateMps: number;
  averageAscentRateMps: number;
  elapsedSeconds: number;
  maxBalloonDiameterM: number;
  burstMarginM: number;
  downrangeDriftM: number;
  crossrangeDriftM: number;
  horizontalDriftM: number;
  horizontalWindMps: number;
  gasCostEur: number;
  trajectory: TrajectoryPoint[];
}

export interface CostBreakdown {
  balloonEur: number;
  gasEur: number;
  totalEur: number;
}

export interface OptimizationCandidate {
  id: string;
  balloonName: string;
  materialName: string;
  gasName: string;
  launchVolumeM3: number;
  totalCostEur: number;
  cost: CostBreakdown;
  simulation: SimulationResult;
}

export interface OptimizationReport {
  best: OptimizationCandidate | null;
  candidates: OptimizationCandidate[];
  rejected: string[];
}
