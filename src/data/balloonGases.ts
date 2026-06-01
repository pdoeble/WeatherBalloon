import type { CatalogSource, GasModel } from "../domain/types";

export const BALLOON_GAS_SOURCES: CatalogSource[] = [
  {
    id: "SRC-AIRPRODUCTS-BALLOONIUM-50",
    label: "Air Products Balloonium 50 L",
    url: "https://shopairproducts.de/produkt.php?id=1138",
    accessed: "2026-06-01",
    notes: "50 L Balloonium, 9.10 m3, 399 EUR net; converted with 19% VAT."
  },
  {
    id: "SRC-HANSEGAS-BALLOONGAS",
    label: "HanseGas Ballongas",
    url: "https://www.hansegas.de/ballongas/",
    accessed: "2026-06-01",
    notes: "Market plausibility source for public balloon gas pricing."
  },
  {
    id: "SRC-BALLOONSUPERMARKT-BALLOONGAS",
    label: "Balloonsupermarkt Ballongas",
    url: "https://www.balloonsupermarkt.de/ballongas/",
    accessed: "2026-06-01",
    notes: "Market plausibility source for public balloon gas pricing."
  },
  {
    id: "SRC-PAC-HELIUM-46",
    label: "p.a.c. Gasservice Helium 4.6",
    url: "https://shop.pac-gasservice.de/technische-gase/p.a.c-behaelter/helium/helium-4.6/",
    accessed: "2026-06-01",
    notes: "Public 10/20/50 L price samples including VAT, excluding shipping and surcharges."
  },
  {
    id: "SRC-GASE-DOPP-HELIUM-46",
    label: "Gase Dopp Helium 4.6",
    url: "https://www.gase-dopp.de/",
    accessed: "2026-06-01",
    notes: "Market plausibility source for Helium 4.6."
  },
  {
    id: "SRC-GASE-KAUFEN-HELIUM-46",
    label: "Gase-kaufen Helium 4.6",
    url: "https://www.gase-kaufen.de/",
    accessed: "2026-06-01",
    notes: "Market plausibility source for Helium 4.6."
  },
  {
    id: "SRC-PAC-HELIUM-50",
    label: "p.a.c. Gasservice Helium 5.0",
    url: "https://shop.pac-gasservice.de/technische-gase/p.a.c-behaelter/helium/helium-5.0/",
    accessed: "2026-06-01",
    notes: "Public 10/50 L and 600 L bundle price samples including VAT."
  },
  {
    id: "SRC-PAC-HYDROGEN-30",
    label: "p.a.c. Gasservice Wasserstoff 3.0",
    url: "https://shop.pac-gasservice.de/technische-gase/p.a.c-behaelter/wasserstoff/wasserstoff-3.0/",
    accessed: "2026-06-01",
    notes: "Public 5/10/20/50 L price samples including VAT."
  },
  {
    id: "SRC-PAC-HYDROGEN-50",
    label: "p.a.c. Gasservice Wasserstoff 5.0",
    url: "https://shop.pac-gasservice.de/technische-gase/p.a.c-behaelter/wasserstoff/wasserstoff-5.0/",
    accessed: "2026-06-01",
    notes: "Public hydrogen 5.0 price basis, represented as linear fit in the catalog."
  },
  {
    id: "SRC-GASE-KAUFEN-HYDROGEN",
    label: "Gase-kaufen Wasserstoff",
    url: "https://www.gase-kaufen.de/",
    accessed: "2026-06-01",
    notes: "Market plausibility source for hydrogen 3.0 and 5.0."
  },
  {
    id: "SRC-LINDE-HYDROGEN-SAFETY",
    label: "Linde Hydrogen SDS",
    url: "https://static.prd.echannel.linde.com/wcsstore/HK_RGC_Industrial_Ntl_Store/pdf/product/en_HK/Hydrogen_compressed.pdf",
    accessed: "2026-06-01",
    notes: "Safety classification source for compressed hydrogen."
  },
  {
    id: "SRC-LINDE-GAS-MIXTURES",
    label: "Linde gas mixtures",
    url: "https://www.linde-gas.de/shop/de/de-ig/online-shop/gase-kaufen/gasgemische",
    accessed: "2026-06-01",
    notes: "Public evidence that custom gas mixtures are a standard product category."
  },
  {
    id: "SRC-LINDE-ULTRAMIX-40H2-HE",
    label: "Linde ULTRAMIX 40% H2 in He",
    url: "https://www.linde-gas.de/",
    accessed: "2026-06-01",
    notes: "Plausibility source for a real 40% H2 in He industrial mixture; not a public balloon-gas quotation."
  }
];

export const BALLOON_GASES_V1: GasModel[] = [
  {
    id: "helium-balloon-ap",
    name: "Ballongas Helium / Balloonium",
    category: "direct-public-price",
    components: [
      { gas: "He", volumeFraction: 0.95, molarMassKgPerMol: 0.0040026 },
      { gas: "air", volumeFraction: 0.05, molarMassKgPerMol: 0.0289652 }
    ],
    purityDisplay: "ca. 95% He, je nach Ballongasqualitaet",
    molarMassKgPerMol: 0.0052507,
    purity: 0.95,
    netLiftKgPerM3AtStd: 1.003,
    costModel: {
      modelType: "linear-fit",
      handlingCostEur: 27.23,
      costPerM3Eur: 49.11,
      validQuantityRangeM3: [1.8, 9.1],
      meanAbsFitErrorPercent: 1.2,
      confidence: "high"
    },
    costPerM3Eur: 49.11,
    handlingCostEur: 27.23,
    priceSamples: [
      {
        id: "AP-BAL-50",
        supplier: "Air Products",
        sourceId: "SRC-AIRPRODUCTS-BALLOONIUM-50",
        productName: "Balloonium Ballongas 50 L",
        cylinderSizeL: 50,
        fillPressureBar: 200,
        volumeM3: 9.1,
        priceEurInclVat: 474.81,
        priceIncludesCylinder: false,
        notes: "399 EUR net, converted with 19% VAT"
      }
    ],
    safety: {
      riskLevel: "low",
      flammable: false,
      inertAsphyxiant: true,
      warningShort: "Inert, Erstickungsgefahr in geschlossenen Raeumen.",
      warningLong: "Helium ist nicht brennbar, kann aber Sauerstoff verdraengen. Nur in gut beluefteten Bereichen handhaben."
    },
    ui: {
      color: "#2563eb",
      defaultVisible: true,
      recommendedForOptimizer: true,
      badge: "sicher, teuer"
    },
    color: "#2563eb",
    sourceIds: ["SRC-AIRPRODUCTS-BALLOONIUM-50", "SRC-HANSEGAS-BALLOONGAS", "SRC-BALLOONSUPERMARKT-BALLOONGAS"]
  },
  {
    id: "helium-46-pac",
    name: "Helium 4.6",
    category: "direct-public-price",
    components: [{ gas: "He", volumeFraction: 1, molarMassKgPerMol: 0.0040026 }],
    purityDisplay: "99.996% He",
    molarMassKgPerMol: 0.0040026,
    purity: 0.99996,
    netLiftKgPerM3AtStd: 1.056,
    costModel: {
      modelType: "linear-fit",
      handlingCostEur: 173,
      costPerM3Eur: 99,
      validQuantityRangeM3: [2, 180],
      meanAbsFitErrorPercent: 2,
      confidence: "medium-high"
    },
    costPerM3Eur: 99,
    handlingCostEur: 173,
    priceSamples: [
      {
        id: "PAC-HE46-10",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HELIUM-46",
        productName: "B 10 M / Helium 4.6",
        cylinderSizeL: 10,
        fillPressureBar: 200,
        volumeM3: 2,
        priceEurInclVat: 355.9,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-HE46-20",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HELIUM-46",
        productName: "B 20 M / Helium 4.6",
        cylinderSizeL: 20,
        fillPressureBar: 200,
        volumeM3: 4,
        priceEurInclVat: 578.99,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-HE46-50",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HELIUM-46",
        productName: "B 50 M / Helium 4.6",
        cylinderSizeL: 50,
        fillPressureBar: 200,
        volumeM3: 10,
        priceEurInclVat: 1169.92,
        priceIncludesCylinder: false
      }
    ],
    safety: {
      riskLevel: "low",
      flammable: false,
      inertAsphyxiant: true,
      warningShort: "Inert, Erstickungsgefahr in geschlossenen Raeumen.",
      warningLong: "Helium 4.6 ist fuer Wetterballons physikalisch geeignet, aber gegenueber Ballongas meist unnoetig teuer."
    },
    ui: {
      color: "#1d4ed8",
      defaultVisible: true,
      recommendedForOptimizer: false,
      badge: "hochrein"
    },
    color: "#1d4ed8",
    sourceIds: ["SRC-PAC-HELIUM-46", "SRC-GASE-DOPP-HELIUM-46", "SRC-GASE-KAUFEN-HELIUM-46"]
  },
  {
    id: "helium-50-pac",
    name: "Helium 5.0",
    category: "direct-public-price",
    components: [{ gas: "He", volumeFraction: 1, molarMassKgPerMol: 0.0040026 }],
    purityDisplay: "99.999% He",
    molarMassKgPerMol: 0.0040026,
    purity: 0.99999,
    netLiftKgPerM3AtStd: 1.056,
    costModel: {
      modelType: "linear-fit",
      handlingCostEur: 147.32,
      costPerM3Eur: 115.03,
      validQuantityRangeM3: [2, 180],
      meanAbsFitErrorPercent: 6.6,
      confidence: "medium"
    },
    costPerM3Eur: 115.03,
    handlingCostEur: 147.32,
    priceSamples: [
      {
        id: "PAC-HE50-10",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HELIUM-50",
        productName: "B 10 M / Helium 5.0",
        cylinderSizeL: 10,
        fillPressureBar: 200,
        volumeM3: 2,
        priceEurInclVat: 334.98,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-HE50-50",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HELIUM-50",
        productName: "B 50 M / Helium 5.0",
        cylinderSizeL: 50,
        fillPressureBar: 200,
        volumeM3: 10,
        priceEurInclVat: 1186.2,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-HE50-BUNDLE-300",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HELIUM-50",
        productName: "B 603 M Buendel / Helium 5.0",
        cylinderSizeL: 600,
        fillPressureBar: 300,
        volumeM3: 180,
        priceEurInclVat: 20564.32,
        priceIncludesCylinder: false
      }
    ],
    safety: {
      riskLevel: "low",
      flammable: false,
      inertAsphyxiant: true,
      warningShort: "Inert, Erstickungsgefahr in geschlossenen Raeumen.",
      warningLong: "Helium 5.0 ist fuer Wetterballons physikalisch geeignet, aber wirtschaftlich normalerweise schlechter als Ballongas."
    },
    ui: {
      color: "#1e40af",
      defaultVisible: false,
      recommendedForOptimizer: false,
      badge: "sehr teuer"
    },
    color: "#1e40af",
    sourceIds: ["SRC-PAC-HELIUM-50"]
  },
  {
    id: "hydrogen-30-pac",
    name: "Wasserstoff 3.0",
    category: "direct-public-price",
    components: [{ gas: "H2", volumeFraction: 1, molarMassKgPerMol: 0.0020159 }],
    purityDisplay: "99.9% H2",
    molarMassKgPerMol: 0.0020159,
    purity: 0.999,
    netLiftKgPerM3AtStd: 1.14,
    costModel: {
      modelType: "linear-fit",
      handlingCostEur: 80.69,
      costPerM3Eur: 10.47,
      validQuantityRangeM3: [1, 10],
      meanAbsFitErrorPercent: 0.8,
      confidence: "high"
    },
    costPerM3Eur: 10.47,
    handlingCostEur: 80.69,
    priceSamples: [
      {
        id: "PAC-H2-30-5",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HYDROGEN-30",
        productName: "B 05 M / Wasserstoff 3.0",
        cylinderSizeL: 5,
        fillPressureBar: 200,
        volumeM3: 1,
        priceEurInclVat: 90.6,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-H2-30-10",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HYDROGEN-30",
        productName: "B 10 M / Wasserstoff 3.0",
        cylinderSizeL: 10,
        fillPressureBar: 200,
        volumeM3: 2,
        priceEurInclVat: 103.07,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-H2-30-20",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HYDROGEN-30",
        productName: "B 20 M / Wasserstoff 3.0",
        cylinderSizeL: 20,
        fillPressureBar: 200,
        volumeM3: 4,
        priceEurInclVat: 121.52,
        priceIncludesCylinder: false
      },
      {
        id: "PAC-H2-30-50",
        supplier: "p.a.c. Gasservice",
        sourceId: "SRC-PAC-HYDROGEN-30",
        productName: "B 50 M / Wasserstoff 3.0",
        cylinderSizeL: 50,
        fillPressureBar: 200,
        volumeM3: 10,
        priceEurInclVat: 185.62,
        priceIncludesCylinder: false
      }
    ],
    safety: {
      riskLevel: "high",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "Extrem entzuendbar; nur mit Sicherheitsfreigabe anzeigen/verwenden.",
      warningLong: "Wasserstoff hat hohe Auftriebsleistung und niedrige Kosten, ist aber extrem entzuendbar und bildet mit Luft explosive Gemische."
    },
    ui: {
      color: "#dc2626",
      defaultVisible: true,
      recommendedForOptimizer: true,
      badge: "guenstig, riskant"
    },
    color: "#dc2626",
    sourceIds: ["SRC-PAC-HYDROGEN-30", "SRC-GASE-KAUFEN-HYDROGEN", "SRC-LINDE-HYDROGEN-SAFETY"]
  },
  {
    id: "hydrogen-50-pac",
    name: "Wasserstoff 5.0",
    category: "direct-public-price",
    components: [{ gas: "H2", volumeFraction: 1, molarMassKgPerMol: 0.0020159 }],
    purityDisplay: "99.999% H2",
    molarMassKgPerMol: 0.0020159,
    purity: 0.99999,
    netLiftKgPerM3AtStd: 1.14,
    costModel: {
      modelType: "linear-fit",
      handlingCostEur: 231.27,
      costPerM3Eur: 11.47,
      validQuantityRangeM3: [2, 10],
      meanAbsFitErrorPercent: 0,
      confidence: "medium"
    },
    costPerM3Eur: 11.47,
    handlingCostEur: 231.27,
    priceSamples: [],
    safety: {
      riskLevel: "high",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "Extrem entzuendbar; hohe Reinheit fuer Ballons meist unnoetig.",
      warningLong: "Wasserstoff 5.0 ist physikalisch geeignet, aber die Reinheit bringt fuer Wetterballons normalerweise keinen Nutzen gegenueber Wasserstoff 3.0."
    },
    ui: {
      color: "#b91c1c",
      defaultVisible: false,
      recommendedForOptimizer: false,
      badge: "hochrein H2"
    },
    color: "#b91c1c",
    sourceIds: ["SRC-PAC-HYDROGEN-50", "SRC-GASE-KAUFEN-HYDROGEN", "SRC-LINDE-HYDROGEN-SAFETY"]
  },
  {
    id: "he-h2-95-5",
    name: "Helium/Wasserstoff 95/5",
    category: "derived-mixture",
    components: [
      { gas: "He", volumeFraction: 0.95, molarMassKgPerMol: 0.0040026 },
      { gas: "H2", volumeFraction: 0.05, molarMassKgPerMol: 0.0020159 }
    ],
    purityDisplay: "95% He / 5% H2",
    molarMassKgPerMol: 0.0039033,
    purity: 1,
    netLiftKgPerM3AtStd: 1.06,
    costModel: {
      modelType: "component-blend",
      baseGasIds: ["helium-balloon-ap", "hydrogen-30-pac"],
      mixingSurchargePerM3Eur: 5,
      handlingCostEur: 250,
      costPerM3Eur: 52.2,
      validQuantityRangeM3: [10, 1000],
      confidence: "engineering-estimate"
    },
    costPerM3Eur: 52.2,
    handlingCostEur: 250,
    priceSamples: [],
    safety: {
      riskLevel: "medium",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "Enthaelt Wasserstoff; Sicherheitspruefung erforderlich.",
      warningLong: "Mischgaspreise sind nicht oeffentlich belastbar. Kosten nur als Engineering Estimate verwenden."
    },
    ui: {
      color: "#7c3aed",
      defaultVisible: true,
      recommendedForOptimizer: true,
      badge: "geschaetzt"
    },
    color: "#7c3aed",
    sourceIds: ["SRC-LINDE-GAS-MIXTURES", "SRC-LINDE-ULTRAMIX-40H2-HE"]
  },
  {
    id: "he-h2-90-10",
    name: "Helium/Wasserstoff 90/10",
    category: "derived-mixture",
    components: [
      { gas: "He", volumeFraction: 0.9, molarMassKgPerMol: 0.0040026 },
      { gas: "H2", volumeFraction: 0.1, molarMassKgPerMol: 0.0020159 }
    ],
    purityDisplay: "90% He / 10% H2",
    molarMassKgPerMol: 0.0038039,
    purity: 1,
    netLiftKgPerM3AtStd: 1.064,
    costModel: {
      modelType: "component-blend",
      baseGasIds: ["helium-balloon-ap", "hydrogen-30-pac"],
      mixingSurchargePerM3Eur: 5,
      handlingCostEur: 250,
      costPerM3Eur: 50.2,
      validQuantityRangeM3: [10, 1000],
      confidence: "engineering-estimate"
    },
    costPerM3Eur: 50.2,
    handlingCostEur: 250,
    priceSamples: [],
    safety: {
      riskLevel: "medium",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "Enthaelt Wasserstoff; Sicherheitspruefung erforderlich.",
      warningLong: "Nicht als oeffentlich bepreiste Gasoption behandeln."
    },
    ui: {
      color: "#6d28d9",
      defaultVisible: true,
      recommendedForOptimizer: true,
      badge: "geschaetzt"
    },
    color: "#6d28d9",
    sourceIds: ["SRC-LINDE-GAS-MIXTURES", "SRC-LINDE-ULTRAMIX-40H2-HE"]
  },
  {
    id: "he-h2-80-20",
    name: "Helium/Wasserstoff 80/20",
    category: "derived-mixture",
    components: [
      { gas: "He", volumeFraction: 0.8, molarMassKgPerMol: 0.0040026 },
      { gas: "H2", volumeFraction: 0.2, molarMassKgPerMol: 0.0020159 }
    ],
    purityDisplay: "80% He / 20% H2",
    molarMassKgPerMol: 0.0036053,
    purity: 1,
    netLiftKgPerM3AtStd: 1.073,
    costModel: {
      modelType: "component-blend",
      baseGasIds: ["helium-balloon-ap", "hydrogen-30-pac"],
      mixingSurchargePerM3Eur: 5,
      handlingCostEur: 250,
      costPerM3Eur: 46.4,
      validQuantityRangeM3: [10, 1000],
      confidence: "engineering-estimate"
    },
    costPerM3Eur: 46.4,
    handlingCostEur: 250,
    priceSamples: [],
    safety: {
      riskLevel: "high",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "20% H2; Sicherheitsfreigabe erforderlich.",
      warningLong: "Ab diesem H2-Anteil im UI als riskante Option markieren."
    },
    ui: {
      color: "#9333ea",
      defaultVisible: false,
      recommendedForOptimizer: false,
      badge: "riskant"
    },
    color: "#9333ea",
    sourceIds: ["SRC-LINDE-GAS-MIXTURES", "SRC-LINDE-ULTRAMIX-40H2-HE"]
  },
  {
    id: "he-h2-70-30",
    name: "Helium/Wasserstoff 70/30",
    category: "derived-mixture",
    components: [
      { gas: "He", volumeFraction: 0.7, molarMassKgPerMol: 0.0040026 },
      { gas: "H2", volumeFraction: 0.3, molarMassKgPerMol: 0.0020159 }
    ],
    purityDisplay: "70% He / 30% H2",
    molarMassKgPerMol: 0.0034066,
    purity: 1,
    netLiftKgPerM3AtStd: 1.081,
    costModel: {
      modelType: "component-blend",
      baseGasIds: ["helium-balloon-ap", "hydrogen-30-pac"],
      mixingSurchargePerM3Eur: 5,
      handlingCostEur: 250,
      costPerM3Eur: 42.5,
      validQuantityRangeM3: [10, 1000],
      confidence: "engineering-estimate"
    },
    costPerM3Eur: 42.5,
    handlingCostEur: 250,
    priceSamples: [],
    safety: {
      riskLevel: "high",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "30% H2; nicht als Standardoption vorauswaehlen.",
      warningLong: "Nur anzeigen, wenn Advanced/Safety-Acknowledged aktiv ist."
    },
    ui: {
      color: "#a855f7",
      defaultVisible: false,
      recommendedForOptimizer: false,
      badge: "riskant"
    },
    color: "#a855f7",
    sourceIds: ["SRC-LINDE-GAS-MIXTURES", "SRC-LINDE-ULTRAMIX-40H2-HE"]
  },
  {
    id: "he-h2-60-40",
    name: "Helium/Wasserstoff 60/40",
    category: "derived-mixture",
    components: [
      { gas: "He", volumeFraction: 0.6, molarMassKgPerMol: 0.0040026 },
      { gas: "H2", volumeFraction: 0.4, molarMassKgPerMol: 0.0020159 }
    ],
    purityDisplay: "60% He / 40% H2",
    molarMassKgPerMol: 0.0032079,
    purity: 1,
    netLiftKgPerM3AtStd: 1.089,
    costModel: {
      modelType: "component-blend",
      baseGasIds: ["helium-balloon-ap", "hydrogen-30-pac"],
      mixingSurchargePerM3Eur: 5,
      handlingCostEur: 250,
      costPerM3Eur: 38.7,
      validQuantityRangeM3: [10, 1000],
      confidence: "engineering-estimate"
    },
    costPerM3Eur: 38.7,
    handlingCostEur: 250,
    priceSamples: [],
    safety: {
      riskLevel: "high",
      flammable: true,
      inertAsphyxiant: true,
      warningShort: "40% H2; nur Advanced/Expert-Modus.",
      warningLong: "Linde fuehrt ein 40% H2 in He-Mischgas als reales Industriegasprodukt, aber der Preis ist nicht oeffentlich als Ballongas-Preis belastbar."
    },
    ui: {
      color: "#c084fc",
      defaultVisible: false,
      recommendedForOptimizer: false,
      badge: "expert"
    },
    color: "#c084fc",
    sourceIds: ["SRC-LINDE-GAS-MIXTURES", "SRC-LINDE-ULTRAMIX-40H2-HE"]
  }
];
