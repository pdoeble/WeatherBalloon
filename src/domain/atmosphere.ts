import type { AtmosphereModel, AtmosphereSample } from "./types";

export const G0 = 9.80665;
export const STANDARD_PRESSURE_PA = 101325;
export const STANDARD_TEMPERATURE_K = 288.15;
export const MOLAR_MASS_AIR_KG_PER_MOL = 0.0289652;
export const R_UNIVERSAL = 8.314462618;
export const R_AIR = 287.05287;
export const GAMMA_AIR = 1.4;
const SUTHERLAND_MU0 = 1.716e-5;
const SUTHERLAND_T0_K = 273.15;
const SUTHERLAND_S_K = 110.4;

export interface AtmosphereLayer {
  topM: number;
  lapseRateKPerM: number;
}

export const ISA_LAYERS: readonly AtmosphereLayer[] = [
  { topM: 11_000, lapseRateKPerM: -0.0065 },
  { topM: 20_000, lapseRateKPerM: 0 },
  { topM: 32_000, lapseRateKPerM: 0.001 },
  { topM: 47_000, lapseRateKPerM: 0.0028 }
];

export function sampleAtmosphere(model: AtmosphereModel, altitudeM: number): AtmosphereSample {
  if (model.kind !== "isa") {
    throw new Error(`Unsupported atmosphere kind: ${model.kind}`);
  }

  const clampedAltitude = Math.max(0, altitudeM);
  let baseAltitudeM = 0;
  let baseTemperatureK = model.surfaceTemperatureK;
  let basePressurePa = model.surfacePressurePa;

  for (const layer of ISA_LAYERS) {
    const layerTopM = layer.topM;
    const targetM = Math.min(clampedAltitude, layerTopM);
    const deltaM = targetM - baseAltitudeM;

    if (deltaM >= 0 && clampedAltitude <= layerTopM) {
      return evaluateLayer(
        clampedAltitude,
        baseAltitudeM,
        baseTemperatureK,
        basePressurePa,
        layer.lapseRateKPerM
      );
    }

    const top = evaluateLayer(
      layerTopM,
      baseAltitudeM,
      baseTemperatureK,
      basePressurePa,
      layer.lapseRateKPerM
    );
    baseAltitudeM = layerTopM;
    baseTemperatureK = top.temperatureK;
    basePressurePa = top.pressurePa;
  }

  return evaluateLayer(
    clampedAltitude,
    baseAltitudeM,
    baseTemperatureK,
    basePressurePa,
    ISA_LAYERS[ISA_LAYERS.length - 1].lapseRateKPerM
  );
}

function evaluateLayer(
  altitudeM: number,
  baseAltitudeM: number,
  baseTemperatureK: number,
  basePressurePa: number,
  lapseRateKPerM: number
): AtmosphereSample {
  const deltaM = altitudeM - baseAltitudeM;
  const temperatureK = baseTemperatureK + lapseRateKPerM * deltaM;
  const pressurePa =
    Math.abs(lapseRateKPerM) < 1e-10
      ? basePressurePa *
        Math.exp((-G0 * MOLAR_MASS_AIR_KG_PER_MOL * deltaM) / (R_UNIVERSAL * baseTemperatureK))
      : basePressurePa *
        Math.pow(
          temperatureK / baseTemperatureK,
          (-G0 * MOLAR_MASS_AIR_KG_PER_MOL) / (R_UNIVERSAL * lapseRateKPerM)
        );
  const densityKgM3 = (pressurePa * MOLAR_MASS_AIR_KG_PER_MOL) / (R_UNIVERSAL * temperatureK);
  const speedOfSoundMps = Math.sqrt(GAMMA_AIR * R_AIR * temperatureK);
  const dynamicViscosityPaS =
    SUTHERLAND_MU0 *
    Math.pow(temperatureK / SUTHERLAND_T0_K, 1.5) *
    ((SUTHERLAND_T0_K + SUTHERLAND_S_K) / (temperatureK + SUTHERLAND_S_K));

  return {
    altitudeM,
    temperatureK,
    pressurePa,
    densityKgM3,
    speedOfSoundMps,
    dynamicViscosityPaS,
    kinematicViscosityM2S: dynamicViscosityPaS / densityKgM3
  };
}
