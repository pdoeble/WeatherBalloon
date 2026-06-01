import type { MissionParameters, ModelCatalog } from "../domain/types";

export const defaultCatalog: ModelCatalog = {
  gases: [
    {
      id: "helium-50",
      name: "Helium 50",
      molarMassKgPerMol: 0.0040026,
      purity: 0.99,
      costPerM3Eur: 48,
      handlingCostEur: 25,
      color: "#2563eb"
    },
    {
      id: "hydrogen-50",
      name: "Wasserstoff 50",
      molarMassKgPerMol: 0.0020159,
      purity: 0.98,
      costPerM3Eur: 18,
      handlingCostEur: 55,
      color: "#dc2626"
    },
    {
      id: "forming-gas",
      name: "Formiergas H2/N2",
      molarMassKgPerMol: 0.0065,
      purity: 0.85,
      costPerM3Eur: 12,
      handlingCostEur: 40,
      color: "#0891b2"
    }
  ],
  materials: [
    {
      id: "latex-standard",
      name: "Latex Standard",
      massMultiplier: 1,
      burstDiameterMultiplier: 1,
      costMultiplier: 1,
      notes: "Referenzmaterial fuer typische Wetterballons."
    },
    {
      id: "latex-light",
      name: "Latex Leicht",
      massMultiplier: 0.82,
      burstDiameterMultiplier: 0.92,
      costMultiplier: 1.12,
      notes: "Geringere Masse, aber weniger Berstreserve."
    },
    {
      id: "latex-premium",
      name: "Latex Premium",
      massMultiplier: 1.08,
      burstDiameterMultiplier: 1.16,
      costMultiplier: 1.35,
      notes: "Hoehere Berstreserve mit hoeheren Materialkosten."
    }
  ],
  balloons: [
    {
      id: "wb-600",
      name: "WB 600",
      baseMassKg: 0.6,
      baseCostEur: 58,
      baseBurstDiameterM: 6.0,
      minLaunchDiameterM: 1.05,
      maxLaunchDiameterM: 2.2,
      ratedPayloadKg: 1.2,
      dragCoefficient: 0.47
    },
    {
      id: "wb-1200",
      name: "WB 1200",
      baseMassKg: 1.2,
      baseCostEur: 96,
      baseBurstDiameterM: 8.4,
      minLaunchDiameterM: 1.35,
      maxLaunchDiameterM: 2.8,
      ratedPayloadKg: 2.4,
      dragCoefficient: 0.47
    },
    {
      id: "wb-2000",
      name: "WB 2000",
      baseMassKg: 2.0,
      baseCostEur: 155,
      baseBurstDiameterM: 10.4,
      minLaunchDiameterM: 1.65,
      maxLaunchDiameterM: 3.5,
      ratedPayloadKg: 4.2,
      dragCoefficient: 0.47
    },
    {
      id: "wb-3000",
      name: "WB 3000",
      baseMassKg: 3.0,
      baseCostEur: 240,
      baseBurstDiameterM: 12.4,
      minLaunchDiameterM: 1.9,
      maxLaunchDiameterM: 4.1,
      ratedPayloadKg: 6.0,
      dragCoefficient: 0.47
    }
  ],
  atmospheres: [
    {
      id: "isa-sea-level",
      name: "ISA Meeresspiegel",
      kind: "isa",
      surfaceTemperatureK: 288.15,
      surfacePressurePa: 101325
    },
    {
      id: "isa-cool-day",
      name: "ISA Kuehler Tag",
      kind: "isa",
      surfaceTemperatureK: 278.15,
      surfacePressurePa: 101325
    },
    {
      id: "isa-warm-day",
      name: "ISA Warmer Tag",
      kind: "isa",
      surfaceTemperatureK: 303.15,
      surfacePressurePa: 101325
    }
  ]
};

export const defaultMission: MissionParameters = {
  payloadKg: 1.5,
  targetAltitudeM: 30_000,
  maxDurationMin: 120,
  riggingMassKg: 0.35,
  safetyMarginPct: 10,
  tailwindMps: 0,
  crosswindMps: 0,
  atmosphereId: "isa-sea-level",
  candidateGasIds: defaultCatalog.gases.map((gas) => gas.id),
  candidateMaterialIds: defaultCatalog.materials.map((material) => material.id),
  candidateBalloonIds: defaultCatalog.balloons.map((balloon) => balloon.id)
};
