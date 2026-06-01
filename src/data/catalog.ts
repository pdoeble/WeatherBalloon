import type { BalloonModel, BuildClassModel, MissionParameters, ModelCatalog } from "../domain/types";
import { BALLOON_GASES_V1, BALLOON_GAS_SOURCES } from "./balloonGases";
import { BALLOON_PRICE_FIT_ID, BALLOON_PRICE_FIT_M8, estimateBalloonPriceEur } from "./balloonPricing";

const ISO_STANDARD = "ISO 17717:2024";
const PRICE_BASIS_DATE = "2026-06-01";
const USD_TO_EUR = 0.860995;
const DEFAULT_DRAG_COEFFICIENT = 0.47;

interface StratoflightsBalloonInput {
  id: string;
  name: string;
  sizeG: number;
  costEur: number;
  burstDiameterM: number;
  nominalLaunchVolumeM3: number;
  ratedPayloadKg: number;
  averageBurstAltitudeM: number;
  url: string;
  isoType: "type-1" | "type-2";
  isoBurstDiameterMinM: number;
  isoInflatableInspectionDiameterMinM: number;
}

interface IsoReferenceBalloonInput {
  id: string;
  sizeG: number;
  burstDiameterM: number;
  nominalLaunchDiameterM: number;
  isoInflatableInspectionDiameterMinM: number;
}

const stratoflightsBalloons = [
  createStratoflightsBalloon({
    id: "stratoflights-200",
    name: "Stratoflights 200",
    sizeG: 200,
    costEur: 29.95,
    burstDiameterM: 3.0,
    nominalLaunchVolumeM3: 0.5,
    ratedPayloadKg: 0.2,
    averageBurstAltitudeM: 23_000,
    url: "https://www.stratoflights.com/shop/wetterballon-200/",
    isoType: "type-1",
    isoBurstDiameterMinM: 2.9,
    isoInflatableInspectionDiameterMinM: 1.65
  }),
  createStratoflightsBalloon({
    id: "stratoflights-800",
    name: "Stratoflights 800",
    sizeG: 800,
    costEur: 149,
    burstDiameterM: 7.5,
    nominalLaunchVolumeM3: 2.2,
    ratedPayloadKg: 0.8,
    averageBurstAltitudeM: 30_000,
    url: "https://www.stratoflights.com/shop/wetterballon-800/",
    isoType: "type-2",
    isoBurstDiameterMinM: 7.4,
    isoInflatableInspectionDiameterMinM: 4.9
  }),
  createStratoflightsBalloon({
    id: "stratoflights-1600",
    name: "Stratoflights 1600",
    sizeG: 1600,
    costEur: 249,
    burstDiameterM: 11.1,
    nominalLaunchVolumeM3: 4.4,
    ratedPayloadKg: 1.6,
    averageBurstAltitudeM: 36_000,
    url: "https://www.stratoflights.com/shop/wetterballon/",
    isoType: "type-2",
    isoBurstDiameterMinM: 10.5,
    isoInflatableInspectionDiameterMinM: 6.8
  }),
  createStratoflightsBalloon({
    id: "stratoflights-2000",
    name: "Stratoflights 2000",
    sizeG: 2000,
    costEur: 399,
    burstDiameterM: 12.5,
    nominalLaunchVolumeM3: 5.5,
    ratedPayloadKg: 2.0,
    averageBurstAltitudeM: 38_000,
    url: "https://www.stratoflights.com/shop/wetterballon-2000/",
    isoType: "type-2",
    isoBurstDiameterMinM: 11.3,
    isoInflatableInspectionDiameterMinM: 7.3
  }),
  createStratoflightsBalloon({
    id: "stratoflights-3000",
    name: "Stratoflights 3000",
    sizeG: 3000,
    costEur: 799,
    burstDiameterM: 14.0,
    nominalLaunchVolumeM3: 8.3,
    ratedPayloadKg: 3.0,
    averageBurstAltitudeM: 40_000,
    url: "https://www.stratoflights.com/shop/wetterballon-3000/",
    isoType: "type-2",
    isoBurstDiameterMinM: 13.5,
    isoInflatableInspectionDiameterMinM: 9.0
  })
] satisfies BalloonModel[];

const isoReferenceBalloons = [
  createIsoReferenceBalloon({
    id: "iso-t2-50",
    sizeG: 50,
    burstDiameterM: 1.4,
    nominalLaunchDiameterM: 0.63,
    isoInflatableInspectionDiameterMinM: 1.0
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-70",
    sizeG: 70,
    burstDiameterM: 1.6,
    nominalLaunchDiameterM: 0.72,
    isoInflatableInspectionDiameterMinM: 1.15
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-100",
    sizeG: 100,
    burstDiameterM: 1.8,
    nominalLaunchDiameterM: 0.87,
    isoInflatableInspectionDiameterMinM: 1.3
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-300",
    sizeG: 300,
    burstDiameterM: 4.3,
    nominalLaunchDiameterM: 1.23,
    isoInflatableInspectionDiameterMinM: 2.9
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-350",
    sizeG: 350,
    burstDiameterM: 4.8,
    nominalLaunchDiameterM: 1.25,
    isoInflatableInspectionDiameterMinM: 3.2
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-400",
    sizeG: 400,
    burstDiameterM: 5.2,
    nominalLaunchDiameterM: 1.3,
    isoInflatableInspectionDiameterMinM: 3.5
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-500",
    sizeG: 500,
    burstDiameterM: 5.7,
    nominalLaunchDiameterM: 1.36,
    isoInflatableInspectionDiameterMinM: 3.8
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-600",
    sizeG: 600,
    burstDiameterM: 6.8,
    nominalLaunchDiameterM: 1.42,
    isoInflatableInspectionDiameterMinM: 4.2
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-700",
    sizeG: 700,
    burstDiameterM: 6.9,
    nominalLaunchDiameterM: 1.46,
    isoInflatableInspectionDiameterMinM: 4.4
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-1000",
    sizeG: 1000,
    burstDiameterM: 8.2,
    nominalLaunchDiameterM: 1.65,
    isoInflatableInspectionDiameterMinM: 5.3
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-1200",
    sizeG: 1200,
    burstDiameterM: 8.9,
    nominalLaunchDiameterM: 1.79,
    isoInflatableInspectionDiameterMinM: 5.8
  }),
  createIsoReferenceBalloon({
    id: "iso-t2-1500",
    sizeG: 1500,
    burstDiameterM: 10.0,
    nominalLaunchDiameterM: 1.85,
    isoInflatableInspectionDiameterMinM: 6.3
  })
] satisfies BalloonModel[];

const buildClasses = [
  {
    id: "foam_carbon_spar",
    name: "Foam + Carbon Spar",
    structure: "Schaumkern, CFK-Rohr/UD-Gurt und Folie",
    aspectRatioMax: 14,
    thicknessRatioMin: 0.1,
    oswaldEfficiency: 0.78,
    cd0: 0.045,
    clMax: 1.2,
    sigmaWingRefKgM2: 0.55,
    fixedCostEur: 160,
    costPerKgEur: 120,
    costPerM2Eur: 95,
    machLimit: 0.55,
    minReynolds: 50_000,
    maxDynamicPressurePa: 4_500,
    color: "#2f66b3",
    notes: "Preiswerter, robuster Vorentwurfsdefault fuer kleine Nutzlasten."
  },
  {
    id: "balsa_builtup",
    name: "Balsa Built-up",
    structure: "Balsa-Rippen, Holme und Folienbespannung",
    aspectRatioMax: 18,
    thicknessRatioMin: 0.09,
    oswaldEfficiency: 0.84,
    cd0: 0.036,
    clMax: 1.18,
    sigmaWingRefKgM2: 0.72,
    fixedCostEur: 220,
    costPerKgEur: 150,
    costPerM2Eur: 125,
    machLimit: 0.55,
    minReynolds: 50_000,
    maxDynamicPressurePa: 4_000,
    color: "#9a6b10",
    notes: "Gute Oberflaeche und moderate Kosten, strukturell begrenzt."
  },
  {
    id: "cfrp_sandwich",
    name: "CFRP Sandwich",
    structure: "CFK-Schale/UD-Holm mit Kern",
    aspectRatioMax: 26,
    thicknessRatioMin: 0.08,
    oswaldEfficiency: 0.88,
    cd0: 0.028,
    clMax: 1.15,
    sigmaWingRefKgM2: 1.05,
    fixedCostEur: 520,
    costPerKgEur: 260,
    costPerM2Eur: 210,
    machLimit: 0.55,
    minReynolds: 50_000,
    maxDynamicPressurePa: 5_500,
    color: "#0f766e",
    notes: "Hoehere Kosten, aber besserer aerodynamischer und struktureller Design-Space."
  }
] satisfies BuildClassModel[];

export const defaultCatalog: ModelCatalog = {
  metadata: {
    currency: "EUR",
    priceBasisDate: PRICE_BASIS_DATE,
    usdToEurRate: USD_TO_EUR,
    notes:
      "Ballonpreise sind Einzelpreise ohne Versand. USD-Preise wurden mit dem Tageskurs 1 USD = 0,860995 EUR vom 2026-06-01 umgerechnet. ISO 17717:2024 enthaelt keine Kosten; ISO-Referenzpreise nutzen den versionierten M8-Marktfit aus den gelisteten Shopquellen. Gaspreise nutzen oeffentliche Preisstichproben, lineare Fits und markierte Engineering Estimates fuer He/H2-Mischungen.",
    sources: [
      {
        id: "iso-17717-local",
        label: "ISO 17717:2024 lokale Wiki-Extraktion",
        url: "wiki/ISO-17717-2024-Meteorological-Balloons.md",
        accessed: PRICE_BASIS_DATE,
        notes: "Tabellen 5, 6, B.1 und B.2 fuer Berst- und Pruefdurchmesser."
      },
      {
        id: "stratoflights-datasheet",
        label: "Stratoflights Weather Balloon Datasheet",
        url: "https://stratoflights.com/wp-content/uploads/2021/11/weather-balloon-datasheet-en.pdf",
        accessed: PRICE_BASIS_DATE,
        notes: "Masse, Nutzlast, Fuellmenge, mittlere Platzhoehe, Platzdurchmesser, Ventilmasse."
      },
      {
        id: "stratoflights-shop",
        label: "Stratoflights Produktseiten",
        url: "https://www.stratoflights.com/shop/",
        accessed: PRICE_BASIS_DATE,
        notes: "Direkte EUR-Shoppreise fuer 200, 800, 1600, 2000 und 3000 g."
      },
      {
        id: "high-altitude-science",
        label: "High Altitude Science Balloons",
        url: "https://www.highaltitudescience.com/collections/near-space-balloons",
        accessed: PRICE_BASIS_DATE,
        notes: "USD-Preise fuer 200, 350, 600, 1200 und 1500 g."
      },
      {
        id: "weatherballoons-net",
        label: "Hwoyee weatherballoons.net",
        url: "https://weatherballoons.net/product-category/weather-balloon/",
        accessed: PRICE_BASIS_DATE,
        notes: "USD-Preise fuer 50, 100, 200, 300, 500, 600 und 1000 g."
      },
      {
        id: "rocketman-kaymont",
        label: "Rocketman Kaymont/Totex Balloons",
        url: "https://the-rocketman.com/kaymont-weather-balloons/",
        accessed: PRICE_BASIS_DATE,
        notes: "USD-Preise und Berstdurchmesser fuer 600, 800, 1000, 1200 und 1500 g."
      },
      {
        id: "overlook-horizon",
        label: "Overlook Horizon Atmospheric Weather Balloon",
        url: "https://overlookhorizon.com/product/atmospheric-weather-balloon/",
        accessed: PRICE_BASIS_DATE,
        notes: "USD-Preisbereich 40,00 bis 169,99 fuer 150 bis 1500 g Totex-Ballons."
      },
      {
        id: "x-rates-usd-eur",
        label: "X-Rates USD/EUR",
        url: "https://www.x-rates.com/calculator/?amount=1&from=USD&to=EUR",
        accessed: PRICE_BASIS_DATE,
        notes: "Wechselkurs fuer USD-Preisumrechnung."
      },
      {
        id: "balloon-price-fit-m8",
        label: "M8 Ballonpreis-Marktfit",
        url: "src/data/balloonPricing.ts",
        accessed: PRICE_BASIS_DATE,
        notes: `P_EUR = ${BALLOON_PRICE_FIT_M8.floorEur.toFixed(2)} + A_market * m_kg^${BALLOON_PRICE_FIT_M8.exponent}; mittlerer absoluter Fehler ca. ${BALLOON_PRICE_FIT_M8.meanAbsoluteErrorPercent.toFixed(
          1
        )} %.`
      },
      ...BALLOON_GAS_SOURCES
    ]
  },
  gases: BALLOON_GASES_V1,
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
  balloons: [...stratoflightsBalloons, ...isoReferenceBalloons],
  gliders: [
    {
      id: "glider-compact",
      name: "Compact Survey Glider",
      massKg: 1.2,
      costEur: 420,
      wingAreaM2: 0.9,
      aspectRatio: 8,
      taperRatio: 0.45,
      thicknessRatio: 0.12,
      cd0: 0.05,
      oswaldEfficiency: 0.74,
      clMax: 1.2,
      minReynolds: 50_000,
      machLimit: 0.55,
      spanMaxM: 4.0,
      buildClass: "foam_carbon_spar",
      maxPayloadKg: 0.8,
      color: "#7c3aed",
      notes: "Robuster Kurzstrecken-Gleiter fuer leichte Sensorik."
    },
    {
      id: "glider-endurance",
      name: "Endurance Glider",
      massKg: 2.1,
      costEur: 760,
      wingAreaM2: 1.8,
      aspectRatio: 14,
      taperRatio: 0.45,
      thicknessRatio: 0.1,
      cd0: 0.032,
      oswaldEfficiency: 0.84,
      clMax: 1.15,
      minReynolds: 50_000,
      machLimit: 0.55,
      spanMaxM: 7.0,
      buildClass: "cfrp_sandwich",
      maxPayloadKg: 1.6,
      color: "#0f766e",
      notes: "Hohe Gleitzahl fuer groessere Zielentfernungen."
    },
    {
      id: "glider-heavy-lift",
      name: "Heavy Lift Glider",
      massKg: 3.4,
      costEur: 1180,
      wingAreaM2: 2.4,
      aspectRatio: 11,
      taperRatio: 0.45,
      thicknessRatio: 0.12,
      cd0: 0.04,
      oswaldEfficiency: 0.8,
      clMax: 1.25,
      minReynolds: 50_000,
      machLimit: 0.55,
      spanMaxM: 6.0,
      buildClass: "gfrp_sandwich",
      maxPayloadKg: 3.0,
      color: "#b45309",
      notes: "Traegt schwerere Nutzlasten mit mittlerer Reichweite."
    }
  ],
  buildClasses,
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
  payloadKg: 0.5,
  targetAltitudeM: 25_000,
  maxDurationMin: 150,
  riggingMassKg: 0.2,
  safetyMarginPct: 10,
  tailwindMps: 0,
  crosswindMps: 0,
  glideRangeRequiredM: 150_000,
  glideEndAltitudeM: 500,
  missionMode: "immediate_glide",
  glideActivationAltitudeM: 20_000,
  transitionSinkRateMps: 25,
  deliveryTimeMaxMin: 240,
  vAirMinMps: 25,
  vAirMaxMps: 180,
  gliderWingAreaMinM2: 0.08,
  gliderWingAreaMaxM2: 1.5,
  gliderWingAreaSteps: 15,
  gliderAspectRatioMin: 6,
  gliderAspectRatioMax: 22,
  gliderAspectRatioSteps: 13,
  gliderBuildClassId: "foam_carbon_spar",
  gliderSpanMaxM: 9,
  gliderThicknessRatio: 0.12,
  gliderTaperRatio: 0.45,
  gliderHeatmapMetric: "feasibility",
  atmosphereId: "isa-sea-level",
  candidateGasIds: defaultCatalog.gases.filter((gas) => gas.ui?.recommendedForOptimizer ?? true).map((gas) => gas.id),
  candidateMaterialIds: defaultCatalog.materials.map((material) => material.id),
  candidateBalloonIds: defaultCatalog.balloons.map((balloon) => balloon.id),
  candidateGliderIds: defaultCatalog.gliders.map((glider) => glider.id)
};

function createStratoflightsBalloon(input: StratoflightsBalloonInput): BalloonModel {
  const nominalLaunchDiameterM = sphereDiameterFromVolume(input.nominalLaunchVolumeM3);
  const costModel = {
    modelType: "fixed-offer" as const,
    fixedCostEur: input.costEur,
    sourceId: "stratoflights-shop"
  };

  return {
    id: input.id,
    name: input.name,
    baseMassKg: input.sizeG / 1000,
    baseCostEur: input.costEur,
    costModel,
    baseBurstDiameterM: input.burstDiameterM,
    minLaunchDiameterM: round2(nominalLaunchDiameterM * 0.72),
    maxLaunchDiameterM: launchMaxDiameter(nominalLaunchDiameterM, input.burstDiameterM),
    ratedPayloadKg: input.ratedPayloadKg,
    dragCoefficient: DEFAULT_DRAG_COEFFICIENT,
    manufacturer: "Stratoflights GmbH & Co. KG",
    sourceKind: "shop",
    sourceUrl: input.url,
    sourceLabel: "Stratoflights Shop + Datenblatt",
    costSourceLabel: "Stratoflights Shop",
    costMethod: "Direkter Shoppreis in EUR inkl. 19% MwSt., ohne Versand.",
    confidence: "direct",
    isoStandard: ISO_STANDARD,
    isoType: input.isoType,
    isoSizeG: input.sizeG,
    isoBurstDiameterMinM: input.isoBurstDiameterMinM,
    isoInflatableInspectionDiameterMinM: input.isoInflatableInspectionDiameterMinM,
    nominalLaunchVolumeM3: input.nominalLaunchVolumeM3,
    averageBurstAltitudeM: input.averageBurstAltitudeM,
    sourceNotes:
      "Nominalfuellung aus Stratoflights-Angabe 'Fuellmenge bei max. Nutzlast'. Startbereich fuer die Simulation aus Nominaldurchmesser konservativ abgeleitet."
  };
}

function createIsoReferenceBalloon(input: IsoReferenceBalloonInput): BalloonModel {
  const baseMassKg = input.sizeG / 1000;
  const costModel = {
    modelType: "mass-fit" as const,
    fitId: BALLOON_PRICE_FIT_ID,
    marketKey: "balanced-us-market",
    sourceId: "balloon-price-fit-m8"
  };

  return {
    id: input.id,
    name: `ISO T2 ${input.sizeG}`,
    baseMassKg,
    baseCostEur: roundCurrency(estimateBalloonPriceEur(baseMassKg, "balanced-us-market")),
    costModel,
    baseBurstDiameterM: input.burstDiameterM,
    minLaunchDiameterM: round2(input.nominalLaunchDiameterM * 0.72),
    maxLaunchDiameterM: launchMaxDiameter(input.nominalLaunchDiameterM, input.burstDiameterM),
    ratedPayloadKg: input.sizeG / 1000,
    dragCoefficient: DEFAULT_DRAG_COEFFICIENT,
    manufacturer: "ISO 17717 reference model",
    sourceKind: "market-estimate",
    sourceUrl: "wiki/ISO-17717-2024-Meteorological-Balloons.md",
    sourceLabel: "ISO 17717:2024 Table 6/B.2",
    costSourceLabel: "M8 Marktfit",
    costMethod:
      "Geschaetzter EUR-Wert aus M8-Marktfit: Fixanteil plus massenabhaengiger balanced-us-market Faktor; ISO enthaelt keine Kosten.",
    confidence: "estimated",
    isoStandard: ISO_STANDARD,
    isoType: "type-2",
    isoSizeG: input.sizeG,
    isoBurstDiameterMinM: input.burstDiameterM,
    isoInflatableInspectionDiameterMinM: input.isoInflatableInspectionDiameterMinM,
    nominalLaunchVolumeM3: sphereVolumeFromDiameter(input.nominalLaunchDiameterM),
    sourceNotes:
      "Kein Herstellerprodukt. Berst- und Pruefdurchmesser sind ISO-Mindestwerte; Startbereich ist aus InterMet-Preflight-Durchmessern und Interpolation abgeleitet; Kosten sind ein Marktfit."
  };
}

function sphereVolumeFromDiameter(diameterM: number): number {
  return (Math.PI / 6) * Math.pow(diameterM, 3);
}

function sphereDiameterFromVolume(volumeM3: number): number {
  return Math.cbrt((6 * volumeM3) / Math.PI);
}

function launchMaxDiameter(nominalLaunchDiameterM: number, burstDiameterM: number): number {
  return round2(Math.min(burstDiameterM * 0.68, Math.max(nominalLaunchDiameterM * 1.6, burstDiameterM * 0.36)));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}
