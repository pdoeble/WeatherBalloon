import { G0, sampleAtmosphere } from "./atmosphere";
import type {
  AtmosphereModel,
  BuildClassModel,
  DesignSpacePoint,
  DesignSpaceResult,
  GliderAerodynamics,
  GliderDesignResult,
  GliderDesignVariables,
  GliderGeometry,
  GliderMassBreakdown,
  GlideTrajectoryPoint,
  MissionParameters
} from "./types";

export const GLIDE_STEPS = 160;
const STALL_SAFETY_FACTOR = 1.2;
const AR_REF = 10;
const TC_REF = 0.12;
const MASS_REF_KG = 10;
const WING_AR_EXPONENT = 0.8;
const WING_THICKNESS_EXPONENT = 0.8;
const WING_LOAD_EXPONENT = 0.3;
const MASS_ITERATIONS_MAX = 40;
const MASS_REL_TOL = 1e-4;
const ACTIVATION_SEARCH_STEPS = 40;
const TRANSITION_DRAG_COEFFICIENT = 0.8;

interface GlideProfileSimulation {
  glideActivationAltitudeM: number;
  transitionSinkRateMps: number;
  transitionSeconds: number;
  transitionDownrangeM: number;
  transitionCrossrangeM: number;
  elapsedSeconds: number;
  airRangeM: number;
  groundRangeM: number;
  lateralDriftM: number;
  maxMach: number;
  minReynolds: number;
  maxDynamicPressurePa: number;
  minTrueAirspeedMps: number;
  maxTrueAirspeedMps: number;
  hardFailures: string[];
  warnings: string[];
  trajectory: GlideTrajectoryPoint[];
}

export function buildGliderDesignSpace(
  mission: MissionParameters,
  buildClasses: BuildClassModel[],
  atmosphere: AtmosphereModel
): DesignSpaceResult {
  const wingAreasM2 = linspace(
    Math.max(0.05, mission.gliderWingAreaMinM2),
    Math.max(mission.gliderWingAreaMinM2, mission.gliderWingAreaMaxM2),
    Math.max(2, Math.round(mission.gliderWingAreaSteps))
  );
  const aspectRatios = linspace(
    Math.max(2, mission.gliderAspectRatioMin),
    Math.max(mission.gliderAspectRatioMin, mission.gliderAspectRatioMax),
    Math.max(2, Math.round(mission.gliderAspectRatioSteps))
  );
  const activeBuildClasses = buildClasses.filter((item) => item.id === mission.gliderBuildClassId);
  const classes = activeBuildClasses.length > 0 ? activeBuildClasses : buildClasses.slice(0, 1);
  const points: DesignSpacePoint[] = [];
  const results: GliderDesignResult[] = [];
  let best: GliderDesignResult | null = null;

  for (const buildClass of classes) {
    for (const wingAreaM2 of wingAreasM2) {
      for (const aspectRatio of aspectRatios) {
        const result = evaluateGliderDesign(
          {
            wingAreaM2,
            aspectRatio,
            taperRatio: mission.gliderTaperRatio,
            thicknessRatio: mission.gliderThicknessRatio,
            buildClassId: buildClass.id
          },
          mission,
          buildClass,
          atmosphere
        );

        results.push(result);
        points.push(designPointFromResult(result));
        if (result.feasible && (!best || result.cost.totalEur < best.cost.totalEur)) {
          best = result;
        }
      }
    }
  }

  return {
    wingAreasM2,
    aspectRatios,
    points,
    results,
    best,
    feasibleCount: points.filter((point) => point.status !== "red").length
  };
}

export function evaluateGliderDesign(
  design: GliderDesignVariables,
  mission: MissionParameters,
  buildClass: BuildClassModel,
  atmosphere: AtmosphereModel
): GliderDesignResult {
  const hardFailures: string[] = [];
  const warnings: string[] = [];
  const geometry = computeGliderGeometry(design);
  const aerodynamics = computeGliderAerodynamics(design, buildClass);
  const mass = computeGliderMass(design, buildClass, mission.payloadKg);
  const cost = computeGliderCost(mass, design, buildClass);
  const releaseAltitudeM = Math.max(mission.targetAltitudeM, mission.glideEndAltitudeM);
  const endAltitudeM = Math.max(0, Math.min(mission.glideEndAltitudeM, releaseAltitudeM));
  const transitionSinkRateMps = computeTransitionSinkRateMps(
    mission,
    buildClass,
    atmosphere,
    geometry,
    mass,
    releaseAltitudeM,
    endAltitudeM
  );

  if (geometry.spanM > mission.gliderSpanMaxM) {
    hardFailures.push(`SPAN_FAIL: b=${geometry.spanM.toFixed(2)} m > ${mission.gliderSpanMaxM.toFixed(2)} m.`);
  }
  if (design.aspectRatio > buildClass.aspectRatioMax) {
    hardFailures.push(`AR_FAIL: AR=${design.aspectRatio.toFixed(1)} > ${buildClass.aspectRatioMax.toFixed(1)}.`);
  }
  if (design.thicknessRatio < buildClass.thicknessRatioMin) {
    hardFailures.push(
      `THICKNESS_FAIL: t/c=${design.thicknessRatio.toFixed(2)} < ${buildClass.thicknessRatioMin.toFixed(2)}.`
    );
  }
  if (aerodynamics.bestLiftCoefficient > buildClass.clMax / STALL_SAFETY_FACTOR) {
    warnings.push("CL_BEST_WARN: CL_best liegt ueber der Stallreserve; Trajektorie nutzt einen schnelleren CL.");
  }

  const profiles = activationAltitudeCandidates(mission, releaseAltitudeM, endAltitudeM).map((glideActivationAltitudeM) =>
    simulateGlideProfile({
      mission,
      atmosphere,
      buildClass,
      geometry,
      aerodynamics,
      mass,
      releaseAltitudeM,
      endAltitudeM,
      glideActivationAltitudeM,
      transitionSinkRateMps
    })
  );
  const selectedProfile = selectBestGlideProfile(profiles);

  hardFailures.push(...selectedProfile.hardFailures);
  warnings.push(...selectedProfile.warnings);

  const status = hardFailures.length > 0 ? "red" : warnings.length > 0 ? "yellow" : "green";
  const dominantIssue = hardFailures[0] ?? warnings[0] ?? "OK";
  const id = `${buildClass.id}:S${design.wingAreaM2.toFixed(3)}:AR${design.aspectRatio.toFixed(3)}`;

  return {
    id,
    feasible: hardFailures.length === 0,
    reasons: unique(hardFailures),
    hardFailures: unique(hardFailures),
    warnings: unique(warnings),
    status,
    dominantIssue,
    buildClass,
    design,
    releaseAltitudeM,
    glideActivationAltitudeM: selectedProfile.glideActivationAltitudeM,
    releaseElapsedSeconds: 0,
    releaseDownrangeM: 0,
    releaseCrossrangeM: 0,
    requiredRangeM: mission.glideRangeRequiredM,
    requiredEndAltitudeM: endAltitudeM,
    descentSeconds: selectedProfile.elapsedSeconds,
    totalElapsedSeconds: selectedProfile.elapsedSeconds,
    airRangeM: selectedProfile.airRangeM,
    groundRangeM: selectedProfile.groundRangeM,
    rangeMarginM: selectedProfile.groundRangeM - mission.glideRangeRequiredM,
    lateralDriftM: selectedProfile.lateralDriftM,
    maxMach: selectedProfile.maxMach,
    minReynolds: selectedProfile.minReynolds,
    maxDynamicPressurePa: selectedProfile.maxDynamicPressurePa,
    minTrueAirspeedMps: selectedProfile.minTrueAirspeedMps,
    maxTrueAirspeedMps: selectedProfile.maxTrueAirspeedMps,
    geometry,
    aerodynamics,
    mass,
    cost,
    transitionSinkRateMps: selectedProfile.transitionSinkRateMps,
    transitionSeconds: selectedProfile.transitionSeconds,
    transitionDownrangeM: selectedProfile.transitionDownrangeM,
    transitionCrossrangeM: selectedProfile.transitionCrossrangeM,
    trajectory: selectedProfile.trajectory
  };
}

function simulateGlideProfile({
  mission,
  atmosphere,
  buildClass,
  geometry,
  aerodynamics,
  mass,
  releaseAltitudeM,
  endAltitudeM,
  glideActivationAltitudeM,
  transitionSinkRateMps
}: {
  mission: MissionParameters;
  atmosphere: AtmosphereModel;
  buildClass: BuildClassModel;
  geometry: GliderGeometry;
  aerodynamics: GliderAerodynamics;
  mass: GliderMassBreakdown;
  releaseAltitudeM: number;
  endAltitudeM: number;
  glideActivationAltitudeM: number;
  transitionSinkRateMps: number;
}): GlideProfileSimulation {
  const hardFailures: string[] = [];
  const warnings: string[] = [];
  const trajectory: GlideTrajectoryPoint[] = [];
  const glideStartAltitudeM = Math.max(endAltitudeM, Math.min(releaseAltitudeM, glideActivationAltitudeM));
  const transitionAltitudeM = Math.max(0, releaseAltitudeM - glideStartAltitudeM);
  const transitionSeconds = transitionAltitudeM > 0 ? transitionAltitudeM / Math.max(0.1, transitionSinkRateMps) : 0;
  const transitionDownrangeM = transitionSeconds * mission.tailwindMps;
  const transitionCrossrangeM = transitionSeconds * mission.crosswindMps;
  const totalDescentM = Math.max(1, glideStartAltitudeM - endAltitudeM);
  const dh = totalDescentM / GLIDE_STEPS;
  const weightN = mass.launchMassKg * G0;

  let elapsedSeconds = transitionSeconds;
  let airRangeM = 0;
  let groundRangeM = transitionDownrangeM;
  let lateralDriftM = transitionCrossrangeM;
  let maxMach = 0;
  let minReynolds = Number.POSITIVE_INFINITY;
  let maxDynamicPressurePa = 0;
  let minTrueAirspeedMps = Number.POSITIVE_INFINITY;
  let maxTrueAirspeedMps = 0;

  if (transitionSeconds > 0) {
    const startSample = sampleAtmosphere(atmosphere, releaseAltitudeM);
    const endSample = sampleAtmosphere(atmosphere, glideStartAltitudeM);
    const startMetrics = transitionMetrics(startSample, geometry, transitionSinkRateMps);
    const endMetrics = transitionMetrics(endSample, geometry, transitionSinkRateMps);

    maxMach = Math.max(maxMach, startMetrics.mach, endMetrics.mach);
    minReynolds = Math.min(minReynolds, startMetrics.reynolds, endMetrics.reynolds);
    maxDynamicPressurePa = Math.max(maxDynamicPressurePa, startMetrics.dynamicPressurePa, endMetrics.dynamicPressurePa);
    minTrueAirspeedMps = Math.min(minTrueAirspeedMps, transitionSinkRateMps);
    maxTrueAirspeedMps = Math.max(maxTrueAirspeedMps, transitionSinkRateMps);

    trajectory.push({
      altitudeM: releaseAltitudeM,
      elapsedSeconds: 0,
      segmentSeconds: 0,
      phase: "transition",
      trueAirspeedMps: transitionSinkRateMps,
      groundSpeedMps: mission.tailwindMps,
      mach: startMetrics.mach,
      reynolds: startMetrics.reynolds,
      dynamicPressurePa: startMetrics.dynamicPressurePa,
      liftCoefficient: 0,
      dragCoefficient: 0,
      glideRatio: 0,
      airRangeM: 0,
      groundRangeM: 0,
      lateralDriftM: 0
    });
    trajectory.push({
      altitudeM: glideStartAltitudeM,
      elapsedSeconds: transitionSeconds,
      segmentSeconds: transitionSeconds,
      phase: "transition",
      trueAirspeedMps: transitionSinkRateMps,
      groundSpeedMps: mission.tailwindMps,
      mach: endMetrics.mach,
      reynolds: endMetrics.reynolds,
      dynamicPressurePa: endMetrics.dynamicPressurePa,
      liftCoefficient: 0,
      dragCoefficient: 0,
      glideRatio: 0,
      airRangeM: 0,
      groundRangeM,
      lateralDriftM
    });
  }

  for (let step = 0; step <= GLIDE_STEPS; step += 1) {
    const altitudeM = Math.max(endAltitudeM, glideStartAltitudeM - dh * step);
    const sample = sampleAtmosphere(atmosphere, altitudeM);
    const clForVMax =
      mission.vAirMaxMps > 0
        ? (2 * weightN) / (sample.densityKgM3 * geometry.wingAreaM2 * mission.vAirMaxMps ** 2)
        : 0;
    const clForVMin =
      mission.vAirMinMps > 0
        ? (2 * weightN) / (sample.densityKgM3 * geometry.wingAreaM2 * mission.vAirMinMps ** 2)
        : Number.POSITIVE_INFINITY;
    const clLower = Math.max(0.05, clForVMax);
    const clUpper = Math.min(buildClass.clMax / STALL_SAFETY_FACTOR, clForVMin);
    const liftCoefficient = clamp(aerodynamics.bestLiftCoefficient, clLower, Math.max(clLower, clUpper));

    if (clLower > clUpper) {
      addUnique(
        hardFailures,
        `LOCAL_CL_FAIL: kein zulaessiger CL bei h=${(altitudeM / 1000).toFixed(1)} km fuer TAS/CLmax.`
      );
    }

    const trueAirspeedMps = Math.sqrt(
      (2 * weightN) / (sample.densityKgM3 * geometry.wingAreaM2 * liftCoefficient)
    );
    const mach = trueAirspeedMps / sample.speedOfSoundMps;
    const reynolds =
      (sample.densityKgM3 * trueAirspeedMps * geometry.meanChordM) / sample.dynamicViscosityPaS;
    const dynamicPressurePa = 0.5 * sample.densityKgM3 * trueAirspeedMps ** 2;
    const dragCoefficient = buildClass.cd0 + aerodynamics.inducedDragFactor * liftCoefficient ** 2;
    const glideRatio = liftCoefficient / dragCoefficient;
    const verticalSpeedMps = trueAirspeedMps / Math.sqrt(1 + glideRatio ** 2);
    const horizontalAirSpeedMps = trueAirspeedMps * (glideRatio / Math.sqrt(1 + glideRatio ** 2));
    const segmentSeconds = step === 0 ? 0 : dh / verticalSpeedMps;

    if (step > 0) {
      elapsedSeconds += segmentSeconds;
      airRangeM += horizontalAirSpeedMps * segmentSeconds;
      groundRangeM += (horizontalAirSpeedMps + mission.tailwindMps) * segmentSeconds;
      lateralDriftM += mission.crosswindMps * segmentSeconds;
    }

    maxMach = Math.max(maxMach, mach);
    minReynolds = Math.min(minReynolds, reynolds);
    maxDynamicPressurePa = Math.max(maxDynamicPressurePa, dynamicPressurePa);
    minTrueAirspeedMps = Math.min(minTrueAirspeedMps, trueAirspeedMps);
    maxTrueAirspeedMps = Math.max(maxTrueAirspeedMps, trueAirspeedMps);

    trajectory.push({
      altitudeM,
      elapsedSeconds,
      segmentSeconds,
      phase: "glide",
      trueAirspeedMps,
      groundSpeedMps: horizontalAirSpeedMps + mission.tailwindMps,
      mach,
      reynolds,
      dynamicPressurePa,
      liftCoefficient,
      dragCoefficient,
      glideRatio,
      airRangeM,
      groundRangeM,
      lateralDriftM
    });
  }

  if (groundRangeM < mission.glideRangeRequiredM) {
    hardFailures.push("RANGE_FAIL: geforderte Gleitreichweite wird nicht erreicht.");
  }
  if (mission.deliveryTimeMaxMin > 0 && elapsedSeconds > mission.deliveryTimeMaxMin * 60) {
    hardFailures.push("TIME_FAIL: Gesamtzeitlimit des Gliderprofils wird ueberschritten.");
  }
  if (maxMach > buildClass.machLimit) {
    hardFailures.push(`MACH_FAIL: M=${maxMach.toFixed(2)} > ${buildClass.machLimit.toFixed(2)}.`);
  }
  if (maxDynamicPressurePa > buildClass.maxDynamicPressurePa) {
    hardFailures.push(
      `Q_FAIL: q=${maxDynamicPressurePa.toFixed(0)} Pa > ${buildClass.maxDynamicPressurePa.toFixed(0)} Pa.`
    );
  }
  if (minTrueAirspeedMps < mission.vAirMinMps) {
    hardFailures.push("SPEED_MIN_FAIL: TAS faellt unter Mindestgeschwindigkeit.");
  }
  if (maxTrueAirspeedMps > mission.vAirMaxMps) {
    hardFailures.push("SPEED_MAX_FAIL: TAS ueberschreitet Maximalgeschwindigkeit.");
  }
  if (minReynolds < buildClass.minReynolds) {
    warnings.push("RE_OUT_OF_RANGE: Reynolds-Zahl liegt in Teilen der Bahn unter der Modellgrenze.");
  }
  if (maxMach > 0.45 && maxMach <= buildClass.machLimit) {
    warnings.push("MACH_MARGIN_WARN: Machzahl liegt im Bereich mit relevanten Kompressibilitaetseffekten.");
  }

  return {
    glideActivationAltitudeM: glideStartAltitudeM,
    transitionSinkRateMps,
    transitionSeconds,
    transitionDownrangeM,
    transitionCrossrangeM,
    elapsedSeconds,
    airRangeM,
    groundRangeM,
    lateralDriftM,
    maxMach,
    minReynolds,
    maxDynamicPressurePa,
    minTrueAirspeedMps,
    maxTrueAirspeedMps,
    hardFailures: unique(hardFailures),
    warnings: unique(warnings),
    trajectory
  };
}

function selectBestGlideProfile(profiles: GlideProfileSimulation[]): GlideProfileSimulation {
  const feasible = profiles.filter((profile) => profile.hardFailures.length === 0);
  const candidates = feasible.length > 0 ? feasible : profiles;

  return [...candidates].sort((a, b) => {
    if (a.hardFailures.length !== b.hardFailures.length) {
      return a.hardFailures.length - b.hardFailures.length;
    }
    if (a.hardFailures.length > 0 && Math.abs(a.groundRangeM - b.groundRangeM) > 1e-6) {
      return b.groundRangeM - a.groundRangeM;
    }
    return a.elapsedSeconds - b.elapsedSeconds || a.glideActivationAltitudeM - b.glideActivationAltitudeM;
  })[0];
}

function activationAltitudeCandidates(
  mission: MissionParameters,
  releaseAltitudeM: number,
  endAltitudeM: number
): number[] {
  if (mission.missionMode === "immediate_glide") {
    return [releaseAltitudeM];
  }

  return linspace(endAltitudeM, releaseAltitudeM, ACTIVATION_SEARCH_STEPS);
}

function computeTransitionSinkRateMps(
  mission: MissionParameters,
  buildClass: BuildClassModel,
  atmosphere: AtmosphereModel,
  geometry: GliderGeometry,
  mass: GliderMassBreakdown,
  releaseAltitudeM: number,
  endAltitudeM: number
): number {
  if (mission.missionMode === "immediate_glide") {
    return 0;
  }

  const sampleAltitudeM = (releaseAltitudeM + endAltitudeM) / 2;
  const sample = sampleAtmosphere(atmosphere, sampleAltitudeM);
  const terminalSinkRateMps = Math.sqrt(
    (2 * mass.launchMassKg * G0) /
      (Math.max(sample.densityKgM3, 1e-9) * geometry.wingAreaM2 * TRANSITION_DRAG_COEFFICIENT)
  );
  const tasLimit = mission.vAirMaxMps > 0 ? mission.vAirMaxMps : Number.POSITIVE_INFINITY;
  const machLimit = buildClass.machLimit * sample.speedOfSoundMps;
  const qLimit = Math.sqrt((2 * buildClass.maxDynamicPressurePa) / Math.max(sample.densityKgM3, 1e-9));
  const upperLimit = Math.min(tasLimit, machLimit, qLimit);
  const lowerLimit = Math.max(5, mission.vAirMinMps);

  if (upperLimit < lowerLimit) {
    return upperLimit;
  }

  return clamp(terminalSinkRateMps, lowerLimit, upperLimit);
}

function transitionMetrics(
  sample: ReturnType<typeof sampleAtmosphere>,
  geometry: GliderGeometry,
  transitionSinkRateMps: number
): { mach: number; reynolds: number; dynamicPressurePa: number } {
  return {
    mach: transitionSinkRateMps / sample.speedOfSoundMps,
    reynolds: (sample.densityKgM3 * transitionSinkRateMps * geometry.meanChordM) / sample.dynamicViscosityPaS,
    dynamicPressurePa: 0.5 * sample.densityKgM3 * transitionSinkRateMps ** 2
  };
}

export function computeGliderGeometry(design: GliderDesignVariables): GliderGeometry {
  const spanM = Math.sqrt(design.aspectRatio * design.wingAreaM2);
  const meanChordM = design.wingAreaM2 / spanM;
  const rootChordM = (2 * design.wingAreaM2) / (spanM * (1 + design.taperRatio));
  const tipChordM = design.taperRatio * rootChordM;
  const meanAerodynamicChordM =
    (2 / 3) * rootChordM * ((1 + design.taperRatio + design.taperRatio ** 2) / (1 + design.taperRatio));

  return {
    wingAreaM2: design.wingAreaM2,
    aspectRatio: design.aspectRatio,
    spanM,
    meanChordM,
    taperRatio: design.taperRatio,
    rootChordM,
    tipChordM,
    meanAerodynamicChordM,
    thicknessRatio: design.thicknessRatio
  };
}

export function computeGliderAerodynamics(
  design: GliderDesignVariables,
  buildClass: BuildClassModel
): GliderAerodynamics {
  const inducedDragFactor = 1 / (Math.PI * buildClass.oswaldEfficiency * design.aspectRatio);
  const bestLiftCoefficient = Math.sqrt(buildClass.cd0 / inducedDragFactor);
  const bestGlideRatio = 1 / (2 * Math.sqrt(buildClass.cd0 * inducedDragFactor));

  return {
    inducedDragFactor,
    bestLiftCoefficient,
    bestGlideRatio
  };
}

function computeGliderMass(
  design: GliderDesignVariables,
  buildClass: BuildClassModel,
  payloadKg: number
): GliderMassBreakdown {
  let launchMassKg = Math.max(payloadKg * 1.6, payloadKg + buildClass.sigmaWingRefKgM2 * design.wingAreaM2);
  let components = componentMasses(design, buildClass, payloadKg, launchMassKg);
  let iterations = 0;

  for (let index = 0; index < MASS_ITERATIONS_MAX; index += 1) {
    iterations = index + 1;
    const nextLaunchMassKg =
      payloadKg +
      components.wingMassKg +
      components.tailMassKg +
      components.fuselageMassKg +
      components.avionicsMassKg +
      components.actuatorsMassKg +
      components.marginMassKg;
    const relError = Math.abs(nextLaunchMassKg - launchMassKg) / Math.max(launchMassKg, 1);
    launchMassKg = 0.5 * launchMassKg + 0.5 * nextLaunchMassKg;
    components = componentMasses(design, buildClass, payloadKg, launchMassKg);
    if (relError < MASS_REL_TOL) {
      break;
    }
  }

  const emptyMassKg =
    components.wingMassKg +
    components.tailMassKg +
    components.fuselageMassKg +
    components.avionicsMassKg +
    components.actuatorsMassKg +
    components.marginMassKg;

  return {
    ...components,
    emptyMassKg,
    payloadKg,
    launchMassKg: emptyMassKg + payloadKg,
    payloadFraction: payloadKg / Math.max(emptyMassKg + payloadKg, 1e-9),
    iterations
  };
}

function componentMasses(
  design: GliderDesignVariables,
  buildClass: BuildClassModel,
  payloadKg: number,
  launchMassKg: number
): Omit<GliderMassBreakdown, "emptyMassKg" | "payloadKg" | "launchMassKg" | "payloadFraction" | "iterations"> {
  const wingMassKg =
    buildClass.sigmaWingRefKgM2 *
    design.wingAreaM2 *
    (design.aspectRatio / AR_REF) ** WING_AR_EXPONENT *
    (TC_REF / Math.max(0.04, design.thicknessRatio)) ** WING_THICKNESS_EXPONENT *
    (launchMassKg / MASS_REF_KG) ** WING_LOAD_EXPONENT;
  const tailMassKg = 0.18 * wingMassKg;
  const fuselageMassKg = Math.max(0.18, 0.2 * payloadKg + 0.05 * launchMassKg);
  const avionicsMassKg = 0.22 + 0.04 * payloadKg;
  const actuatorsMassKg = 0.12 + 0.06 * design.wingAreaM2;
  const marginMassKg = 0.1 * (wingMassKg + tailMassKg + fuselageMassKg + avionicsMassKg + actuatorsMassKg);

  return {
    wingMassKg,
    tailMassKg,
    fuselageMassKg,
    avionicsMassKg,
    actuatorsMassKg,
    marginMassKg
  };
}

function computeGliderCost(
  mass: GliderMassBreakdown,
  design: GliderDesignVariables,
  buildClass: BuildClassModel
): { fixedEur: number; massEur: number; areaEur: number; totalEur: number } {
  const fixedEur = buildClass.fixedCostEur;
  const massEur = mass.launchMassKg * buildClass.costPerKgEur;
  const areaEur = design.wingAreaM2 * buildClass.costPerM2Eur;

  return {
    fixedEur,
    massEur,
    areaEur,
    totalEur: fixedEur + massEur + areaEur
  };
}

function designPointFromResult(result: GliderDesignResult): DesignSpacePoint {
  return {
    id: result.id,
    wingAreaM2: result.design.wingAreaM2,
    aspectRatio: result.design.aspectRatio,
    spanM: result.geometry.spanM,
    meanChordM: result.geometry.meanChordM,
    bestGlideRatio: result.aerodynamics.bestGlideRatio,
    glideActivationAltitudeM: result.glideActivationAltitudeM,
    groundRangeM: result.groundRangeM,
    flightTimeSeconds: result.descentSeconds,
    maxMach: result.maxMach,
    minReynolds: result.minReynolds,
    maxDynamicPressurePa: result.maxDynamicPressurePa,
    status: result.status === "gray" ? "red" : result.status,
    dominantIssue: result.dominantIssue,
    buildClassId: result.buildClass.id,
    gliderCostEur: result.cost.totalEur,
    totalCostEur: result.cost.totalEur,
    payloadFraction: result.mass.payloadFraction
  };
}

function linspace(min: number, max: number, count: number): number[] {
  if (count <= 1) {
    return [min];
  }
  return Array.from({ length: count }, (_, index) => min + ((max - min) * index) / (count - 1));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function addUnique(values: string[], value: string): void {
  if (!values.includes(value)) {
    values.push(value);
  }
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}
