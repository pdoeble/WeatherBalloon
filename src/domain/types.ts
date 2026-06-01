export type AtmosphereKind = "isa";

export type GasCategory = "direct-public-price" | "derived-mixture";
export type CostModelType = "linear-fit" | "component-blend";
export type RiskLevel = "low" | "medium" | "high";
export type GasCostConfidence = "high" | "medium-high" | "medium" | "low" | "engineering-estimate";

export interface GasComponent {
  gas: "He" | "H2" | "air" | "inert";
  volumeFraction: number;
  molarMassKgPerMol: number;
}

export interface PriceSample {
  id: string;
  supplier: string;
  sourceId: string;
  productName: string;
  cylinderSizeL: number;
  fillPressureBar: number;
  volumeM3: number;
  priceEurInclVat: number;
  priceIncludesCylinder: boolean;
  priceIncludesReturnPickup?: boolean;
  notes?: string;
}

export interface LinearCostModel {
  modelType: "linear-fit";
  handlingCostEur: number;
  costPerM3Eur: number;
  validQuantityRangeM3: [number, number];
  meanAbsFitErrorPercent?: number;
  confidence: Exclude<GasCostConfidence, "engineering-estimate">;
}

export interface ComponentBlendCostModel {
  modelType: "component-blend";
  baseGasIds: string[];
  mixingSurchargePerM3Eur: number;
  handlingCostEur: number;
  costPerM3Eur: number;
  validQuantityRangeM3: [number, number];
  confidence: "engineering-estimate";
}

export type GasCostModel = LinearCostModel | ComponentBlendCostModel;

export interface GasModel {
  id: string;
  name: string;
  molarMassKgPerMol: number;
  purity: number;
  costPerM3Eur: number;
  handlingCostEur: number;
  color: string;
  category?: GasCategory;
  components?: GasComponent[];
  purityDisplay?: string;
  netLiftKgPerM3AtStd?: number;
  costModel?: GasCostModel;
  priceSamples?: PriceSample[];
  safety?: {
    riskLevel: RiskLevel;
    flammable: boolean;
    inertAsphyxiant: boolean;
    warningShort: string;
    warningLong: string;
  };
  ui?: {
    color: string;
    defaultVisible: boolean;
    recommendedForOptimizer: boolean;
    badge?: string;
  };
  sourceIds?: string[];
}

export interface BalloonMaterialModel {
  id: string;
  name: string;
  massMultiplier: number;
  burstDiameterMultiplier: number;
  costMultiplier: number;
  notes: string;
}

export type BalloonSourceKind = "shop" | "standard" | "market-estimate";
export type BalloonConfidence = "direct" | "estimated" | "extrapolated";
export type BalloonCostModel =
  | {
      modelType: "fixed-offer";
      fixedCostEur: number;
      sourceId?: string;
    }
  | {
      modelType: "mass-fit";
      fitId: string;
      marketKey: string;
      sourceId?: string;
    };

export interface BalloonModel {
  id: string;
  name: string;
  baseMassKg: number;
  baseCostEur: number;
  costModel?: BalloonCostModel;
  baseBurstDiameterM: number;
  minLaunchDiameterM: number;
  maxLaunchDiameterM: number;
  ratedPayloadKg: number;
  dragCoefficient: number;
  manufacturer?: string;
  sourceKind?: BalloonSourceKind;
  sourceUrl?: string;
  sourceLabel?: string;
  costSourceLabel?: string;
  costMethod?: string;
  confidence?: BalloonConfidence;
  isoStandard?: string;
  isoType?: "type-1" | "type-2";
  isoSizeG?: number;
  isoBurstDiameterMinM?: number;
  isoInflatableInspectionDiameterMinM?: number;
  nominalLaunchVolumeM3?: number;
  averageBurstAltitudeM?: number;
  sourceNotes?: string;
}

export interface GliderModel {
  id: string;
  name: string;
  massKg: number;
  costEur: number;
  wingAreaM2: number;
  aspectRatio: number;
  taperRatio: number;
  thicknessRatio: number;
  cd0: number;
  oswaldEfficiency: number;
  clMax: number;
  minReynolds: number;
  machLimit: number;
  spanMaxM: number;
  buildClass: string;
  maxPayloadKg: number;
  color: string;
  notes: string;
}

export type MissionMode = "immediate_glide" | "delayed_glide";

export type GliderHeatmapMetric =
  | "feasibility"
  | "totalCost"
  | "gliderCost"
  | "range"
  | "time"
  | "mach"
  | "reynolds";

export interface BuildClassModel {
  id: string;
  name: string;
  structure: string;
  aspectRatioMax: number;
  thicknessRatioMin: number;
  oswaldEfficiency: number;
  cd0: number;
  clMax: number;
  sigmaWingRefKgM2: number;
  fixedCostEur: number;
  costPerKgEur: number;
  costPerM2Eur: number;
  machLimit: number;
  minReynolds: number;
  maxDynamicPressurePa: number;
  color: string;
  notes: string;
}

export interface AtmosphereModel {
  id: string;
  name: string;
  kind: AtmosphereKind;
  surfaceTemperatureK: number;
  surfacePressurePa: number;
}

export interface ModelCatalog {
  metadata?: CatalogMetadata;
  gases: GasModel[];
  materials: BalloonMaterialModel[];
  balloons: BalloonModel[];
  gliders: GliderModel[];
  buildClasses: BuildClassModel[];
  atmospheres: AtmosphereModel[];
}

export interface CatalogMetadata {
  currency: string;
  priceBasisDate: string;
  usdToEurRate?: number;
  notes: string;
  sources: CatalogSource[];
}

export interface CatalogSource {
  id: string;
  label: string;
  url: string;
  accessed: string;
  notes: string;
}

export interface MissionParameters {
  selectedPayloadId?: string;
  payloadKg: number;
  targetAltitudeM: number;
  maxDurationMin: number;
  riggingMassPct: number;
  safetyMarginPct: number;
  tailwindMps: number;
  crosswindMps: number;
  glideRangeRequiredM: number;
  glideEndAltitudeM: number;
  missionMode: MissionMode;
  glideActivationAltitudeM: number;
  transitionSinkRateMps: number;
  deliveryTimeMaxMin: number;
  vAirMinMps: number;
  vAirMaxMps: number;
  gliderWingAreaMinM2: number;
  gliderWingAreaMaxM2: number;
  gliderWingAreaSteps: number;
  gliderAspectRatioMin: number;
  gliderAspectRatioMax: number;
  gliderAspectRatioSteps: number;
  gliderBuildClassId: string;
  gliderSpanMaxM: number;
  gliderThicknessRatio: number;
  gliderTaperRatio: number;
  gliderHeatmapMetric: GliderHeatmapMetric;
  atmosphereId: string;
  candidateGasIds: string[];
  candidateMaterialIds: string[];
  candidateBalloonIds: string[];
  candidateGliderIds: string[];
}

export interface AtmosphereSample {
  altitudeM: number;
  temperatureK: number;
  pressurePa: number;
  densityKgM3: number;
  speedOfSoundMps: number;
  dynamicViscosityPaS: number;
  kinematicViscosityM2S: number;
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

export interface GlideTrajectoryPoint {
  altitudeM: number;
  elapsedSeconds: number;
  segmentSeconds: number;
  phase: "transition" | "glide";
  trueAirspeedMps: number;
  groundSpeedMps: number;
  mach: number;
  reynolds: number;
  dynamicPressurePa: number;
  liftCoefficient: number;
  dragCoefficient: number;
  glideRatio: number;
  airRangeM: number;
  groundRangeM: number;
  lateralDriftM: number;
}

export interface GliderGeometry {
  wingAreaM2: number;
  aspectRatio: number;
  spanM: number;
  meanChordM: number;
  taperRatio: number;
  rootChordM: number;
  tipChordM: number;
  meanAerodynamicChordM: number;
  thicknessRatio: number;
}

export interface GliderAerodynamics {
  inducedDragFactor: number;
  bestLiftCoefficient: number;
  bestGlideRatio: number;
}

export interface GliderMassBreakdown {
  wingMassKg: number;
  tailMassKg: number;
  fuselageMassKg: number;
  avionicsMassKg: number;
  actuatorsMassKg: number;
  marginMassKg: number;
  emptyMassKg: number;
  payloadKg: number;
  launchMassKg: number;
  payloadFraction: number;
  iterations: number;
}

export interface DesignSpacePoint {
  id: string;
  wingAreaM2: number;
  aspectRatio: number;
  spanM: number;
  meanChordM: number;
  bestGlideRatio: number;
  glideActivationAltitudeM: number;
  groundRangeM: number;
  flightTimeSeconds: number;
  maxMach: number;
  minReynolds: number;
  maxDynamicPressurePa: number;
  status: "green" | "yellow" | "red";
  dominantIssue: string;
  buildClassId?: string;
  totalCostEur?: number;
  gliderCostEur?: number;
  payloadFraction?: number;
}

export interface DesignSpaceResult {
  wingAreasM2: number[];
  aspectRatios: number[];
  points: DesignSpacePoint[];
  results: GliderDesignResult[];
  best: GliderDesignResult | null;
  feasibleCount: number;
}

export interface ReleasePoint {
  altitudeM: number;
  elapsedSeconds: number;
  downrangeM: number;
  crossrangeM: number;
}

export interface SimulationInput {
  mission: MissionParameters;
  gas: GasModel;
  balloon: MaterializedBalloon;
  glider?: GliderDesignResult;
  carriedPayloadKg?: number;
  atmosphere: AtmosphereModel;
  launchVolumeM3: number;
}

export interface GliderCostBreakdown {
  fixedEur: number;
  massEur: number;
  areaEur: number;
  totalEur: number;
}

export interface GliderDesignVariables {
  wingAreaM2: number;
  aspectRatio: number;
  taperRatio: number;
  thicknessRatio: number;
  buildClassId: string;
}

export interface GliderDesignResult {
  id: string;
  feasible: boolean;
  reasons: string[];
  hardFailures: string[];
  warnings: string[];
  status: "green" | "yellow" | "red" | "gray";
  dominantIssue: string;
  buildClass: BuildClassModel;
  design: GliderDesignVariables;
  releaseAltitudeM: number;
  glideActivationAltitudeM: number;
  releaseElapsedSeconds: number;
  releaseDownrangeM: number;
  releaseCrossrangeM: number;
  requiredRangeM: number;
  requiredEndAltitudeM: number;
  descentSeconds: number;
  totalElapsedSeconds: number;
  airRangeM: number;
  groundRangeM: number;
  rangeMarginM: number;
  lateralDriftM: number;
  maxMach: number;
  minReynolds: number;
  maxDynamicPressurePa: number;
  minTrueAirspeedMps: number;
  maxTrueAirspeedMps: number;
  geometry: GliderGeometry;
  aerodynamics: GliderAerodynamics;
  mass: GliderMassBreakdown;
  cost: GliderCostBreakdown;
  transitionSinkRateMps: number;
  transitionSeconds: number;
  transitionDownrangeM: number;
  transitionCrossrangeM: number;
  trajectory: GlideTrajectoryPoint[];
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
  carriedPayloadKg: number;
  glider?: GliderDesignResult;
  gasCostEur: number;
  gasPackageCostEur: number | null;
  gasPackageCostSampleId?: string;
  gasPackageCount?: number;
  gasCostWarnings: string[];
  trajectory: TrajectoryPoint[];
}

export interface CostBreakdown {
  balloonEur: number;
  gasEur: number;
  gliderEur?: number;
  totalEur: number;
}

export interface OptimizationCandidate {
  id: string;
  balloonName: string;
  materialName: string;
  gasName: string;
  gliderName?: string;
  gliderDesign: GliderDesignResult;
  launchVolumeM3: number;
  totalCostEur: number;
  cost: CostBreakdown;
  simulation: SimulationResult;
}

export interface OptimizationReport {
  best: OptimizationCandidate | null;
  candidates: OptimizationCandidate[];
  rejected: string[];
  gliderDesignSpace: DesignSpaceResult;
  bestGlider: GliderDesignResult | null;
}
