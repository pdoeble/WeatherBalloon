import "./styles.css";
import "katex/dist/katex.min.css";
import { renderToString } from "katex";
import { defaultCatalog, defaultMission } from "./data/catalog";
import {
  G0,
  ISA_LAYERS,
  MOLAR_MASS_AIR_KG_PER_MOL,
  R_UNIVERSAL,
  sampleAtmosphere
} from "./domain/atmosphere";
import { BINARY_SEARCH_STEPS, optimizeMission } from "./domain/optimizer";
import {
  effectiveGasMolarMass,
  estimateBurstAltitudeFromLaunchVolume,
  getNetLiftKgPerM3,
  INTEGRATION_STEPS,
  materializeBalloon,
  sphereVolumeFromDiameter
} from "./domain/physics";
import type {
  BalloonMaterialModel,
  BalloonModel,
  AtmosphereModel,
  CatalogSource,
  DesignSpacePoint,
  GasModel,
  GliderDesignResult,
  MaterializedBalloon,
  MissionParameters,
  ModelCatalog,
  OptimizationCandidate,
  OptimizationReport,
  TrajectoryPoint
} from "./domain/types";

type ActiveTab = "result" | "glider" | "calculation" | "models" | "sources" | "validation";
type CheckState = "ok" | "warn" | "fail";
type PlotId = "trajectory" | "glide" | "designSpace" | "gliderProfile" | "sourceScatter";
type AxisField = "xMin" | "xMax" | "yMin" | "yMax";
type AxisName = "x" | "y";
type GliderProfileMetric = "normalized" | "tas" | "mach" | "logRe" | "dynamicPressure" | "glideRatio";
type SourcePlotMetricKey =
  | "baseMassKg"
  | "baseCostEur"
  | "baseBurstDiameterM"
  | "ratedPayloadKg"
  | "minLaunchDiameterM"
  | "maxLaunchDiameterM"
  | "nominalLaunchVolumeM3"
  | "averageBurstAltitudeM"
  | "isoBurstDiameterMinM"
  | "isoInflatableInspectionDiameterMinM"
  | "isoBurstMarginM";
type SourceColorMode = SourcePlotMetricKey | "sourceKind" | "confidence" | "manufacturer" | "isoType";

interface SelectedModels {
  gas: GasModel;
  balloon: BalloonModel;
  material: BalloonMaterialModel;
  gliderDesign: GliderDesignResult;
  materializedBalloon: MaterializedBalloon;
}

interface SourcePlotMetric {
  key: SourcePlotMetricKey;
  label: string;
  unit: string;
  value: (balloon: BalloonModel) => number | null;
}

interface SourcePlotState {
  x: SourcePlotMetricKey;
  y: SourcePlotMetricKey;
  size: SourcePlotMetricKey;
  color: SourceColorMode;
}

interface AxisState {
  xMin: number | null;
  xMax: number | null;
  yMin: number | null;
  yMax: number | null;
}

interface GliderProfileMetricDefinition {
  key: GliderProfileMetric;
  label: string;
  axisLabel: string;
  value: (point: GliderDesignResult["trajectory"][number]) => number;
  format: (value: number) => string;
}

interface ProfileSeries {
  label: string;
  className: string;
  points: { altitudeM: number; value: number }[];
}

let catalog: ModelCatalog = structuredClone(defaultCatalog);
let mission: MissionParameters = structuredClone(defaultMission);
let report: OptimizationReport = optimizeMission(catalog, mission);
let activeTab: ActiveTab = "result";
let delegatedPlotEventsBound = false;
let gliderProfileMetric: GliderProfileMetric = "normalized";
let sourcePlotState: SourcePlotState = {
  x: "baseMassKg",
  y: "baseBurstDiameterM",
  size: "baseCostEur",
  color: "confidence"
};
let plotAxisState: Record<PlotId, AxisState> = {
  trajectory: emptyAxisState(),
  glide: emptyAxisState(),
  designSpace: emptyAxisState(),
  gliderProfile: emptyAxisState(),
  sourceScatter: emptyAxisState()
};

const SOURCE_PLOT_METRICS: SourcePlotMetric[] = [
  {
    key: "baseMassKg",
    label: "Masse",
    unit: "kg",
    value: (balloon) => balloon.baseMassKg
  },
  {
    key: "baseCostEur",
    label: "Kosten",
    unit: "EUR",
    value: (balloon) => balloon.baseCostEur
  },
  {
    key: "baseBurstDiameterM",
    label: "Berstdurchmesser",
    unit: "m",
    value: (balloon) => balloon.baseBurstDiameterM
  },
  {
    key: "ratedPayloadKg",
    label: "Nutzlast",
    unit: "kg",
    value: (balloon) => balloon.ratedPayloadKg
  },
  {
    key: "minLaunchDiameterM",
    label: "Start min.",
    unit: "m",
    value: (balloon) => balloon.minLaunchDiameterM
  },
  {
    key: "maxLaunchDiameterM",
    label: "Start max.",
    unit: "m",
    value: (balloon) => balloon.maxLaunchDiameterM
  },
  {
    key: "nominalLaunchVolumeM3",
    label: "Nominalfuellung",
    unit: "m3",
    value: (balloon) => balloon.nominalLaunchVolumeM3 ?? sphereVolumeFromDiameter(balloon.minLaunchDiameterM)
  },
  {
    key: "averageBurstAltitudeM",
    label: "mittl. Platzhoehe",
    unit: "m",
    value: (balloon) => sourceBurstAltitudeInfo(balloon).value
  },
  {
    key: "isoBurstDiameterMinM",
    label: "ISO Berst min.",
    unit: "m",
    value: (balloon) => balloon.isoBurstDiameterMinM ?? balloon.baseBurstDiameterM
  },
  {
    key: "isoInflatableInspectionDiameterMinM",
    label: "ISO Pruefdurchm.",
    unit: "m",
    value: (balloon) => balloon.isoInflatableInspectionDiameterMinM ?? 0
  },
  {
    key: "isoBurstMarginM",
    label: "ISO Berstmarge",
    unit: "m",
    value: (balloon) =>
      balloon.isoBurstDiameterMinM === undefined ? 0 : balloon.baseBurstDiameterM - balloon.isoBurstDiameterMinM
  }
];

const GLIDER_PROFILE_METRICS: GliderProfileMetricDefinition[] = [
  {
    key: "normalized",
    label: "Alle normiert",
    axisLabel: "normiert [-]",
    value: () => 0,
    format: (value) => formatNumber(value, 2)
  },
  {
    key: "tas",
    label: "TAS",
    axisLabel: "TAS [m/s]",
    value: (point) => point.trueAirspeedMps,
    format: (value) => `${formatNumber(value, 0)} m/s`
  },
  {
    key: "mach",
    label: "Mach",
    axisLabel: "Mach [-]",
    value: (point) => point.mach,
    format: (value) => formatNumber(value, 2)
  },
  {
    key: "logRe",
    label: "log Re",
    axisLabel: "log10(Re) [-]",
    value: (point) => Math.log10(Math.max(1, point.reynolds)),
    format: (value) => formatNumber(value, 2)
  },
  {
    key: "dynamicPressure",
    label: "q",
    axisLabel: "q [Pa]",
    value: (point) => point.dynamicPressurePa,
    format: (value) => `${formatNumber(value, 0)} Pa`
  },
  {
    key: "glideRatio",
    label: "Gleitzahl",
    axisLabel: "E [-]",
    value: (point) => point.glideRatio,
    format: (value) => formatNumber(value, 1)
  }
];

const appRoot = requireAppRoot();

renderShell();
updateOutputs();

function renderShell(): void {
  appRoot.innerHTML = `
    <section class="workspace">
      <aside class="panel controls" aria-label="Missionseingaben">
        <div class="brand">
          <div>
            <span class="eyebrow">Weather Balloon</span>
            <h1>Mission Designer</h1>
          </div>
          <span class="status-pill" id="candidate-count">0 Setups</span>
        </div>

        <form id="mission-form" class="mission-form">
          ${missionGroup(
            "Mission",
            "Nutzlast, Ziel und harte Zeit-/Reichweitenanforderungen.",
            `
              ${numberField("payloadKg", "Glider-Nutzlast", mission.payloadKg, "kg", 0.1, 50, 0.1)}
              ${numberField(
                "targetAltitudeM",
                "Aussetz-/Zielhoehe",
                mission.targetAltitudeM,
                "m",
                500,
                45_000,
                100
              )}
              ${numberField(
                "glideRangeRequiredM",
                "Reichweite",
                mission.glideRangeRequiredM,
                "m",
                1_000,
                1_000_000,
                1_000
              )}
              ${numberField(
                "glideEndAltitudeM",
                "Endhoehe",
                mission.glideEndAltitudeM,
                "m",
                0,
                5_000,
                100
              )}
              ${numberField(
                "deliveryTimeMaxMin",
                "Max. Gesamtzeit",
                mission.deliveryTimeMaxMin,
                "min",
                0,
                600,
                1
              )}
              ${selectField("missionMode", "Gleitmodus", mission.missionMode, [
                ["immediate_glide", "Immediate Glide"],
                ["delayed_glide", "Delayed Glide"]
              ])}
            `
          )}

          ${missionGroup(
            "Umgebung",
            "Konstante Windkomponenten und Atmosphaerenmodell.",
            `
              ${numberField("tailwindMps", "Rueckenwind", mission.tailwindMps, "m/s", -50, 50, 0.1)}
              ${numberField("crosswindMps", "Seitenwind", mission.crosswindMps, "m/s", -50, 50, 0.1)}
              <label class="field full">
                <span>Atmosphaere</span>
                <select id="atmosphere-select">
                  ${catalog.atmospheres
                    .map(
                      (atmosphere) =>
                        `<option value="${escapeHtml(atmosphere.id)}" ${
                          atmosphere.id === mission.atmosphereId ? "selected" : ""
                        }>${escapeHtml(atmosphere.name)}</option>`
                    )
                    .join("")}
                </select>
                <small>-</small>
              </label>
              ${numberField(
                "glideActivationAltitudeM",
                "Aktivierungshoehe",
                mission.glideActivationAltitudeM,
                "m",
                500,
                45_000,
                100
              )}
              ${numberField(
                "transitionSinkRateMps",
                "Uebergang sinkt",
                mission.transitionSinkRateMps,
                "m/s",
                1,
                120,
                1
              )}
            `
          )}

          ${missionGroup(
            "Ballon-Aufstieg",
            "Massenaufschlag und maximale Aufstiegsphase fuer die Ballonsuche.",
            `
              ${numberField(
                "maxDurationMin",
                "Max. Aufstieg",
                mission.maxDurationMin,
                "min",
                10,
                600,
                1
              )}
              ${numberField("riggingMassKg", "Rigging", mission.riggingMassKg, "kg", 0, 20, 0.05)}
              ${numberField(
                "safetyMarginPct",
                "Sicherheitsmarge",
                mission.safetyMarginPct,
                "%",
                0,
                50,
                1
              )}
            `
          )}

          ${missionGroup(
            "Glider Design-Space",
            "Raster fuer Fluegelflaeche, Streckung und Bauklasse.",
            `
              ${numberField("vAirMinMps", "TAS min", mission.vAirMinMps, "m/s", 0, 200, 1)}
              ${numberField("vAirMaxMps", "TAS max", mission.vAirMaxMps, "m/s", 20, 400, 1)}
              ${numberField("gliderWingAreaMinM2", "S min", mission.gliderWingAreaMinM2, "m2", 0.1, 20, 0.1)}
              ${numberField("gliderWingAreaMaxM2", "S max", mission.gliderWingAreaMaxM2, "m2", 0.2, 40, 0.1)}
              ${numberField("gliderWingAreaSteps", "S Schritte", mission.gliderWingAreaSteps, "-", 3, 60, 1)}
              ${numberField("gliderAspectRatioMin", "AR min", mission.gliderAspectRatioMin, "-", 3, 40, 0.5)}
              ${numberField("gliderAspectRatioMax", "AR max", mission.gliderAspectRatioMax, "-", 4, 50, 0.5)}
              ${numberField("gliderAspectRatioSteps", "AR Schritte", mission.gliderAspectRatioSteps, "-", 3, 60, 1)}
              ${selectField(
                "gliderBuildClassId",
                "Bauklasse",
                mission.gliderBuildClassId,
                catalog.buildClasses.map((item) => [item.id, item.name])
              )}
              ${numberField("gliderSpanMaxM", "Spannweite max", mission.gliderSpanMaxM, "m", 1, 80, 0.1)}
              ${numberField("gliderThicknessRatio", "t/c", mission.gliderThicknessRatio, "-", 0.05, 0.2, 0.01)}
              ${numberField("gliderTaperRatio", "Zuspitzung", mission.gliderTaperRatio, "-", 0.2, 1, 0.05)}
              ${selectField("gliderHeatmapMetric", "Heatmap", mission.gliderHeatmapMetric, [
                ["feasibility", "Feasibility"],
                ["totalCost", "Gesamtkosten"],
                ["gliderCost", "Gliderkosten"],
                ["range", "Reichweite"],
                ["time", "Zeit"],
                ["mach", "Mach max"],
                ["reynolds", "Re min"]
              ])}
            `
          )}
        </form>

        <div class="selector-block">
          <h2>Optimierungskandidaten</h2>
          ${checkboxGroup("Gase", "gas", catalog.gases, mission.candidateGasIds)}
          ${checkboxGroup("Materialien", "material", catalog.materials, mission.candidateMaterialIds)}
          ${checkboxGroup("Ballons", "balloon", catalog.balloons, mission.candidateBalloonIds)}
        </div>
      </aside>

      <section class="results" aria-label="Simulationsergebnisse">
        <nav class="tabs" aria-label="Arbeitsbereiche">
          ${tabButton("result", "Ergebnis")}
          ${tabButton("glider", "Glider Design")}
          ${tabButton("calculation", "Berechnung")}
          ${tabButton("models", "Modelle")}
          ${tabButton("sources", "Quellen")}
          ${tabButton("validation", "Validierung")}
        </nav>

        <section id="tab-result" class="tab-panel" data-tab-panel="result">
          <div class="kpi-grid">
            ${kpiCard("Gesamtkosten", "total-cost", "EUR -")}
            ${kpiCard("Setup", "best-setup", "-")}
            ${kpiCard("Startfuellung", "launch-volume", "- m3")}
            ${kpiCard("Flugdauer", "flight-time", "- min")}
          </div>

          <section class="panel chart-panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Simulation</span>
                <h2>Hoehenprofil und Auslegung</h2>
              </div>
              <span id="feasibility-badge" class="status-pill">Bereit</span>
            </div>
            <div id="trajectory-plot-controls" class="plot-controls"></div>
            <div class="chart-wrap">
              <svg id="trajectory-chart" role="img" aria-label="Hoehe ueber Zeit"></svg>
            </div>
            <div class="metric-strip">
              <span><strong id="avg-rate">-</strong><small>mittlere Aufstiegsrate</small></span>
              <span><strong id="launch-rate">-</strong><small>Start-Aufstiegsrate</small></span>
              <span><strong id="burst-margin">-</strong><small>Berstreserve</small></span>
              <span><strong id="free-lift">-</strong><small>freier Auftrieb</small></span>
              <span><strong id="horizontal-drift">-</strong><small>horizontale Drift</small></span>
              <span><strong id="wind-vector">-</strong><small>Windbetrag</small></span>
            </div>
          </section>

          <section class="panel chart-panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Phase 2</span>
                <h2>Glider-Gleitflug</h2>
              </div>
              <span id="glider-status" class="status-pill">-</span>
            </div>
            <div id="glide-plot-controls" class="plot-controls"></div>
            <div class="chart-wrap">
              <svg id="glide-chart" role="img" aria-label="Glider-Reichweite ueber Hoehe"></svg>
            </div>
            <div class="metric-strip">
              <span><strong id="glide-range">-</strong><small>Reichweite ueber Grund</small></span>
              <span><strong id="glide-margin">-</strong><small>Reichweitenmarge</small></span>
              <span><strong id="glide-mach">-</strong><small>max. Machzahl</small></span>
              <span><strong id="glide-re">-</strong><small>min. Reynolds</small></span>
              <span><strong id="glide-time">-</strong><small>Gleitzeit</small></span>
              <span><strong id="glide-lateral">-</strong><small>Seitendrift</small></span>
            </div>
          </section>

          <section class="split">
            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Kosten</span>
                  <h2>Breakdown</h2>
                </div>
              </div>
              <div id="cost-bars" class="bars"></div>
            </div>

            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Rangliste</span>
                  <h2>Gueltige Kandidaten</h2>
                </div>
              </div>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Setup</th>
                      <th>Kosten</th>
                      <th>Dauer</th>
                      <th>Gas</th>
                    </tr>
                  </thead>
                  <tbody id="candidate-table"></tbody>
                </table>
              </div>
            </div>
          </section>
        </section>

        <section id="tab-glider" class="tab-panel" data-tab-panel="glider">
          <div class="kpi-grid">
            ${kpiCard("Gliderkosten", "glider-design-cost", "-")}
            ${kpiCard("Glidermasse", "glider-design-mass", "-")}
            ${kpiCard("Gleitzahl", "glider-design-ratio", "-")}
            ${kpiCard("Dominanter Constraint", "glider-design-issue", "-")}
          </div>

          <section class="panel chart-panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Design-Space</span>
                <h2>Glider S x AR</h2>
              </div>
              <span id="glider-space-summary" class="status-pill">-</span>
            </div>
            <div id="design-space-plot-controls" class="plot-controls"></div>
            <div class="chart-wrap">
              <svg id="design-space-chart" role="img" aria-label="Design-Space Heatmap fuer Fluegelflaeche und Streckung"></svg>
            </div>
          </section>

          <section class="split">
            <div class="panel chart-panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Profile</span>
                  <h2>Mach, TAS, Re</h2>
                </div>
              </div>
              <div id="glider-profile-plot-controls" class="plot-controls"></div>
              <div class="chart-wrap">
                <svg id="glider-profile-chart" role="img" aria-label="Glider Leistungswerte ueber Hoehe"></svg>
              </div>
            </div>
            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Massen</span>
                  <h2>Glider Breakdown</h2>
                </div>
              </div>
              <div id="glider-mass-breakdown" class="bars"></div>
            </div>
          </section>
        </section>

        <section id="tab-calculation" class="tab-panel" data-tab-panel="calculation">
          <section class="panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Formeln</span>
                <h2>Berechnungsmodell</h2>
              </div>
              <span class="status-pill">Vorentwurf</span>
            </div>
            <div class="formula-grid">
              ${formulaCard(
                "Atmosphaere",
                String.raw`T(z)=T_b+L\,(z-z_b)\qquad \rho(z)=\frac{p(z)\,M_{\mathrm{air}}}{R\,T(z)}`,
                "ISA-Schichten liefern Temperatur, Druck und Dichte je Hoehe."
              )}
              ${formulaCard(
                "Gasmenge",
                String.raw`n=\frac{p_0\,V_0}{R\,T_0}\qquad V(z)=\frac{n\,R\,T(z)}{p(z)}`,
                "Startfuellung bestimmt die Stoffmenge; in der Hoehe expandiert das Gas ideal."
              )}
              ${formulaCard(
                "Ballongeometrie",
                String.raw`V=\frac{\pi}{6}d^3\qquad d=\sqrt[3]{\frac{6V}{\pi}}`,
                "Der Ballon wird als Kugel angenaehert."
              )}
              ${formulaCard(
                "Nettoauftrieb",
                String.raw`m_{\mathrm{frei}}(z)=\rho_{\mathrm{air}}(z)V(z)-m_{\mathrm{gas}}-m_{\mathrm{dry}}(1+s)`,
                "Freier Auftrieb wird als Massenaequivalent in kg ausgewiesen."
              )}
              ${formulaCard(
                "Aufstiegsrate",
                String.raw`v(z)=\sqrt{\frac{2\,m_{\mathrm{frei}}(z)\,g_0}{C_d\,\rho_{\mathrm{air}}(z)\,A(z)}}`,
                "Terminalgeschwindigkeit aus Auftrieb und quadratischem Widerstand."
              )}
              ${formulaCard(
                "Zielfunktion",
                String.raw`C_{\mathrm{total}}=C_{\mathrm{ballon}}+C_{\mathrm{handling}}+V_0\,C_{\mathrm{gas/m^3}}`,
                "Optimizer nutzt das glatte lineare Gas-Kostenmodell; Package-Kosten werden separat ausgewiesen."
              )}
              ${formulaCard(
                "Winddrift",
                String.raw`x=v_{\mathrm{tail}}t\qquad y=v_{\mathrm{cross}}t\qquad r=\sqrt{x^2+y^2}`,
                "Ruecken- und Seitenwind werden als konstante horizontale Driftkomponenten gerechnet."
              )}
              ${formulaCard(
                "Glider-Polare",
                String.raw`C_D=C_{D0}+\frac{C_L^2}{\pi e AR}\qquad E_{\max}=\frac{1}{2}\sqrt{\frac{\pi e AR}{C_{D0}}}`,
                "Phase 2 nutzt eine Parabelpolare fuer die erste Design-Space-Auswertung."
              )}
              ${formulaCard(
                "Gleitflug je Hoehe",
                String.raw`V=\sqrt{\frac{2W}{\rho S C_L}}\qquad M=\frac{V}{a}\qquad Re=\frac{\rho V\bar{c}}{\mu}`,
                "Machzahl, Reynolds-Zahl und dynamischer Druck werden entlang der Hoehe geprueft."
              )}
            </div>
          </section>

          <section class="split">
            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Schritte</span>
                  <h2>Aktuelle Auslegung</h2>
                </div>
              </div>
              <div id="calculation-steps" class="step-list"></div>
            </div>
            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Samples</span>
                  <h2>Flugbahnwerte</h2>
                </div>
              </div>
              <div id="trajectory-samples" class="table-wrap"></div>
            </div>
          </section>
        </section>

        <section id="tab-models" class="tab-panel" data-tab-panel="models">
          <section class="panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Modelle</span>
                <h2>Annahmen und Katalogwerte</h2>
              </div>
            </div>
            <div id="model-visuals"></div>
          </section>

          <section class="panel model-panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">JSON</span>
                <h2>Bibliothek bearbeiten</h2>
              </div>
              <div class="actions">
                <button id="apply-models" type="button">Anwenden</button>
                <button id="reset-models" type="button" class="secondary">Reset</button>
              </div>
            </div>
            <textarea id="model-editor" spellcheck="false"></textarea>
            <p id="model-message" class="message" role="status"></p>
          </section>
        </section>

        <section id="tab-sources" class="tab-panel" data-tab-panel="sources">
          <section class="panel source-panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Quellen</span>
                <h2>Ballonmodelle als Datenpunkte</h2>
              </div>
              <span class="status-pill">interaktiv</span>
            </div>
            <div id="source-plot-controls" class="source-controls"></div>
            <div class="source-plot-layout">
              <div class="source-chart-wrap">
                <svg id="source-scatter-chart" role="img" aria-label="Quellenplot der Ballonmodelle"></svg>
              </div>
              <div id="source-legend" class="source-legend"></div>
            </div>
            <div id="source-model-table" class="table-wrap"></div>
          </section>

          <section class="panel source-panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Belege</span>
                <h2>Verwendete Datenquellen</h2>
              </div>
            </div>
            <div id="catalog-source-list"></div>
          </section>
        </section>

        <section id="tab-validation" class="tab-panel" data-tab-panel="validation">
          <section class="panel">
            <div class="section-heading">
              <div>
                <span class="eyebrow">Validierung</span>
                <h2>Modellguete und Grenzen</h2>
              </div>
              <span id="validation-state" class="status-pill">-</span>
            </div>
            <div id="validation-summary"></div>
          </section>

          <section class="split">
            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Checks</span>
                  <h2>Plausibilitaet</h2>
                </div>
              </div>
              <div id="validation-checks" class="check-list"></div>
            </div>
            <div class="panel">
              <div class="section-heading">
                <div>
                  <span class="eyebrow">Grenzen</span>
                  <h2>Nicht abgedeckt</h2>
                </div>
              </div>
              <div id="validation-limits"></div>
            </div>
          </section>
        </section>
      </section>
    </section>
  `;

  bindInputs();
  bindPlotControlEvents();
  updateTabState();
}

function requireAppRoot(): HTMLDivElement {
  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) {
    throw new Error("App root not found");
  }
  return root;
}

function bindInputs(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTab = button.dataset.tab as ActiveTab;
      updateTabState();
    });
  });

  document.querySelectorAll<HTMLInputElement>("[data-field]").forEach((input) => {
    input.addEventListener("input", () => {
      const field = input.dataset.field as keyof MissionParameters;
      mission = {
        ...mission,
        [field]: Number(input.value)
      };
      updateOutputs();
    });
  });

  document.querySelectorAll<HTMLSelectElement>("[data-select-field]").forEach((select) => {
    select.addEventListener("change", () => {
      const field = select.dataset.selectField as keyof MissionParameters;
      mission = {
        ...mission,
        [field]: select.value
      };
      updateOutputs();
    });
  });

  document.querySelector<HTMLSelectElement>("#atmosphere-select")?.addEventListener("change", (event) => {
    mission = {
      ...mission,
      atmosphereId: (event.target as HTMLSelectElement).value
    };
    updateOutputs();
  });

  document.querySelectorAll<HTMLInputElement>("[data-candidate]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      mission = {
        ...mission,
        candidateGasIds: checkedValues("gas"),
        candidateMaterialIds: checkedValues("material"),
        candidateBalloonIds: checkedValues("balloon")
      };
      updateOutputs();
    });
  });

  const editor = document.querySelector<HTMLTextAreaElement>("#model-editor");
  if (editor) {
    editor.value = JSON.stringify(catalog, null, 2);
  }

  document.querySelector<HTMLButtonElement>("#apply-models")?.addEventListener("click", () => {
    const message = document.querySelector<HTMLParagraphElement>("#model-message");
    try {
      const parsed = JSON.parse(editor?.value ?? "") as ModelCatalog;
      validateCatalog(parsed);
      catalog = parsed;
      mission = {
        ...mission,
        atmosphereId: parsed.atmospheres[0]?.id ?? mission.atmosphereId,
        gliderBuildClassId: parsed.buildClasses[0]?.id ?? mission.gliderBuildClassId,
        candidateGasIds: parsed.gases.map((gas) => gas.id),
        candidateMaterialIds: parsed.materials.map((material) => material.id),
        candidateBalloonIds: parsed.balloons.map((balloon) => balloon.id)
      };
      activeTab = "models";
      renderShell();
      updateOutputs();
    } catch (error) {
      if (message) {
        message.textContent = error instanceof Error ? error.message : "Modellbibliothek ungueltig.";
      }
    }
  });

  document.querySelector<HTMLButtonElement>("#reset-models")?.addEventListener("click", () => {
    catalog = structuredClone(defaultCatalog);
    mission = structuredClone(defaultMission);
    activeTab = "models";
    renderShell();
    updateOutputs();
  });
}

function bindPlotControlEvents(): void {
  if (delegatedPlotEventsBound) {
    return;
  }

  appRoot.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) {
      return;
    }

    if (target.matches("[data-axis-field]")) {
      const plotId = target.dataset.plotId as PlotId | undefined;
      const field = target.dataset.axisField as AxisField | undefined;
      if (!plotId || !field) {
        return;
      }
      plotAxisState = {
        ...plotAxisState,
        [plotId]: {
          ...plotAxisState[plotId],
          [field]: parseAxisInput(target.value)
        }
      };
      renderPlotsOnly();
      return;
    }

    if (target.matches("[data-profile-metric]")) {
      gliderProfileMetric = target.value as GliderProfileMetric;
      plotAxisState = {
        ...plotAxisState,
        gliderProfile: emptyAxisState()
      };
      renderPlotsOnly();
    }
  });

  appRoot.addEventListener("click", (event) => {
    const button = event.target instanceof HTMLElement ? event.target.closest<HTMLButtonElement>("[data-axis-reset]") : null;
    if (!button) {
      return;
    }
    const plotId = button.dataset.axisReset as PlotId | undefined;
    if (!plotId) {
      return;
    }
    plotAxisState = {
      ...plotAxisState,
      [plotId]: emptyAxisState()
    };
    renderPlotsOnly();
  });

  delegatedPlotEventsBound = true;
}

function renderPlotsOnly(): void {
  const best = report.best;
  const bestGlider = best?.gliderDesign ?? report.bestGlider;
  renderTrajectory(best?.simulation.trajectory ?? []);
  renderGlideTrajectory(bestGlider);
  renderDesignSpace(report.gliderDesignSpace, best?.gliderDesign ?? null);
  renderGliderProfile(bestGlider);
  renderSourceExplorer();
}

function updateOutputs(): void {
  report = optimizeMission(catalog, mission);
  const best = report.best;
  const bestGlider = best?.gliderDesign ?? report.bestGlider;
  const totalSeconds = best ? best.simulation.elapsedSeconds + best.gliderDesign.totalElapsedSeconds : 0;

  setText("#candidate-count", `${report.candidates.length} Setups`);
  setText("#total-cost", best ? formatCurrency(best.totalCostEur) : "Keine Loesung");
  setText(
    "#best-setup",
    best ? `${best.balloonName}, ${best.materialName}, ${best.gasName}, ${best.gliderName}` : "Nicht machbar"
  );
  setText("#launch-volume", best ? `${formatNumber(best.launchVolumeM3, 2)} m3` : "-");
  setText("#flight-time", best ? `${formatNumber(totalSeconds / 60, 1)} min` : "-");
  setText("#avg-rate", best ? `${formatNumber(best.simulation.averageAscentRateMps, 2)} m/s` : "-");
  setText("#launch-rate", best ? `${formatNumber(best.simulation.launchAscentRateMps, 2)} m/s` : "-");
  setText("#burst-margin", best ? `${formatNumber(best.simulation.burstMarginM, 2)} m` : "-");
  setText("#free-lift", best ? `${formatNumber(best.simulation.freeLiftKg, 2)} kg` : "-");
  setText("#horizontal-drift", best ? `${formatNumber(best.simulation.horizontalDriftM / 1000, 2)} km` : "-");
  setText("#wind-vector", best ? `${formatNumber(best.simulation.horizontalWindMps, 1)} m/s` : "-");
  setText("#glider-status", bestGlider ? bestGlider.status.toUpperCase() : "-");
  setText("#glide-range", bestGlider ? `${formatNumber(bestGlider.groundRangeM / 1000, 1)} km` : "-");
  setText("#glide-margin", bestGlider ? `${formatNumber(bestGlider.rangeMarginM / 1000, 1)} km` : "-");
  setText("#glide-mach", bestGlider ? `${formatNumber(bestGlider.maxMach, 2)}` : "-");
  setText("#glide-re", bestGlider ? `${formatNumber(bestGlider.minReynolds, 0)}` : "-");
  setText("#glide-time", bestGlider ? `${formatNumber(bestGlider.totalElapsedSeconds / 60, 1)} min` : "-");
  setText("#glide-lateral", bestGlider ? `${formatNumber(bestGlider.lateralDriftM / 1000, 1)} km` : "-");
  setText("#glider-design-cost", bestGlider ? formatCurrency(bestGlider.cost.totalEur) : "-");
  setText("#glider-design-mass", bestGlider ? `${formatNumber(bestGlider.mass.launchMassKg, 2)} kg` : "-");
  setText("#glider-design-ratio", bestGlider ? `${formatNumber(bestGlider.aerodynamics.bestGlideRatio, 1)}` : "-");
  setText("#glider-design-issue", bestGlider ? bestGlider.dominantIssue : "-");
  setText(
    "#glider-space-summary",
    `${report.gliderDesignSpace.feasibleCount}/${report.gliderDesignSpace.points.length} Designs`
  );
  setText("#feasibility-badge", best ? "Machbar" : "Keine Loesung");

  renderTrajectory(best?.simulation.trajectory ?? []);
  renderGlideTrajectory(bestGlider);
  renderCostBars(best);
  renderCandidateTable(report);
  renderCalculation(best);
  renderDesignSpace(report.gliderDesignSpace, best?.gliderDesign ?? null);
  renderGliderProfile(bestGlider);
  renderGliderMassBreakdown(bestGlider);
  renderModelVisuals();
  renderSourceExplorer();
  renderValidation(report, best);
  updateTabState();
}

function updateTabState(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) => {
    const selected = button.dataset.tab === activeTab;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
  });

  document.querySelectorAll<HTMLElement>("[data-tab-panel]").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.tabPanel === activeTab);
  });
}

function renderTrajectory(points: TrajectoryPoint[]): void {
  const svg = document.querySelector<SVGSVGElement>("#trajectory-chart");
  if (!svg) {
    return;
  }

  const width = 900;
  const height = 320;
  const pad = { top: 24, right: 28, bottom: 42, left: 58 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const autoX: [number, number] = [
    0,
    Math.max(1, ...points.map((point) => point.elapsedSeconds / 60), mission.maxDurationMin)
  ];
  const autoY: [number, number] = [
    0,
    Math.max(1, mission.targetAltitudeM, ...points.map((point) => point.altitudeM))
  ];
  renderPlotAxisControls("#trajectory-plot-controls", "trajectory", "Zeit", "Hoehe", "min", "m");

  if (points.length === 0) {
    svg.innerHTML = `<text x="${width / 2}" y="${height / 2}" text-anchor="middle">Keine gueltige Flugbahn</text>`;
    return;
  }

  const xDomain = resolveAxisDomain("trajectory", "x", autoX);
  const yDomain = resolveAxisDomain("trajectory", "y", autoY);
  const x = (minutes: number) => scaleLinear(minutes, xDomain, pad.left, width - pad.right);
  const y = (altitude: number) => scaleLinear(altitude, yDomain, height - pad.bottom, pad.top);
  const path = points.map((point) => `${x(point.elapsedSeconds / 60)},${y(point.altitudeM)}`).join(" ");
  const targetY = y(mission.targetAltitudeM);
  const clipId = "clip-trajectory";

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    <defs>${clipRect(clipId, width, height, pad)}</defs>
    ${chartGridTicks(
      xDomain,
      yDomain,
      x,
      y,
      width,
      height,
      pad,
      (value) => formatNumber(value, 0),
      (value) => formatNumber(value, 0)
    )}
    ${isInsideDomain(mission.targetAltitudeM, yDomain)
      ? `<line x1="${pad.left}" y1="${targetY}" x2="${width - pad.right}" y2="${targetY}" class="target-line"></line>`
      : ""}
    <polyline points="${path}" class="trajectory-line" clip-path="url(#${clipId})"></polyline>
    ${sampledPoints(points)
      .map(
        (point) => `
          <circle cx="${x(point.elapsedSeconds / 60)}" cy="${y(point.altitudeM)}" r="3.6" class="plot-point" clip-path="url(#${clipId})">
            <title>${escapeHtml(
              `t=${formatNumber(point.elapsedSeconds / 60, 1)} min, h=${formatNumber(point.altitudeM, 0)} m, v=${formatNumber(
                point.ascentRateMps,
                2
              )} m/s`
            )}</title>
          </circle>
        `
      )
      .join("")}
    <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" class="axis"></line>
    <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" class="axis"></line>
    ${axisLabel(pad.left, height - 14, "Zeit [min]")}
    ${axisLabel(18, pad.top + 12, "Hoehe [m]")}
  `;
}

function renderGlideTrajectory(glider: GliderDesignResult | null | undefined): void {
  const svg = document.querySelector<SVGSVGElement>("#glide-chart");
  if (!svg) {
    return;
  }

  const width = 900;
  const height = 320;
  const pad = { top: 24, right: 28, bottom: 46, left: 62 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const points = glider?.trajectory ?? [];
  const releaseDownrangeM = glider?.releaseDownrangeM ?? 0;
  const relativeRange = (point: (typeof points)[number]) => point.groundRangeM - releaseDownrangeM;
  const autoX: [number, number] = [
    Math.min(0, ...points.map((point) => relativeRange(point) / 1000)),
    Math.max(1, mission.glideRangeRequiredM / 1000, ...points.map((point) => relativeRange(point) / 1000))
  ];
  const autoY: [number, number] = [
    Math.min(mission.glideEndAltitudeM, ...points.map((point) => point.altitudeM), 0),
    Math.max(1, mission.targetAltitudeM, ...points.map((point) => point.altitudeM))
  ];
  renderPlotAxisControls("#glide-plot-controls", "glide", "Reichweite", "Hoehe", "km", "m");

  if (!glider || points.length === 0) {
    svg.innerHTML = `<text x="${width / 2}" y="${height / 2}" text-anchor="middle">Keine Glider-Flugbahn</text>`;
    return;
  }

  const xDomain = resolveAxisDomain("glide", "x", autoX);
  const yDomain = resolveAxisDomain("glide", "y", autoY);
  const x = (rangeKm: number) => scaleLinear(rangeKm, xDomain, pad.left, width - pad.right);
  const y = (altitudeM: number) => scaleLinear(altitudeM, yDomain, height - pad.bottom, pad.top);
  const path = points.map((point) => `${x(relativeRange(point) / 1000)},${y(point.altitudeM)}`).join(" ");
  const requiredX = x(mission.glideRangeRequiredM / 1000);
  const clipId = "clip-glide";

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    <defs>${clipRect(clipId, width, height, pad)}</defs>
    ${chartGridTicks(
      xDomain,
      yDomain,
      x,
      y,
      width,
      height,
      pad,
      (value) => formatNumber(value, 0),
      (value) => formatNumber(value, 0)
    )}
    ${isInsideDomain(mission.glideRangeRequiredM / 1000, xDomain)
      ? `<line x1="${requiredX}" y1="${pad.top}" x2="${requiredX}" y2="${height - pad.bottom}" class="target-line"></line>`
      : ""}
    <polyline points="${path}" class="trajectory-line glide-line" clip-path="url(#${clipId})"></polyline>
    ${sampledPoints(points)
      .map(
        (point) => `
          <circle cx="${x(relativeRange(point) / 1000)}" cy="${y(point.altitudeM)}" r="3.6" class="plot-point glide-point" clip-path="url(#${clipId})">
            <title>${escapeHtml(
              `R=${formatNumber(relativeRange(point) / 1000, 1)} km, h=${formatNumber(point.altitudeM, 0)} m, TAS=${formatNumber(
                point.trueAirspeedMps,
                0
              )} m/s, M=${formatNumber(point.mach, 2)}`
            )}</title>
          </circle>
        `
      )
      .join("")}
    <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" class="axis"></line>
    <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" class="axis"></line>
    ${axisLabel(width / 2 - 40, height - 14, "Reichweite [km]")}
    ${axisLabel(18, pad.top + 12, "Hoehe [m]")}
  `;
}

function renderDesignSpace(space: OptimizationReport["gliderDesignSpace"], selectedGlider: GliderDesignResult | null): void {
  const svg = document.querySelector<SVGSVGElement>("#design-space-chart");
  if (!svg) {
    return;
  }

  const width = 900;
  const height = 340;
  const pad = { top: 24, right: 28, bottom: 50, left: 68 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  renderPlotAxisControls("#design-space-plot-controls", "designSpace", "Fluegelflaeche S", "Streckung AR", "m2", "-");

  if (space.points.length === 0 || space.wingAreasM2.length === 0 || space.aspectRatios.length === 0) {
    svg.innerHTML = `<text x="${width / 2}" y="${height / 2}" text-anchor="middle">Kein Design-Space ohne gueltigen Glider</text>`;
    return;
  }

  const areaMin = Math.min(...space.wingAreasM2);
  const areaMax = Math.max(...space.wingAreasM2);
  const arMin = Math.min(...space.aspectRatios);
  const arMax = Math.max(...space.aspectRatios);
  const xDomain = resolveAxisDomain("designSpace", "x", expandedDomain([areaMin, areaMax]));
  const yDomain = resolveAxisDomain("designSpace", "y", expandedDomain([arMin, arMax]));
  const metricValues = space.points.map((point) => designSpaceMetricValue(point));
  const metricDomain = expandedDomain(metricValues.filter(Number.isFinite));
  const areaStep = gridStep(space.wingAreasM2, xDomain);
  const arStep = gridStep(space.aspectRatios, yDomain);
  const x = (area: number) => scaleLinear(area, xDomain, pad.left, width - pad.right);
  const y = (ar: number) => scaleLinear(ar, yDomain, height - pad.bottom, pad.top);
  const clipId = "clip-design-space";

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    <defs>${clipRect(clipId, width, height, pad)}</defs>
    ${chartGridTicks(
      xDomain,
      yDomain,
      x,
      y,
      width,
      height,
      pad,
      (value) => formatNumber(value, value >= 10 ? 1 : 2),
      (value) => formatNumber(value, 1)
    )}
    <g clip-path="url(#${clipId})">
      ${space.points
        .map((point) => {
          const x0 = x(point.wingAreaM2 - areaStep / 2);
          const x1 = x(point.wingAreaM2 + areaStep / 2);
          const y0 = y(point.aspectRatio + arStep / 2);
          const y1 = y(point.aspectRatio - arStep / 2);
          const ratio =
            metricDomain[1] - metricDomain[0] <= 1e-9
              ? 0.75
              : (designSpaceMetricValue(point) - metricDomain[0]) / (metricDomain[1] - metricDomain[0]);
          const fill = designSpaceColor(point.status, ratio);
          return `
            <rect
              x="${Math.min(x0, x1) + 1}"
              y="${Math.min(y0, y1) + 1}"
              width="${Math.max(2, Math.abs(x1 - x0) - 2)}"
              height="${Math.max(2, Math.abs(y1 - y0) - 2)}"
              class="heat-cell"
              fill="${fill}"
            >
              <title>${escapeHtml(
                `S=${formatNumber(point.wingAreaM2, 2)} m2, AR=${formatNumber(point.aspectRatio, 1)}, R=${formatNumber(
                  point.groundRangeM / 1000,
                  1
                )} km, Zeit=${formatNumber(point.flightTimeSeconds / 60, 1)} min, ${formatCurrency(
                  point.totalCostEur ?? point.gliderCostEur ?? 0
                )}, ${point.dominantIssue}`
              )}</title>
            </rect>
          `;
        })
        .join("")}
      ${
        selectedGlider
          ? `<circle cx="${x(selectedGlider.design.wingAreaM2)}" cy="${y(
              selectedGlider.design.aspectRatio
            )}" r="7" class="design-current"></circle>`
          : ""
      }
    </g>
    <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" class="axis"></line>
    <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" class="axis"></line>
    ${axisLabel(width / 2 - 52, height - 14, "Fluegelflaeche S [m2]")}
    ${axisLabel(18, pad.top + 12, "Streckung AR")}
    ${axisLabel(width - 280, pad.top + 14, `Farbe: ${designSpaceMetricLabel(mission.gliderHeatmapMetric)}`)}
  `;
}

function renderGliderProfile(glider: GliderDesignResult | null | undefined): void {
  const svg = document.querySelector<SVGSVGElement>("#glider-profile-chart");
  if (!svg) {
    return;
  }

  const points = glider?.trajectory.filter((point) => point.phase === "glide") ?? [];
  const width = 900;
  const height = 320;
  const pad = { top: 24, right: 70, bottom: 42, left: 62 };
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const metric = profileMetricDefinition(gliderProfileMetric);
  const autoX = expandedDomain(points.map((point) => point.altitudeM));
  const autoY =
    gliderProfileMetric === "normalized"
      ? ([0, 1] as [number, number])
      : expandedDomain(points.map((point) => metric.value(point)));
  renderGliderProfileControls(metric);

  if (!glider || points.length === 0) {
    svg.innerHTML = `<text x="${width / 2}" y="${height / 2}" text-anchor="middle">Keine Glider-Profildaten</text>`;
    return;
  }

  const xDomain = resolveAxisDomain("gliderProfile", "x", autoX);
  const yDomain = resolveAxisDomain("gliderProfile", "y", autoY);
  const x = (altitudeM: number) => scaleLinear(altitudeM, xDomain, pad.left, width - pad.right);
  const y = (value: number) => scaleLinear(value, yDomain, height - pad.bottom, pad.top);
  const clipId = "clip-glider-profile";
  const series =
    gliderProfileMetric === "normalized" ? normalizedProfileSeries(points) : [singleProfileSeries(points, metric)];

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    <defs>${clipRect(clipId, width, height, pad)}</defs>
    ${chartGridTicks(
      xDomain,
      yDomain,
      x,
      y,
      width,
      height,
      pad,
      (value) => formatNumber(value, 0),
      metric.format
    )}
    <g clip-path="url(#${clipId})">
      ${series
        .map(
          (item) => `
            <polyline points="${item.points.map((point) => `${x(point.altitudeM)},${y(point.value)}`).join(" ")}" class="${item.className}"></polyline>
          `
        )
        .join("")}
      ${sampledPoints(points)
        .map((point) => {
          const value = gliderProfileMetric === "normalized" ? point.trueAirspeedMps / maxMetric(points, (item) => item.trueAirspeedMps) : metric.value(point);
          return `
            <circle cx="${x(point.altitudeM)}" cy="${y(value)}" r="3.4" class="plot-point" >
              <title>${escapeHtml(
                `h=${formatNumber(point.altitudeM, 0)} m, TAS=${formatNumber(point.trueAirspeedMps, 0)} m/s, M=${formatNumber(
                  point.mach,
                  2
                )}, Re=${formatNumber(point.reynolds, 0)}, q=${formatNumber(point.dynamicPressurePa, 0)} Pa, E=${formatNumber(
                  point.glideRatio,
                  1
                )}`
              )}</title>
            </circle>
          `;
        })
        .join("")}
    </g>
    <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" class="axis"></line>
    <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" class="axis"></line>
    ${axisLabel(width / 2 - 40, height - 14, "Hoehe [m]")}
    ${axisLabel(18, pad.top + 12, metric.axisLabel)}
    ${series
      .map((item, index) => axisLabel(width - 92, pad.top + 18 + index * 18, item.label))
      .join("")}
  `;
}

function renderGliderMassBreakdown(glider: GliderDesignResult | null | undefined): void {
  const container = document.querySelector<HTMLDivElement>("#glider-mass-breakdown");
  if (!container) {
    return;
  }
  if (!glider) {
    container.innerHTML = `<p class="empty">Kein Gliderdesign vorhanden.</p>`;
    return;
  }

  const rows = [
    { label: "Payload", value: glider.mass.payloadKg, color: "var(--accent)" },
    { label: "Wing", value: glider.mass.wingMassKg, color: "var(--info)" },
    { label: "Tail", value: glider.mass.tailMassKg, color: "var(--warning)" },
    { label: "Fuselage", value: glider.mass.fuselageMassKg, color: "var(--danger)" },
    { label: "Avionics", value: glider.mass.avionicsMassKg + glider.mass.actuatorsMassKg, color: "#667085" },
    { label: "Margin", value: glider.mass.marginMassKg, color: "#111827" }
  ];
  const max = Math.max(...rows.map((row) => row.value), 1e-9);

  container.innerHTML = rows
    .map(
      (row) => `
        <div class="bar-row">
          <span>${row.label}</span>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${(row.value / max) * 100}%; background: ${row.color}"></div>
          </div>
          <strong>${formatNumber(row.value, 2)} kg</strong>
        </div>
      `
    )
    .join("");
}

function renderCostBars(best: OptimizationCandidate | null): void {
  const container = document.querySelector<HTMLDivElement>("#cost-bars");
  if (!container) {
    return;
  }
  if (!best) {
    container.innerHTML = `<p class="empty">Keine machbare Kombination fuer die aktuellen Constraints.</p>`;
    return;
  }

  const rows = [
    { label: "Ballon", value: best.cost.balloonEur, color: "var(--accent)" },
    { label: "Gas", value: best.cost.gasEur, color: "var(--danger)" },
    { label: "Glider", value: best.cost.gliderEur ?? 0, color: "var(--info)" }
  ];
  const max = Math.max(...rows.map((row) => row.value));

  container.innerHTML = rows
    .map(
      (row) => `
        <div class="bar-row">
          <span>${row.label}</span>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${(row.value / max) * 100}%; background: ${row.color}"></div>
          </div>
          <strong>${formatCurrency(row.value)}</strong>
        </div>
      `
    )
    .join("");
}

function renderCandidateTable(currentReport: OptimizationReport): void {
  const body = document.querySelector<HTMLTableSectionElement>("#candidate-table");
  if (!body) {
    return;
  }

  const rows = currentReport.candidates.slice(0, 8);
  if (rows.length === 0) {
    body.innerHTML = `
      <tr>
        <td colspan="4">
          Keine gueltigen Kandidaten. ${escapeHtml(currentReport.rejected.slice(0, 2).join(" "))}
        </td>
      </tr>
    `;
    return;
  }

  body.innerHTML = rows
    .map(
      (candidate) => `
        <tr>
          <td>${escapeHtml(candidate.balloonName)}<br><small>${escapeHtml(candidate.materialName)} / ${escapeHtml(
            candidate.gliderName ?? "-"
          )}</small></td>
          <td>${formatCurrency(candidate.totalCostEur)}</td>
          <td>${formatNumber((candidate.simulation.elapsedSeconds + candidate.gliderDesign.totalElapsedSeconds) / 60, 1)} min</td>
          <td>${escapeHtml(candidate.gasName)}<br><small>${formatNumber(candidate.launchVolumeM3, 2)} m3</small></td>
        </tr>
      `
    )
    .join("");
}

function renderCalculation(best: OptimizationCandidate | null): void {
  const steps = document.querySelector<HTMLDivElement>("#calculation-steps");
  const samples = document.querySelector<HTMLDivElement>("#trajectory-samples");
  if (!steps || !samples) {
    return;
  }

  if (!best) {
    steps.innerHTML = `<p class="empty">Keine machbare Kombination. Die Details stehen im Validierungs-Tab.</p>`;
    samples.innerHTML = `<p class="empty">Keine Flugbahn vorhanden.</p>`;
    return;
  }

  const selected = resolveSelectedModels(best);
  const atmosphere = catalog.atmospheres.find((item) => item.id === mission.atmosphereId);
  if (!selected || !atmosphere) {
    steps.innerHTML = `<p class="empty">Ausgewaehlte Modelle konnten nicht aufgeloest werden.</p>`;
    samples.innerHTML = `<p class="empty">Keine Flugbahn vorhanden.</p>`;
    return;
  }

  const ground = sampleAtmosphere(atmosphere, 0);
  const gasMoles = (ground.pressurePa * best.launchVolumeM3) / (R_UNIVERSAL * ground.temperatureK);
  const effectiveMolarMassKgPerMol = effectiveGasMolarMass(selected.gas);
  const dryMassWithMarginKg = best.simulation.dryMassKg * (1 + mission.safetyMarginPct / 100);
  const groundDisplacedMassKg = ground.densityKgM3 * best.launchVolumeM3;
  const crossSectionM2 = Math.PI * Math.pow(best.simulation.launchDiameterM / 2, 2);
  const dz = Math.max(1, mission.targetAltitudeM / INTEGRATION_STEPS);

  steps.innerHTML = `
    ${valueGrid([
      ["Setup", `${selected.balloon.name} / ${selected.material.name} / ${selected.gas.name}`],
      ["Glider", `${selected.gliderDesign.buildClass.name} / ${selected.gliderDesign.id}`],
      ["Startvolumen V0", `${formatNumber(best.launchVolumeM3, 3)} m3`],
      ["Startdurchmesser d0", `${formatNumber(best.simulation.launchDiameterM, 2)} m`],
      ["Atmosphaere p0", `${formatNumber(ground.pressurePa, 0)} Pa`],
      ["Atmosphaere T0", `${formatNumber(ground.temperatureK, 2)} K`],
      ["Atmosphaere rho0", `${formatNumber(ground.densityKgM3, 3)} kg/m3`],
      ["Gasmenge n", `${formatNumber(gasMoles, 1)} mol`],
      ["eff. molare Gasmasse", `${formatNumber(effectiveMolarMassKgPerMol * 1000, 2)} g/mol`],
      ["Gasmasse", `${formatNumber(best.simulation.gasMassKg, 3)} kg`],
      ["Trockenmasse", `${formatNumber(best.simulation.dryMassKg, 3)} kg`],
      ["Ballonmasse inkl. Material", `${formatNumber(selected.materializedBalloon.massKg, 3)} kg`],
      ["Berstdiameter inkl. Material", `${formatNumber(selected.materializedBalloon.burstDiameterM, 2)} m`],
      [
        "zulaessige Startfuellung",
        `${formatNumber(sphereVolumeFromDiameter(selected.materializedBalloon.minLaunchDiameterM), 2)}-${formatNumber(
          sphereVolumeFromDiameter(selected.materializedBalloon.maxLaunchDiameterM),
          2
        )} m3`
      ],
      ["Trockenmasse mit Marge", `${formatNumber(dryMassWithMarginKg, 3)} kg`],
      ["verdr. Luftmasse am Start", `${formatNumber(groundDisplacedMassKg, 3)} kg`],
      ["freier Auftrieb am Start", `${formatNumber(best.simulation.freeLiftKg, 3)} kg`],
      ["Rueckenwind", `${formatNumber(mission.tailwindMps, 1)} m/s`],
      ["Seitenwind", `${formatNumber(mission.crosswindMps, 1)} m/s`],
      ["Drift in Flugrichtung", `${formatNumber(best.simulation.downrangeDriftM / 1000, 2)} km`],
      ["Seitendrift", `${formatNumber(best.simulation.crossrangeDriftM / 1000, 2)} km`],
      ["horizontale Drift", `${formatNumber(best.simulation.horizontalDriftM / 1000, 2)} km`],
      ["Glider-Reichweite", `${formatNumber(selected.gliderDesign.groundRangeM / 1000, 1)} km`],
      ["Reichweitenmarge", `${formatNumber(selected.gliderDesign.rangeMarginM / 1000, 1)} km`],
      ["max. Mach Glider", `${formatNumber(selected.gliderDesign.maxMach, 2)}`],
      ["min. Re Glider", `${formatNumber(selected.gliderDesign.minReynolds, 0)}`],
      ["Querschnitt A", `${formatNumber(crossSectionM2, 3)} m2`],
      ["mittlere Schrittweite dz", `${formatNumber(dz, 1)} m`],
      ["Integrationsschritte", `${INTEGRATION_STEPS}`],
      ["Binaere Suchschritte", `${BINARY_SEARCH_STEPS}`],
      ["Ballonkosten", formatCurrency(best.cost.balloonEur)],
      ["Gaskosten Smooth", formatCurrency(best.cost.gasEur)],
      [
        "Gaskosten Package",
        best.simulation.gasPackageCostEur === null
          ? "nicht verfuegbar"
          : `${formatCurrency(best.simulation.gasPackageCostEur)} (${best.simulation.gasPackageCount ?? 0}x ${
              best.simulation.gasPackageCostSampleId ?? "-"
            })`
      ],
      [
        "Gaswarnungen",
        best.simulation.gasCostWarnings.length > 0 ? best.simulation.gasCostWarnings.join("; ") : "keine"
      ],
      ["Gliderkosten", formatCurrency(best.cost.gliderEur ?? 0)],
      ["Gesamtkosten", formatCurrency(best.cost.totalEur)]
    ])}
  `;

  samples.innerHTML = trajectorySampleTable(best.simulation.trajectory);
}

function renderModelVisuals(): void {
  const container = document.querySelector<HTMLDivElement>("#model-visuals");
  if (!container) {
    return;
  }

  const atmosphere = catalog.atmospheres.find((item) => item.id === mission.atmosphereId);
  const ground = atmosphere ? sampleAtmosphere(atmosphere, 0) : null;
  const target = atmosphere ? sampleAtmosphere(atmosphere, mission.targetAltitudeM) : null;
  const maxGasCost = Math.max(...catalog.gases.map((gas) => gas.costPerM3Eur), 1);
  const maxBalloonCost = Math.max(...catalog.balloons.map((balloon) => balloon.baseCostEur), 1);
  const maxBurst = Math.max(...catalog.balloons.map((balloon) => balloon.baseBurstDiameterM), 1);

  container.innerHTML = `
    <section class="model-section">
      <h3>Missionsannahmen</h3>
      ${valueGrid([
        ["Nutzlast", `${formatNumber(mission.payloadKg, 2)} kg`],
        ["Zielhoehe", `${formatNumber(mission.targetAltitudeM, 0)} m`],
        ["Max. Aufstieg", `${formatNumber(mission.maxDurationMin, 0)} min`],
        ["Max. Gesamtzeit", `${formatNumber(mission.deliveryTimeMaxMin, 0)} min`],
        ["Gleitmodus", mission.missionMode],
        ["Rigging", `${formatNumber(mission.riggingMassKg, 2)} kg`],
        ["Sicherheitsmarge", `${formatNumber(mission.safetyMarginPct, 0)} %`],
        ["Rueckenwind", `${formatNumber(mission.tailwindMps, 1)} m/s`],
        ["Seitenwind", `${formatNumber(mission.crosswindMps, 1)} m/s`],
        ["Gleitreichweite", `${formatNumber(mission.glideRangeRequiredM / 1000, 1)} km`],
        ["Gleit-Endhoehe", `${formatNumber(mission.glideEndAltitudeM, 0)} m`],
        ["Aktivierungshoehe", `${formatNumber(mission.glideActivationAltitudeM, 0)} m`],
        ["Design Space", `${formatNumber(mission.gliderWingAreaMinM2, 1)}-${formatNumber(mission.gliderWingAreaMaxM2, 1)} m2 / AR ${formatNumber(mission.gliderAspectRatioMin, 1)}-${formatNumber(mission.gliderAspectRatioMax, 1)}`],
        ["TAS Bereich", `${formatNumber(mission.vAirMinMps, 0)}-${formatNumber(mission.vAirMaxMps, 0)} m/s`],
        ["aktive Gase", `${mission.candidateGasIds.length}`],
        ["aktive Materialien", `${mission.candidateMaterialIds.length}`],
        ["aktive Ballons", `${mission.candidateBalloonIds.length}`],
        ["Bauklasse", buildClassName(mission.gliderBuildClassId)]
      ])}
    </section>

    <section class="model-section">
      <h3>Physikalische Konstanten</h3>
      ${valueGrid([
        ["g0", `${formatNumber(G0, 5)} m/s2`],
        ["R", `${formatNumber(R_UNIVERSAL, 6)} J/(mol K)`],
        ["M_air", `${formatNumber(MOLAR_MASS_AIR_KG_PER_MOL * 1000, 4)} g/mol`],
        ["Cd Default", "0,47 fuer Katalogballons"],
        ["Ballonform", "Kugelnaeherung"],
        ["Gasmodell", "ideales Gas aus Komponenten, T_gas = T_air"],
        ["Windmodell", "konstante horizontale Komponenten"]
      ])}
    </section>

    <section class="model-section">
      <h3>Aktuelle Atmosphaere</h3>
      ${atmosphere && ground && target
        ? valueGrid([
            ["Modell", atmosphere.name],
            ["Bodendruck", `${formatNumber(ground.pressurePa, 0)} Pa`],
            ["Bodentemperatur", `${formatNumber(ground.temperatureK, 2)} K`],
            ["Bodendichte", `${formatNumber(ground.densityKgM3, 3)} kg/m3`],
            ["Zieldruck", `${formatNumber(target.pressurePa, 0)} Pa`],
            ["Zieltemperatur", `${formatNumber(target.temperatureK, 2)} K`],
            ["Zieldichte", `${formatNumber(target.densityKgM3, 4)} kg/m3`]
          ])
        : `<p class="empty">Keine Atmosphaere ausgewaehlt.</p>`}
      <div class="table-wrap compact">
        <table>
          <thead><tr><th>ISA-Schicht bis</th><th>Lapse Rate</th></tr></thead>
          <tbody>
            ${ISA_LAYERS.map(
              (layer) =>
                `<tr><td>${formatNumber(layer.topM, 0)} m</td><td>${formatNumber(
                  layer.lapseRateKPerM * 1000,
                  2
                )} K/km</td></tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section class="model-section">
      <h3>Gasmodelle</h3>
      <div class="model-card-grid">
        ${catalog.gases.map((gas) => gasModelCard(gas, maxGasCost)).join("")}
      </div>
    </section>

    <section class="model-section">
      <h3>Materialmodelle</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Material</th>
              <th>Masse</th>
              <th>Berstdiameter</th>
              <th>Kosten</th>
              <th>Notiz</th>
            </tr>
          </thead>
          <tbody>
            ${catalog.materials
              .map(
                (material) => `
                  <tr>
                    <td>${escapeHtml(material.name)}</td>
                    <td>${formatNumber(material.massMultiplier, 2)}x</td>
                    <td>${formatNumber(material.burstDiameterMultiplier, 2)}x</td>
                    <td>${formatNumber(material.costMultiplier, 2)}x</td>
                    <td>${escapeHtml(material.notes)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section class="model-section">
      <h3>Glider-Bauklassen</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Bauklasse</th>
              <th>Struktur</th>
              <th>AR max</th>
              <th>t/c min</th>
              <th>CD0</th>
              <th>e</th>
              <th>Kosten</th>
              <th>Machlimit</th>
            </tr>
          </thead>
          <tbody>
            ${catalog.buildClasses
              .map(
                (buildClass) => `
                  <tr>
                    <td>${escapeHtml(buildClass.name)}</td>
                    <td>${escapeHtml(buildClass.structure)}</td>
                    <td>${formatNumber(buildClass.aspectRatioMax, 1)}</td>
                    <td>${formatNumber(buildClass.thicknessRatioMin, 2)}</td>
                    <td>${formatNumber(buildClass.cd0, 3)}</td>
                    <td>${formatNumber(buildClass.oswaldEfficiency, 2)}</td>
                    <td>${formatCurrency(buildClass.fixedCostEur)} + ${formatCurrency(buildClass.costPerKgEur)}/kg + ${formatCurrency(buildClass.costPerM2Eur)}/m2</td>
                    <td>${formatNumber(buildClass.machLimit, 2)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section class="model-section">
      <h3>Ballonmodelle</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ballon</th>
              <th>Masse</th>
              <th>Kosten</th>
              <th>Berstdiameter</th>
              <th>ISO-Abgleich</th>
              <th>Startbereich</th>
              <th>Nutzlast</th>
              <th>Quelle</th>
              <th>Cd</th>
            </tr>
          </thead>
          <tbody>
            ${catalog.balloons
              .map(
                (balloon) => `
                  <tr>
                    <td>${escapeHtml(balloon.name)}</td>
                    <td>${formatNumber(balloon.baseMassKg, 2)} kg</td>
                    <td>
                      ${formatCurrency(balloon.baseCostEur)}
                      ${miniBar(balloon.baseCostEur, maxBalloonCost, "var(--accent)")}
                    </td>
                    <td>
                      ${formatNumber(balloon.baseBurstDiameterM, 2)} m
                      ${miniBar(balloon.baseBurstDiameterM, maxBurst, "var(--info)")}
                    </td>
                    <td>${
                      balloon.isoBurstDiameterMinM === undefined
                        ? "-"
                        : `${escapeHtml(balloon.isoType ?? "ISO")} min ${formatNumber(
                            balloon.isoBurstDiameterMinM,
                            2
                          )} m<br><small>Marge ${formatNumber(
                            balloon.baseBurstDiameterM - balloon.isoBurstDiameterMinM,
                            2
                          )} m</small>`
                    }</td>
                    <td>${formatNumber(balloon.minLaunchDiameterM, 2)}-${formatNumber(
                      balloon.maxLaunchDiameterM,
                      2
                    )} m</td>
                    <td>${formatNumber(balloon.ratedPayloadKg, 2)} kg</td>
                    <td>${escapeHtml(balloon.sourceLabel ?? "-")}<br><small>${escapeHtml(
                      sourceConfidenceLabel(balloon.confidence)
                    )}</small></td>
                    <td>${formatNumber(balloon.dragCoefficient, 2)}</td>
                  </tr>
                `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderSourceExplorer(): void {
  const controls = document.querySelector<HTMLDivElement>("#source-plot-controls");
  const svg = document.querySelector<SVGSVGElement>("#source-scatter-chart");
  const legend = document.querySelector<HTMLDivElement>("#source-legend");
  const modelTable = document.querySelector<HTMLDivElement>("#source-model-table");
  const sourceList = document.querySelector<HTMLDivElement>("#catalog-source-list");

  if (!controls || !svg || !legend || !modelTable || !sourceList) {
    return;
  }

  controls.innerHTML = `
    ${sourcePlotSelect("x", "X-Achse", sourcePlotState.x, sourceMetricOptions())}
    ${sourcePlotSelect("y", "Y-Achse", sourcePlotState.y, sourceMetricOptions())}
    ${sourcePlotSelect("size", "Punktgroesse", sourcePlotState.size, sourceMetricOptions())}
    ${sourcePlotSelect("color", "Punktfarbe", sourcePlotState.color, sourceColorOptions())}
    ${plotAxisControlsHtml(
      "sourceScatter",
      `${sourceMetricByKey(sourcePlotState.x).label} [${sourceMetricByKey(sourcePlotState.x).unit}]`,
      `${sourceMetricByKey(sourcePlotState.y).label} [${sourceMetricByKey(sourcePlotState.y).unit}]`,
      "Quelleplot-Achsen"
    )}
  `;

  controls.querySelectorAll<HTMLSelectElement>("[data-source-plot]").forEach((select) => {
    select.addEventListener("change", () => {
      const field = select.dataset.sourcePlot as keyof SourcePlotState;
      sourcePlotState = {
        ...sourcePlotState,
        [field]: select.value
      } as SourcePlotState;
      if (field === "x" || field === "y") {
        plotAxisState = {
          ...plotAxisState,
          sourceScatter: emptyAxisState()
        };
      }
      renderSourceExplorer();
    });
  });

  renderSourceScatter(svg, legend);
  renderSourceModelTable(modelTable);
  renderCatalogSourceList(sourceList);
}

function renderSourceScatter(svg: SVGSVGElement, legend: HTMLDivElement): void {
  const width = 980;
  const height = 430;
  const pad = { top: 32, right: 34, bottom: 64, left: 76 };
  const xMetric = sourceMetricByKey(sourcePlotState.x);
  const yMetric = sourceMetricByKey(sourcePlotState.y);
  const sizeMetric = sourceMetricByKey(sourcePlotState.size);
  const points = catalog.balloons
    .map((balloon) => ({
      balloon,
      x: xMetric.value(balloon),
      y: yMetric.value(balloon),
      size: sizeMetric.value(balloon),
      cost: balloon.baseCostEur
    }))
    .filter(
      (point): point is { balloon: BalloonModel; x: number; y: number; size: number; cost: number } =>
        isFiniteNumber(point.x) && isFiniteNumber(point.y) && isFiniteNumber(point.size)
    );

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  if (points.length === 0) {
    svg.innerHTML = `<text x="${width / 2}" y="${height / 2}" text-anchor="middle">Keine Ballonpunkte vorhanden</text>`;
    legend.innerHTML = "";
    return;
  }

  const xDomain = resolveAxisDomain("sourceScatter", "x", expandedDomain(points.map((point) => point.x)));
  const yDomain = resolveAxisDomain("sourceScatter", "y", expandedDomain(points.map((point) => point.y)));
  const sizeDomain = expandedDomain(points.map((point) => point.size));
  const x = (value: number) =>
    pad.left + ((value - xDomain[0]) / (xDomain[1] - xDomain[0])) * (width - pad.left - pad.right);
  const y = (value: number) =>
    height - pad.bottom - ((value - yDomain[0]) / (yDomain[1] - yDomain[0])) * (height - pad.top - pad.bottom);
  const radius = (value: number) => 5 + ((value - sizeDomain[0]) / (sizeDomain[1] - sizeDomain[0])) * 13;
  const color = buildSourceColorScale(sourcePlotState.color, catalog.balloons);

  legend.innerHTML = `
    <div class="legend-title">${escapeHtml(color.label)}</div>
    ${color.legendHtml}
    <div class="legend-note">Punktgroesse: ${escapeHtml(sizeMetric.label)}</div>
  `;

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    ${sourceGridTicks(xDomain, yDomain, x, y, width, height, pad, xMetric, yMetric)}
    ${costIsoLines(points, xDomain, yDomain, x, y, width, height, pad, xMetric, yMetric)}
    <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" class="axis"></line>
    <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" class="axis"></line>
    ${axisLabel(width / 2 - 40, height - 18, `${xMetric.label} [${xMetric.unit}]`)}
    ${axisLabel(18, pad.top + 12, `${yMetric.label} [${yMetric.unit}]`)}
    ${points
      .map((point) => {
        const cx = x(point.x);
        const cy = y(point.y);
        const fill = color.colorFor(point.balloon);
        return `
          <circle
            cx="${cx}"
            cy="${cy}"
            r="${radius(point.size)}"
            class="source-point"
            fill="${fill}"
          >
            <title>${escapeHtml(sourceTooltip(point.balloon))}</title>
          </circle>
        `;
      })
      .join("")}
  `;
}

function renderSourceModelTable(container: HTMLDivElement): void {
  const sorted = [...catalog.balloons].sort((a, b) => a.baseMassKg - b.baseMassKg || a.name.localeCompare(b.name));

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Modell</th>
          <th>Quelle</th>
          <th>Vertrauen</th>
          <th>Masse</th>
          <th>Kosten</th>
          <th>Berst</th>
          <th>Platzhoehe</th>
          <th>ISO-Min.</th>
          <th>Kostenmethode</th>
        </tr>
      </thead>
      <tbody>
        ${sorted
          .map(
            (balloon) => `
              <tr>
                <td>${escapeHtml(balloon.name)}<br><small>${escapeHtml(balloon.manufacturer ?? "-")}</small></td>
                <td>${sourceLink(balloon.sourceLabel ?? "Quelle", balloon.sourceUrl)}</td>
                <td>${escapeHtml(sourceConfidenceLabel(balloon.confidence))}</td>
                <td>${formatNumber(balloon.baseMassKg, 2)} kg</td>
                <td>${formatCurrency(balloon.baseCostEur)}</td>
                <td>${formatNumber(balloon.baseBurstDiameterM, 2)} m</td>
                <td>${escapeHtml(formatSourceBurstAltitude(balloon))}</td>
                <td>${
                  balloon.isoBurstDiameterMinM === undefined
                    ? "-"
                    : `${formatNumber(balloon.isoBurstDiameterMinM, 2)} m (${formatNumber(
                        balloon.baseBurstDiameterM - balloon.isoBurstDiameterMinM,
                        2
                      )} m)`
                }</td>
                <td>${escapeHtml(balloon.costMethod ?? "-")}</td>
              </tr>
            `
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function renderCatalogSourceList(container: HTMLDivElement): void {
  const sources = catalog.metadata?.sources ?? [];

  if (sources.length === 0) {
    container.innerHTML = `<p class="empty">Keine Quellenmetadaten im Katalog vorhanden.</p>`;
    return;
  }

  container.innerHTML = `
    <div class="source-card-grid">
      ${sources.map((source) => sourceCard(source)).join("")}
    </div>
  `;
}

function sourceCard(source: CatalogSource): string {
  return `
    <article class="source-card">
      <strong>${sourceLink(source.label, source.url)}</strong>
      <span>${escapeHtml(source.notes)}</span>
      <small>Stand: ${escapeHtml(source.accessed)}</small>
    </article>
  `;
}

function sourceMetricOptions(): { value: SourcePlotMetricKey; label: string }[] {
  return SOURCE_PLOT_METRICS.map((metric) => ({
    value: metric.key,
    label: metric.label
  }));
}

function sourceColorOptions(): { value: SourceColorMode; label: string }[] {
  return [
    { value: "confidence", label: "Datenvertrauen" },
    { value: "sourceKind", label: "Quellentyp" },
    { value: "manufacturer", label: "Hersteller" },
    { value: "isoType", label: "ISO-Typ" },
    ...SOURCE_PLOT_METRICS.map((metric) => ({
      value: metric.key,
      label: metric.label
    }))
  ];
}

function sourcePlotSelect<T extends string>(
  field: keyof SourcePlotState,
  label: string,
  value: T,
  options: { value: T; label: string }[]
): string {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <select data-source-plot="${field}">
        ${options
          .map(
            (option) =>
              `<option value="${escapeHtml(option.value)}" ${option.value === value ? "selected" : ""}>${escapeHtml(
                option.label
              )}</option>`
          )
          .join("")}
      </select>
    </label>
  `;
}

function sourceMetricByKey(key: SourcePlotMetricKey): SourcePlotMetric {
  const metric = SOURCE_PLOT_METRICS.find((item) => item.key === key);
  if (!metric) {
    throw new Error(`Unbekannte Quellenplot-Metrik: ${key}`);
  }
  return metric;
}

function isSourceMetricKey(value: SourceColorMode): value is SourcePlotMetricKey {
  return SOURCE_PLOT_METRICS.some((metric) => metric.key === value);
}

function buildSourceColorScale(
  mode: SourceColorMode,
  balloons: BalloonModel[]
): { label: string; colorFor: (balloon: BalloonModel) => string; legendHtml: string } {
  if (isSourceMetricKey(mode)) {
    const metric = sourceMetricByKey(mode);
    const values = balloons.map((balloon) => metric.value(balloon)).filter(isFiniteNumber);
    const domain = expandedDomain(values.length > 0 ? values : [0, 1]);

    return {
      label: metric.label,
      colorFor: (balloon) => {
        const value = metric.value(balloon);
        return isFiniteNumber(value) ? interpolateColor((value - domain[0]) / (domain[1] - domain[0])) : "#667085";
      },
      legendHtml: `
        <div class="numeric-legend">
          <span style="background: ${interpolateColor(0)}"></span>
          <span style="background: ${interpolateColor(0.5)}"></span>
          <span style="background: ${interpolateColor(1)}"></span>
        </div>
        <div class="legend-range">
          <small>${formatMetricValue(metric, domain[0])}</small>
          <small>${formatMetricValue(metric, domain[1])}</small>
        </div>
      `
    };
  }

  const labelByMode: Record<Exclude<SourceColorMode, SourcePlotMetricKey>, string> = {
    sourceKind: "Quellentyp",
    confidence: "Datenvertrauen",
    manufacturer: "Hersteller",
    isoType: "ISO-Typ"
  };
  const values = Array.from(new Set(balloons.map((balloon) => sourceCategoryValue(balloon, mode))));
  const palette = ["#1f7a5a", "#2f66b3", "#b83a48", "#9a6b10", "#7c3aed", "#0f766e", "#b45309"];
  const colorMap = new Map(values.map((value, index) => [value, palette[index % palette.length]]));

  return {
    label: labelByMode[mode],
    colorFor: (balloon) => colorMap.get(sourceCategoryValue(balloon, mode)) ?? "#667085",
    legendHtml: values
      .map(
        (value) => `
          <span class="legend-item">
            <i style="background: ${colorMap.get(value)}"></i>${escapeHtml(value)}
          </span>
        `
      )
      .join("")
  };
}

function sourceCategoryValue(balloon: BalloonModel, mode: SourceColorMode): string {
  if (mode === "sourceKind") {
    return balloon.sourceKind ?? "unbekannt";
  }
  if (mode === "confidence") {
    return sourceConfidenceLabel(balloon.confidence);
  }
  if (mode === "manufacturer") {
    return balloon.manufacturer ?? "unbekannt";
  }
  if (mode === "isoType") {
    return balloon.isoType ?? "nicht gesetzt";
  }
  const value = sourceMetricByKey(mode).value(balloon);
  return value === null ? "nicht berechenbar" : String(value);
}

function sourceConfidenceLabel(confidence: BalloonModel["confidence"]): string {
  if (confidence === "direct") {
    return "direkt";
  }
  if (confidence === "estimated") {
    return "geschaetzt";
  }
  if (confidence === "extrapolated") {
    return "extrapoliert";
  }
  return "unbekannt";
}

function sourceTooltip(balloon: BalloonModel): string {
  const isoMargin =
    balloon.isoBurstDiameterMinM === undefined
      ? "-"
      : `${formatNumber(balloon.baseBurstDiameterM - balloon.isoBurstDiameterMinM, 2)} m`;
  const burstAltitude = formatSourceBurstAltitude(balloon);

  return [
    balloon.name,
    `Masse: ${formatNumber(balloon.baseMassKg, 2)} kg`,
    `Kosten: ${formatCurrency(balloon.baseCostEur)}`,
    `Berst: ${formatNumber(balloon.baseBurstDiameterM, 2)} m`,
    `Platzhoehe: ${burstAltitude}`,
    `ISO-Marge: ${isoMargin}`,
    `Quelle: ${balloon.sourceLabel ?? "-"}`
  ].join("\n");
}

function sourceBurstAltitudeInfo(balloon: BalloonModel): { value: number | null; kind: "source" | "model" | "none" } {
  if (isFiniteNumber(balloon.averageBurstAltitudeM) && balloon.averageBurstAltitudeM > 0) {
    return {
      value: balloon.averageBurstAltitudeM,
      kind: "source"
    };
  }

  const atmosphere = sourcePlotAtmosphere();
  const value = estimateBurstAltitudeFromLaunchVolume(
    atmosphere,
    balloon.nominalLaunchVolumeM3,
    balloon.baseBurstDiameterM
  );

  return {
    value,
    kind: value === null ? "none" : "model"
  };
}

function formatSourceBurstAltitude(balloon: BalloonModel): string {
  const info = sourceBurstAltitudeInfo(balloon);
  if (info.value === null) {
    return "-";
  }

  return `${formatNumber(info.value, 0)} m (${info.kind === "source" ? "Quelle" : "Modell"})`;
}

function sourcePlotAtmosphere(): AtmosphereModel {
  const atmosphere = catalog.atmospheres.find((item) => item.id === mission.atmosphereId) ?? catalog.atmospheres[0];
  if (!atmosphere) {
    throw new Error("Mindestens ein Atmosphaerenmodell ist erforderlich.");
  }
  return atmosphere;
}

function sourceGridTicks(
  xDomain: [number, number],
  yDomain: [number, number],
  x: (value: number) => number,
  y: (value: number) => number,
  width: number,
  height: number,
  pad: { top: number; right: number; bottom: number; left: number },
  xMetric: SourcePlotMetric,
  yMetric: SourcePlotMetric
): string {
  const xTicks = sourceTicks(xDomain);
  const yTicks = sourceTicks(yDomain);

  return `
    ${xTicks
      .map(
        (tick) => `
          <line x1="${x(tick)}" y1="${pad.top}" x2="${x(tick)}" y2="${height - pad.bottom}" class="grid-line"></line>
          <text x="${x(tick)}" y="${height - pad.bottom + 22}" class="tick">${formatMetricValue(xMetric, tick)}</text>
        `
      )
      .join("")}
    ${yTicks
      .map(
        (tick) => `
          <line x1="${pad.left}" y1="${y(tick)}" x2="${width - pad.right}" y2="${y(tick)}" class="grid-line"></line>
          <text x="${pad.left - 10}" y="${y(tick) + 4}" text-anchor="end" class="tick">${formatMetricValue(
            yMetric,
            tick
          )}</text>
        `
      )
      .join("")}
  `;
}

function costIsoLines(
  points: { x: number; y: number; cost: number }[],
  xDomain: [number, number],
  yDomain: [number, number],
  x: (value: number) => number,
  y: (value: number) => number,
  width: number,
  height: number,
  pad: { top: number; right: number; bottom: number; left: number },
  xMetric: SourcePlotMetric,
  yMetric: SourcePlotMetric
): string {
  const costs = points.map((point) => point.cost);
  const costDomain = expandedDomain(costs);
  const levels = sourceTicks(costDomain).slice(1, -1);

  if (levels.length === 0) {
    return "";
  }

  if (xMetric.key === "baseCostEur") {
    return levels
      .map(
        (level) => `
          <line x1="${x(level)}" y1="${pad.top}" x2="${x(level)}" y2="${height - pad.bottom}" class="cost-isoline"></line>
          <text x="${x(level) + 4}" y="${pad.top + 14}" class="isoline-label">${formatCurrency(level)}</text>
        `
      )
      .join("");
  }

  if (yMetric.key === "baseCostEur") {
    return levels
      .map(
        (level) => `
          <line x1="${pad.left}" y1="${y(level)}" x2="${width - pad.right}" y2="${y(level)}" class="cost-isoline"></line>
          <text x="${width - pad.right - 72}" y="${y(level) - 5}" class="isoline-label">${formatCurrency(level)}</text>
        `
      )
      .join("");
  }

  const plane = fitCostPlane(points);
  if (!plane) {
    return "";
  }

  return levels
    .map((level) => {
      const segment = costContourSegment(level, plane, xDomain, yDomain);
      if (!segment) {
        return "";
      }
      const [a, b] = segment;
      return `
        <line x1="${x(a.x)}" y1="${y(a.y)}" x2="${x(b.x)}" y2="${y(b.y)}" class="cost-isoline"></line>
        <text x="${(x(a.x) + x(b.x)) / 2 + 4}" y="${(y(a.y) + y(b.y)) / 2 - 4}" class="isoline-label">${formatCurrency(
          level
        )}</text>
      `;
    })
    .join("");
}

function fitCostPlane(points: { x: number; y: number; cost: number }[]): [number, number, number] | null {
  if (points.length < 3) {
    return null;
  }

  const sums = points.reduce(
    (acc, point) => {
      acc.n += 1;
      acc.x += point.x;
      acc.y += point.y;
      acc.xx += point.x * point.x;
      acc.yy += point.y * point.y;
      acc.xy += point.x * point.y;
      acc.c += point.cost;
      acc.xc += point.x * point.cost;
      acc.yc += point.y * point.cost;
      return acc;
    },
    { n: 0, x: 0, y: 0, xx: 0, yy: 0, xy: 0, c: 0, xc: 0, yc: 0 }
  );

  return solve3x3(
    [
      [sums.n, sums.x, sums.y],
      [sums.x, sums.xx, sums.xy],
      [sums.y, sums.xy, sums.yy]
    ],
    [sums.c, sums.xc, sums.yc]
  );
}

function costContourSegment(
  level: number,
  plane: [number, number, number],
  xDomain: [number, number],
  yDomain: [number, number]
): [{ x: number; y: number }, { x: number; y: number }] | null {
  const [a0, aX, aY] = plane;
  const candidates: { x: number; y: number }[] = [];
  const add = (xValue: number, yValue: number) => {
    const eps = 1e-7;
    if (
      xValue >= xDomain[0] - eps &&
      xValue <= xDomain[1] + eps &&
      yValue >= yDomain[0] - eps &&
      yValue <= yDomain[1] + eps
    ) {
      candidates.push({ x: clampNumber(xValue, xDomain[0], xDomain[1]), y: clampNumber(yValue, yDomain[0], yDomain[1]) });
    }
  };

  if (Math.abs(aY) > 1e-9) {
    add(xDomain[0], (level - a0 - aX * xDomain[0]) / aY);
    add(xDomain[1], (level - a0 - aX * xDomain[1]) / aY);
  }
  if (Math.abs(aX) > 1e-9) {
    add((level - a0 - aY * yDomain[0]) / aX, yDomain[0]);
    add((level - a0 - aY * yDomain[1]) / aX, yDomain[1]);
  }

  const unique = candidates.filter(
    (candidate, index) =>
      candidates.findIndex(
        (other) => Math.hypot(other.x - candidate.x, other.y - candidate.y) < 1e-6
      ) === index
  );

  return unique.length >= 2 ? [unique[0], unique[1]] : null;
}

function solve3x3(matrix: number[][], vector: number[]): [number, number, number] | null {
  const rows = matrix.map((row, index) => [...row, vector[index]]);

  for (let pivot = 0; pivot < 3; pivot += 1) {
    let best = pivot;
    for (let row = pivot + 1; row < 3; row += 1) {
      if (Math.abs(rows[row][pivot]) > Math.abs(rows[best][pivot])) {
        best = row;
      }
    }
    if (Math.abs(rows[best][pivot]) < 1e-9) {
      return null;
    }
    [rows[pivot], rows[best]] = [rows[best], rows[pivot]];
    const divisor = rows[pivot][pivot];
    for (let col = pivot; col < 4; col += 1) {
      rows[pivot][col] /= divisor;
    }
    for (let row = 0; row < 3; row += 1) {
      if (row === pivot) {
        continue;
      }
      const factor = rows[row][pivot];
      for (let col = pivot; col < 4; col += 1) {
        rows[row][col] -= factor * rows[pivot][col];
      }
    }
  }

  return [rows[0][3], rows[1][3], rows[2][3]];
}

function sourceTicks(domain: [number, number]): number[] {
  const [min, max] = domain;
  return [0, 0.25, 0.5, 0.75, 1].map((ratio) => min + (max - min) * ratio);
}

function expandedDomain(values: number[]): [number, number] {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) {
    return [0, 1];
  }
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  if (min === max) {
    const pad = Math.max(1, Math.abs(min) * 0.1);
    return [min - pad, max + pad];
  }
  const pad = (max - min) * 0.08;
  return [min - pad, max + pad];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function formatMetricValue(metric: SourcePlotMetric, value: number): string {
  if (metric.key === "baseCostEur") {
    return formatCurrency(value);
  }
  if (metric.unit === "m" || metric.unit === "kg" || metric.unit === "m3") {
    return formatNumber(value, value >= 10 ? 1 : 2);
  }
  return formatNumber(value, 0);
}

function sourceLink(label: string, url: string | undefined): string {
  if (!url) {
    return escapeHtml(label);
  }
  const target = url.startsWith("http") ? ` target="_blank" rel="noreferrer"` : "";
  return `<a href="${escapeHtml(url)}"${target}>${escapeHtml(label)}</a>`;
}

function interpolateColor(ratio: number): string {
  const clamped = clampNumber(ratio, 0, 1);
  const start = [47, 102, 179];
  const mid = [31, 122, 90];
  const end = [184, 58, 72];
  const from = clamped < 0.5 ? start : mid;
  const to = clamped < 0.5 ? mid : end;
  const local = clamped < 0.5 ? clamped * 2 : (clamped - 0.5) * 2;
  const channels = from.map((value, index) => Math.round(value + (to[index] - value) * local));
  return `rgb(${channels[0]} ${channels[1]} ${channels[2]})`;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function renderValidation(currentReport: OptimizationReport, best: OptimizationCandidate | null): void {
  const summary = document.querySelector<HTMLDivElement>("#validation-summary");
  const checksContainer = document.querySelector<HTMLDivElement>("#validation-checks");
  const limits = document.querySelector<HTMLDivElement>("#validation-limits");
  if (!summary || !checksContainer || !limits) {
    return;
  }

  const totalCombinations =
    selectedCount(mission.candidateGasIds, catalog.gases.length) *
    selectedCount(mission.candidateMaterialIds, catalog.materials.length) *
    selectedCount(mission.candidateBalloonIds, catalog.balloons.length) *
    Math.max(1, currentReport.gliderDesignSpace.feasibleCount);
  const validShare = totalCombinations > 0 ? currentReport.candidates.length / totalCombinations : 0;
  const dz = Math.max(1, mission.targetAltitudeM / INTEGRATION_STEPS);
  const checks = buildValidationChecks(currentReport, best, totalCombinations, dz);
  const state = checks.some((check) => check.state === "fail")
    ? "Problem"
    : checks.some((check) => check.state === "warn")
      ? "Vorentwurf"
      : "Plausibel";

  setText("#validation-state", state);

  summary.innerHTML = `
    <div class="validation-copy">
      <p>
        Die Herangehensweise ist fuer eine fruehe, kostengetriebene Vorauslegung plausibel:
        diskrete Modellkandidaten werden mit einem konsistenten idealgas- und ISA-basierten
        Auftriebsmodell simuliert, danach wird pro Kombination die kleinste machbare Fuellung
        und damit das Kostenminimum im linearen Smooth-Gasmodell bestimmt.
      </p>
      <p>
        Sie ist kein Sicherheits- oder Freigabenachweis. Herstellerdaten, reale Windprofile,
        rechtliche Grenzen und Missionshardware muessen als zusaetzliche Constraints ergaenzt
        und gegen reale Flugdaten kalibriert werden. Der aktuelle Windansatz bildet nur eine
        konstante horizontale Drift ab.
      </p>
    </div>
    ${valueGrid([
      ["Kombinationen geprueft", `${totalCombinations}`],
      ["gueltige Kombinationen", `${currentReport.candidates.length}`],
      ["gueltiger Anteil", `${formatNumber(validShare * 100, 1)} %`],
      ["abgelehnte Kombinationen", `${currentReport.rejected.length}`],
      ["Integrationsschritt", `${formatNumber(dz, 1)} m`],
      ["Windbetrag", `${formatNumber(Math.hypot(mission.tailwindMps, mission.crosswindMps), 1)} m/s`],
      ["Gleitreichweite", `${formatNumber(mission.glideRangeRequiredM / 1000, 1)} km`],
      ["Suchauflosung", `${BINARY_SEARCH_STEPS} Binaerschritte`]
    ])}
  `;

  checksContainer.innerHTML = checks
    .map(
      (check) => `
        <article class="check ${check.state}">
          <strong>${escapeHtml(check.label)}</strong>
          <span>${escapeHtml(check.evidence)}</span>
        </article>
      `
    )
    .join("");

  limits.innerHTML = `
    <ul class="limit-list">
      <li>Wind wird aktuell nur als konstante Ruecken- und Seitenwinddrift modelliert, nicht als Hoehenprofil.</li>
      <li>Landeellipse und Luftraumfreigabe sind noch nicht modelliert.</li>
      <li>Ballonelastizitaet, Alterung, Fertigungstoleranzen und Feuchte fehlen.</li>
      <li>Gas- und Umgebungstemperatur werden gleichgesetzt.</li>
      <li>Fallschirm, Nutzlasttraeger, Tracker und Startprozedur sind nur ueber Riggingmasse angenaehert.</li>
      <li>Gaspreise sind oeffentliche Preisfits oder Engineering Estimates und muessen vor Beschaffung durch Lieferantenangebote bestaetigt werden.</li>
    </ul>
    <div class="rejection-box">
      <h3>Beispiele abgelehnter Kandidaten</h3>
      ${
        currentReport.rejected.length > 0
          ? `<ul>${currentReport.rejected
              .slice(0, 8)
              .map((reason) => `<li>${escapeHtml(reason)}</li>`)
              .join("")}</ul>`
          : `<p class="empty">Keine Ablehnungen fuer die aktuelle Auswahl.</p>`
      }
    </div>
  `;
}

function buildValidationChecks(
  currentReport: OptimizationReport,
  best: OptimizationCandidate | null,
  totalCombinations: number,
  dz: number
): { label: string; state: CheckState; evidence: string }[] {
  const checks: { label: string; state: CheckState; evidence: string }[] = [
    {
      label: "Katalogvollstaendigkeit",
      state:
        catalog.gases.length > 0 &&
        catalog.materials.length > 0 &&
        catalog.balloons.length > 0 &&
        catalog.buildClasses.length > 0 &&
        catalog.atmospheres.length > 0
          ? "ok"
          : "fail",
      evidence: `${catalog.gases.length} Gase, ${catalog.materials.length} Materialien, ${catalog.balloons.length} Ballons, ${catalog.buildClasses.length} Bauklassen, ${catalog.atmospheres.length} Atmosphaeren.`
    },
    {
      label: "Suchraum",
      state: totalCombinations > 0 ? "ok" : "fail",
      evidence: `${totalCombinations} diskrete Kombinationen werden betrachtet.`
    },
    {
      label: "Atmosphaerenbereich",
      state: mission.targetAltitudeM <= ISA_LAYERS[ISA_LAYERS.length - 1].topM ? "ok" : "warn",
      evidence: `Zielhoehe ${formatNumber(mission.targetAltitudeM, 0)} m; letzte explizite ISA-Schicht endet bei ${formatNumber(
        ISA_LAYERS[ISA_LAYERS.length - 1].topM,
        0
      )} m.`
    },
    {
      label: "Integrationsauflosung",
      state: dz <= 250 ? "ok" : "warn",
      evidence: `${INTEGRATION_STEPS} Schritte, dz = ${formatNumber(dz, 1)} m.`
    },
    {
      label: "Positive Kostenmodelle",
      state:
        catalog.gases.every(
          (gas) =>
            gas.costPerM3Eur >= 0 &&
            gas.handlingCostEur >= 0 &&
            (gas.costModel ? gas.costModel.costPerM3Eur >= 0 && gas.costModel.handlingCostEur >= 0 : true)
        ) &&
        catalog.balloons.every((balloon) => balloon.baseCostEur >= 0)
          ? "ok"
          : "warn",
      evidence: "Optimierung setzt nichtnegative variable und fixe Smooth-Kosten voraus."
    },
    {
      label: "Quellenabdeckung",
      state:
        catalog.balloons.every((balloon) => balloon.sourceLabel && balloon.confidence) &&
        catalog.gases.every((gas) => gas.sourceIds && gas.sourceIds.length > 0)
          ? "ok"
          : "warn",
      evidence: `${catalog.balloons.filter((balloon) => balloon.confidence === "direct").length} direkte Ballon-Shopmodelle, ${catalog.gases.filter(
        (gas) => gas.category === "direct-public-price"
      ).length} direkt bepreiste Gasmodelle, ${catalog.gases.filter((gas) => gas.category === "derived-mixture").length} Gas-Estimates.`
    },
    {
      label: "Windmodell",
      state: Math.hypot(mission.tailwindMps, mission.crosswindMps) <= 50 ? "ok" : "warn",
      evidence: `Konstanter Windvektor ${formatNumber(
        Math.hypot(mission.tailwindMps, mission.crosswindMps),
        1
      )} m/s; keine Hoehenschichtung.`
    }
  ];

  if (!best) {
    checks.push({
      label: "Machbares Setup",
      state: "fail",
      evidence: "Kein Kandidat erfuellt alle aktuellen Constraints."
    });
    return checks;
  }

  checks.push(
    {
      label: "Machbares Setup",
      state: "ok",
      evidence: `${best.balloonName} / ${best.materialName} / ${best.gasName} ist gueltig.`
    },
    {
      label: "Aufstiegszeit",
      state: best.simulation.elapsedSeconds <= mission.maxDurationMin * 60 ? "ok" : "fail",
      evidence: `${formatNumber(best.simulation.elapsedSeconds / 60, 1)} min von ${formatNumber(
        mission.maxDurationMin,
        1
      )} min erlaubt.`
    },
    {
      label: "Gesamtzeit",
      state:
        mission.deliveryTimeMaxMin <= 0 ||
        best.simulation.elapsedSeconds + best.gliderDesign.totalElapsedSeconds <= mission.deliveryTimeMaxMin * 60
          ? "ok"
          : "fail",
      evidence:
        mission.deliveryTimeMaxMin <= 0
          ? "Kein Gesamtzeitlimit gesetzt."
          : `${formatNumber((best.simulation.elapsedSeconds + best.gliderDesign.totalElapsedSeconds) / 60, 1)} min von ${formatNumber(
              mission.deliveryTimeMaxMin,
              1
            )} min erlaubt.`
    },
    {
      label: "Berstreserve",
      state: best.simulation.burstMarginM >= 0 ? "ok" : "fail",
      evidence: `${formatNumber(best.simulation.burstMarginM, 2)} m Reserve bei Zielhoehe.`
    },
    {
      label: "Freier Auftrieb",
      state: best.simulation.freeLiftKg > 0 ? "ok" : "fail",
      evidence: `${formatNumber(best.simulation.freeLiftKg, 2)} kg am Start.`
    },
    {
      label: "Glider-Reichweite",
      state: best.gliderDesign.feasible ? "ok" : "fail",
      evidence: `${formatNumber(best.gliderDesign.groundRangeM / 1000, 1)} km erreicht, ${formatNumber(
        mission.glideRangeRequiredM / 1000,
        1
      )} km gefordert.`
    },
    {
      label: "Kostenminimum im diskreten Suchraum",
      state: currentReport.candidates[0]?.id === best.id ? "ok" : "warn",
      evidence: `Beste gueltige Kombination von ${currentReport.candidates.length} gueltigen Kandidaten.`
    }
  );

  return checks;
}

function gasModelCard(gas: GasModel, maxGasCost: number): string {
  const effectiveMassGPerMol = effectiveGasMolarMass(gas) * 1000;
  const netLiftKgPerM3 = gas.netLiftKgPerM3AtStd ?? getNetLiftKgPerM3(effectiveGasMolarMass(gas));
  const maxLiftProxy = Math.max(
    ...catalog.gases.map((item) => item.netLiftKgPerM3AtStd ?? getNetLiftKgPerM3(effectiveGasMolarMass(item))),
    1e-6
  );
  const costModel = gas.costModel;
  const range = costModel?.validQuantityRangeM3;
  const badge = gas.ui?.badge ?? gas.safety?.riskLevel ?? gas.category ?? "Gas";
  const costBadge =
    costModel?.confidence === "engineering-estimate"
      ? "engineering estimate"
      : costModel?.modelType === "linear-fit"
        ? "public price fit"
        : "cost model";
  const warnings = [
    gas.safety?.warningShort,
    costModel?.confidence === "engineering-estimate" ? "Kosten aus Komponentenpreisen abgeleitet." : undefined
  ].filter(Boolean);

  return `
    <article class="model-card">
      <div class="model-title">
        <span class="swatch" style="background: ${safeColor(gas.ui?.color ?? gas.color)}"></span>
        <strong>${escapeHtml(gas.name)}</strong>
      </div>
      <div class="tag-row">
        <span class="tag">${escapeHtml(badge)}</span>
        <span class="tag">${escapeHtml(costBadge)}</span>
      </div>
      ${valueGrid([
        ["M", `${formatNumber(gas.molarMassKgPerMol * 1000, 3)} g/mol`],
        ["M effektiv", `${formatNumber(effectiveMassGPerMol, 3)} g/mol`],
        ["Zusammensetzung", gas.purityDisplay ?? `${formatNumber(gas.purity * 100, 1)} %`],
        ["Nettoauftrieb", `${formatNumber(netLiftKgPerM3, 3)} kg/m3`],
        ["Preis", `${formatCurrency(gas.costPerM3Eur)} / m3`],
        ["Handling", formatCurrency(gas.handlingCostEur)],
        ["Gueltig", range ? `${formatNumber(range[0], 1)}-${formatNumber(range[1], 1)} m3` : "-"]
      ])}
      <div class="model-bars">
        <span>Nettoauftrieb ${miniBar(netLiftKgPerM3, maxLiftProxy, "var(--info)")}</span>
        <span>Gaspreis ${miniBar(gas.costPerM3Eur, maxGasCost, "var(--danger)")}</span>
      </div>
      ${
        warnings.length > 0
          ? `<ul class="warning-list">${warnings.map((warning) => `<li>${escapeHtml(warning ?? "")}</li>`).join("")}</ul>`
          : ""
      }
    </article>
  `;
}

function trajectorySampleTable(points: TrajectoryPoint[]): string {
  if (points.length === 0) {
    return `<p class="empty">Keine Flugbahn vorhanden.</p>`;
  }

  const indexes = Array.from(new Set([0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round((points.length - 1) * ratio))));
  return `
    <table>
      <thead>
        <tr>
          <th>Hoehe</th>
          <th>Zeit</th>
          <th>Rate</th>
          <th>Diameter</th>
          <th>Nettoauftrieb</th>
          <th>Ruecken-Drift</th>
          <th>Seitendrift</th>
        </tr>
      </thead>
      <tbody>
        ${indexes
          .map((index) => {
            const point = points[index];
            return `
              <tr>
                <td>${formatNumber(point.altitudeM, 0)} m</td>
                <td>${formatNumber(point.elapsedSeconds / 60, 1)} min</td>
                <td>${formatNumber(point.ascentRateMps, 2)} m/s</td>
                <td>${formatNumber(point.balloonDiameterM, 2)} m</td>
                <td>${formatNumber(point.netLiftKg, 2)} kg</td>
                <td>${formatNumber(point.downrangeM / 1000, 2)} km</td>
                <td>${formatNumber(point.crossrangeM / 1000, 2)} km</td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    </table>
  `;
}

function resolveSelectedModels(best: OptimizationCandidate): SelectedModels | null {
  const [balloonId, materialId, gasId] = best.id.split(":");
  const gas = catalog.gases.find((item) => item.id === gasId);
  const balloon = catalog.balloons.find((item) => item.id === balloonId);
  const material = catalog.materials.find((item) => item.id === materialId);

  if (!gas || !balloon || !material) {
    return null;
  }

  return {
    gas,
    balloon,
    material,
    gliderDesign: best.gliderDesign,
    materializedBalloon: materializeBalloon(balloon, material)
  };
}

function missionGroup(title: string, detail: string, content: string): string {
  return `
    <fieldset class="mission-group">
      <legend>
        <strong>${escapeHtml(title)}</strong>
        <span>${escapeHtml(detail)}</span>
      </legend>
      <div class="control-grid">${content}</div>
    </fieldset>
  `;
}

function numberField(
  id: keyof MissionParameters,
  label: string,
  value: number,
  unit: string,
  min: number,
  max: number,
  step: number
): string {
  return `
    <label class="field">
      <span>${label}</span>
      <input data-field="${String(id)}" type="number" min="${min}" max="${max}" step="${step}" value="${value}" />
      <small>${unit}</small>
    </label>
  `;
}

function selectField(
  id: keyof MissionParameters,
  label: string,
  value: string,
  options: [string, string][]
): string {
  return `
    <label class="field">
      <span>${escapeHtml(label)}</span>
      <select data-select-field="${String(id)}">
        ${options
          .map(
            ([optionValue, optionLabel]) =>
              `<option value="${escapeHtml(optionValue)}" ${optionValue === value ? "selected" : ""}>${escapeHtml(
                optionLabel
              )}</option>`
          )
          .join("")}
      </select>
      <small>-</small>
    </label>
  `;
}

function checkboxGroup(
  title: string,
  type: "gas" | "material" | "balloon",
  items: { id: string; name: string }[],
  selectedIds: string[]
): string {
  return `
    <fieldset class="candidate-group">
      <legend>${title}</legend>
      ${items
        .map(
          (item) => `
            <label>
              <input
                data-candidate="${type}"
                type="checkbox"
                value="${escapeHtml(item.id)}"
                ${selectedIds.includes(item.id) ? "checked" : ""}
              />
              <span>${escapeHtml(item.name)}</span>
            </label>
          `
        )
        .join("")}
    </fieldset>
  `;
}

function tabButton(tab: ActiveTab, label: string): string {
  return `
    <button class="tab-button" data-tab="${tab}" type="button" role="tab" aria-selected="false">
      ${label}
    </button>
  `;
}

function kpiCard(label: string, id: string, value: string): string {
  return `
    <article class="kpi">
      <span>${label}</span>
      <strong id="${id}">${value}</strong>
    </article>
  `;
}

function formulaCard(title: string, formula: string, detail: string): string {
  return `
    <article class="formula-card">
      <strong>${escapeHtml(title)}</strong>
      <div class="formula-render">${renderFormula(formula)}</div>
      <span>${escapeHtml(detail)}</span>
    </article>
  `;
}

function renderFormula(formula: string): string {
  return renderToString(formula, {
    displayMode: true,
    throwOnError: false,
    strict: "ignore"
  });
}

function valueGrid(items: [string, string][]): string {
  return `
    <dl class="value-grid">
      ${items
        .map(
          ([label, value]) => `
            <div>
              <dt>${escapeHtml(label)}</dt>
              <dd>${escapeHtml(value)}</dd>
            </div>
          `
        )
        .join("")}
    </dl>
  `;
}

function miniBar(value: number, max: number, color: string): string {
  const width = Math.max(2, Math.min(100, (value / Math.max(max, 1e-9)) * 100));
  return `
    <span class="mini-track">
      <span class="mini-fill" style="width: ${width}%; background: ${color}"></span>
    </span>
  `;
}

function checkedValues(type: "gas" | "material" | "balloon"): string[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>(`[data-candidate="${type}"]:checked`)).map(
    (input) => input.value
  );
}

function setText(selector: string, value: string): void {
  const element = document.querySelector(selector);
  if (element) {
    element.textContent = value;
  }
}

function validateCatalog(value: ModelCatalog): void {
  if (!Array.isArray(value.gases) || value.gases.length === 0) {
    throw new Error("Mindestens ein Gasmodell ist erforderlich.");
  }
  if (!Array.isArray(value.materials) || value.materials.length === 0) {
    throw new Error("Mindestens ein Materialmodell ist erforderlich.");
  }
  if (!Array.isArray(value.balloons) || value.balloons.length === 0) {
    throw new Error("Mindestens ein Ballonmodell ist erforderlich.");
  }
  if (!Array.isArray(value.buildClasses) || value.buildClasses.length === 0) {
    throw new Error("Mindestens eine Glider-Bauklasse ist erforderlich.");
  }
  if (!Array.isArray(value.atmospheres) || value.atmospheres.length === 0) {
    throw new Error("Mindestens ein Atmosphaerenmodell ist erforderlich.");
  }
}

function emptyAxisState(): AxisState {
  return {
    xMin: null,
    xMax: null,
    yMin: null,
    yMax: null
  };
}

function parseAxisInput(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function renderPlotAxisControls(
  selector: string,
  plotId: PlotId,
  xLabel: string,
  yLabel: string,
  xUnit: string,
  yUnit: string
): void {
  const container = document.querySelector<HTMLDivElement>(selector);
  if (!container) {
    return;
  }
  container.innerHTML = plotAxisControlsHtml(plotId, `${xLabel} [${xUnit}]`, `${yLabel} [${yUnit}]`, "Achsen");
}

function renderGliderProfileControls(metric: GliderProfileMetricDefinition): void {
  const container = document.querySelector<HTMLDivElement>("#glider-profile-plot-controls");
  if (!container) {
    return;
  }

  container.innerHTML = `
    <label class="field plot-metric-field">
      <span>Messwert</span>
      <select data-profile-metric>
        ${GLIDER_PROFILE_METRICS.map(
          (option) =>
            `<option value="${option.key}" ${option.key === gliderProfileMetric ? "selected" : ""}>${escapeHtml(
              option.label
            )}</option>`
        ).join("")}
      </select>
      <small>-</small>
    </label>
    ${plotAxisControlsHtml("gliderProfile", "Hoehe [m]", metric.axisLabel, "Achsen")}
  `;
}

function plotAxisControlsHtml(plotId: PlotId, xLabel: string, yLabel: string, title: string): string {
  const state = plotAxisState[plotId];
  return `
    <div class="axis-control-card">
      <div class="axis-control-head">
        <strong>${escapeHtml(title)}</strong>
        <button type="button" class="secondary compact-button" data-axis-reset="${plotId}">Auto</button>
      </div>
      <div class="axis-control-grid">
        ${axisInput(plotId, "xMin", `${xLabel} min`, state.xMin)}
        ${axisInput(plotId, "xMax", `${xLabel} max`, state.xMax)}
        ${axisInput(plotId, "yMin", `${yLabel} min`, state.yMin)}
        ${axisInput(plotId, "yMax", `${yLabel} max`, state.yMax)}
      </div>
    </div>
  `;
}

function axisInput(plotId: PlotId, field: AxisField, label: string, value: number | null): string {
  return `
    <label class="field axis-field">
      <span>${escapeHtml(label)}</span>
      <input
        data-plot-id="${plotId}"
        data-axis-field="${field}"
        type="number"
        step="any"
        value="${value === null ? "" : String(value)}"
        placeholder="auto"
      />
    </label>
  `;
}

function resolveAxisDomain(plotId: PlotId, axis: AxisName, autoDomain: [number, number]): [number, number] {
  const state = plotAxisState[plotId];
  const min = axis === "x" ? state.xMin : state.yMin;
  const max = axis === "x" ? state.xMax : state.yMax;
  return normalizeDomain([min ?? autoDomain[0], max ?? autoDomain[1]]);
}

function normalizeDomain(domain: [number, number]): [number, number] {
  let [min, max] = domain;
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return [0, 1];
  }
  if (min > max) {
    [min, max] = [max, min];
  }
  if (Math.abs(max - min) < 1e-9) {
    const pad = Math.max(1, Math.abs(min) * 0.1);
    return [min - pad, max + pad];
  }
  return [min, max];
}

function scaleLinear(value: number, domain: [number, number], rangeMin: number, rangeMax: number): number {
  return rangeMin + ((value - domain[0]) / (domain[1] - domain[0])) * (rangeMax - rangeMin);
}

function chartGridTicks(
  xDomain: [number, number],
  yDomain: [number, number],
  x: (value: number) => number,
  y: (value: number) => number,
  width: number,
  height: number,
  pad: { top: number; right: number; bottom: number; left: number },
  xFormat: (value: number) => string,
  yFormat: (value: number) => string
): string {
  const xTicks = axisTicks(xDomain);
  const yTicks = axisTicks(yDomain);

  return `
    ${xTicks
      .map(
        (tick) => `
          <line x1="${x(tick)}" y1="${pad.top}" x2="${x(tick)}" y2="${height - pad.bottom}" class="grid-line"></line>
          <text x="${x(tick)}" y="${height - pad.bottom + 22}" class="tick">${escapeHtml(xFormat(tick))}</text>
        `
      )
      .join("")}
    ${yTicks
      .map(
        (tick) => `
          <line x1="${pad.left}" y1="${y(tick)}" x2="${width - pad.right}" y2="${y(tick)}" class="grid-line"></line>
          <text x="${pad.left - 10}" y="${y(tick) + 4}" text-anchor="end" class="tick">${escapeHtml(
            yFormat(tick)
          )}</text>
        `
      )
      .join("")}
  `;
}

function axisTicks(domain: [number, number]): number[] {
  return [0, 0.25, 0.5, 0.75, 1].map((ratio) => domain[0] + (domain[1] - domain[0]) * ratio);
}

function clipRect(
  id: string,
  width: number,
  height: number,
  pad: { top: number; right: number; bottom: number; left: number }
): string {
  return `
    <clipPath id="${id}">
      <rect x="${pad.left}" y="${pad.top}" width="${width - pad.left - pad.right}" height="${
        height - pad.top - pad.bottom
      }"></rect>
    </clipPath>
  `;
}

function isInsideDomain(value: number, domain: [number, number]): boolean {
  return value >= domain[0] && value <= domain[1];
}

function sampledPoints<T>(points: T[], maxPoints = 18): T[] {
  if (points.length <= maxPoints) {
    return points;
  }
  const indexes = new Set<number>();
  const step = Math.max(1, Math.floor(points.length / (maxPoints - 1)));
  for (let index = 0; index < points.length; index += step) {
    indexes.add(index);
  }
  indexes.add(points.length - 1);
  return Array.from(indexes)
    .sort((a, b) => a - b)
    .map((index) => points[index]);
}

function gridStep(values: number[], visibleDomain: [number, number]): number {
  const unique = Array.from(new Set(values.filter(Number.isFinite))).sort((a, b) => a - b);
  if (unique.length < 2) {
    return Math.max(1e-6, (visibleDomain[1] - visibleDomain[0]) / 10);
  }
  const deltas = unique.slice(1).map((value, index) => value - unique[index]).filter((value) => value > 1e-9);
  return deltas.length > 0 ? deltas[Math.floor(deltas.length / 2)] : Math.max(1e-6, (visibleDomain[1] - visibleDomain[0]) / 10);
}

function profileMetricDefinition(key: GliderProfileMetric): GliderProfileMetricDefinition {
  return GLIDER_PROFILE_METRICS.find((metric) => metric.key === key) ?? GLIDER_PROFILE_METRICS[0];
}

function normalizedProfileSeries(points: GliderDesignResult["trajectory"]): ProfileSeries[] {
  const tasMax = maxMetric(points, (point) => point.trueAirspeedMps);
  const machMax = maxMetric(points, (point) => point.mach);
  const reLogMax = maxMetric(points, (point) => Math.log10(Math.max(1, point.reynolds)));
  const qMax = maxMetric(points, (point) => point.dynamicPressurePa);
  const ratioMax = maxMetric(points, (point) => point.glideRatio);

  return [
    profileSeries("TAS", "profile-line profile-tas", points, (point) => point.trueAirspeedMps / tasMax),
    profileSeries("Mach", "profile-line profile-mach", points, (point) => point.mach / machMax),
    profileSeries("log Re", "profile-line profile-re", points, (point) => Math.log10(Math.max(1, point.reynolds)) / reLogMax),
    profileSeries("q", "profile-line profile-q", points, (point) => point.dynamicPressurePa / qMax),
    profileSeries("E", "profile-line profile-e", points, (point) => point.glideRatio / ratioMax)
  ];
}

function singleProfileSeries(
  points: GliderDesignResult["trajectory"],
  metric: GliderProfileMetricDefinition
): ProfileSeries {
  return profileSeries(metric.label, profileMetricClass(metric.key), points, metric.value);
}

function profileSeries(
  label: string,
  className: string,
  points: GliderDesignResult["trajectory"],
  value: (point: GliderDesignResult["trajectory"][number]) => number
): ProfileSeries {
  return {
    label,
    className,
    points: points.map((point) => ({
      altitudeM: point.altitudeM,
      value: value(point)
    }))
  };
}

function profileMetricClass(key: GliderProfileMetric): string {
  if (key === "mach") {
    return "profile-line profile-mach";
  }
  if (key === "logRe") {
    return "profile-line profile-re";
  }
  if (key === "dynamicPressure") {
    return "profile-line profile-q";
  }
  if (key === "glideRatio") {
    return "profile-line profile-e";
  }
  return "profile-line profile-tas";
}

function maxMetric<T>(items: T[], value: (item: T) => number): number {
  return Math.max(1e-9, ...items.map(value).filter(Number.isFinite));
}

function axisLabel(x: number, y: number, text: string): string {
  return `<text x="${x}" y="${y}" class="axis-label">${text}</text>`;
}

function designSpaceColor(status: "green" | "yellow" | "red", rangeRatio: number): string {
  const intensity = Math.max(0.25, Math.min(1, rangeRatio));
  if (status === "red") {
    return `rgba(184, 58, 72, ${0.35 + intensity * 0.45})`;
  }
  if (status === "yellow") {
    return `rgba(198, 137, 38, ${0.35 + intensity * 0.45})`;
  }
  return `rgba(39, 140, 95, ${0.35 + intensity * 0.45})`;
}

function designSpaceMetricValue(point: DesignSpacePoint): number {
  if (mission.gliderHeatmapMetric === "totalCost") {
    return point.totalCostEur ?? point.gliderCostEur ?? 0;
  }
  if (mission.gliderHeatmapMetric === "gliderCost") {
    return point.gliderCostEur ?? 0;
  }
  if (mission.gliderHeatmapMetric === "time") {
    return point.flightTimeSeconds / 60;
  }
  if (mission.gliderHeatmapMetric === "mach") {
    return point.maxMach;
  }
  if (mission.gliderHeatmapMetric === "reynolds") {
    return Math.log10(Math.max(1, point.minReynolds));
  }
  if (mission.gliderHeatmapMetric === "range") {
    return point.groundRangeM / 1000;
  }
  return point.status === "green" ? 1 : point.status === "yellow" ? 0.7 : 0.2;
}

function designSpaceMetricLabel(metric: MissionParameters["gliderHeatmapMetric"]): string {
  if (metric === "totalCost") {
    return "Gesamtkosten";
  }
  if (metric === "gliderCost") {
    return "Gliderkosten";
  }
  if (metric === "range") {
    return "Reichweite";
  }
  if (metric === "time") {
    return "Zeit";
  }
  if (metric === "mach") {
    return "Mach max";
  }
  if (metric === "reynolds") {
    return "Re min";
  }
  return "Feasibility";
}

function buildClassName(id: string): string {
  return catalog.buildClasses.find((item) => item.id === id)?.name ?? id;
}

function selectedCount(ids: string[], fallbackCount: number): number {
  return ids.length > 0 ? ids.length : fallbackCount;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(value);
}

function formatNumber(value: number, digits: number): string {
  return new Intl.NumberFormat("de-DE", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

function safeColor(value: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#2f66b3";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
