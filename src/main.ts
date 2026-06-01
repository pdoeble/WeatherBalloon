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
  INTEGRATION_STEPS,
  materializeBalloon,
  sphereVolumeFromDiameter
} from "./domain/physics";
import type {
  BalloonMaterialModel,
  BalloonModel,
  GasModel,
  MaterializedBalloon,
  MissionParameters,
  ModelCatalog,
  OptimizationCandidate,
  OptimizationReport,
  TrajectoryPoint
} from "./domain/types";

type ActiveTab = "result" | "calculation" | "models" | "validation";
type CheckState = "ok" | "warn" | "fail";

interface SelectedModels {
  gas: GasModel;
  balloon: BalloonModel;
  material: BalloonMaterialModel;
  materializedBalloon: MaterializedBalloon;
}

let catalog: ModelCatalog = structuredClone(defaultCatalog);
let mission: MissionParameters = structuredClone(defaultMission);
let report: OptimizationReport = optimizeMission(catalog, mission);
let activeTab: ActiveTab = "result";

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

        <form id="mission-form" class="control-grid">
          ${numberField("payloadKg", "Nutzlast", mission.payloadKg, "kg", 0.1, 50, 0.1)}
          ${numberField(
            "targetAltitudeM",
            "Zielhoehe",
            mission.targetAltitudeM,
            "m",
            500,
            45_000,
            100
          )}
          ${numberField(
            "maxDurationMin",
            "Max. Dauer",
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
          </label>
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
          ${tabButton("calculation", "Berechnung")}
          ${tabButton("models", "Modelle")}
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
                "Pro Kombination wird die kleinste machbare Fuellung gesucht."
              )}
              ${formulaCard(
                "Winddrift",
                String.raw`x=v_{\mathrm{tail}}t\qquad y=v_{\mathrm{cross}}t\qquad r=\sqrt{x^2+y^2}`,
                "Ruecken- und Seitenwind werden als konstante horizontale Driftkomponenten gerechnet."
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

function updateOutputs(): void {
  report = optimizeMission(catalog, mission);
  const best = report.best;

  setText("#candidate-count", `${report.candidates.length} Setups`);
  setText("#total-cost", best ? formatCurrency(best.totalCostEur) : "Keine Loesung");
  setText(
    "#best-setup",
    best ? `${best.balloonName}, ${best.materialName}, ${best.gasName}` : "Nicht machbar"
  );
  setText("#launch-volume", best ? `${formatNumber(best.launchVolumeM3, 2)} m3` : "-");
  setText("#flight-time", best ? `${formatNumber(best.simulation.elapsedSeconds / 60, 1)} min` : "-");
  setText("#avg-rate", best ? `${formatNumber(best.simulation.averageAscentRateMps, 2)} m/s` : "-");
  setText("#launch-rate", best ? `${formatNumber(best.simulation.launchAscentRateMps, 2)} m/s` : "-");
  setText("#burst-margin", best ? `${formatNumber(best.simulation.burstMarginM, 2)} m` : "-");
  setText("#free-lift", best ? `${formatNumber(best.simulation.freeLiftKg, 2)} kg` : "-");
  setText("#horizontal-drift", best ? `${formatNumber(best.simulation.horizontalDriftM / 1000, 2)} km` : "-");
  setText("#wind-vector", best ? `${formatNumber(best.simulation.horizontalWindMps, 1)} m/s` : "-");
  setText("#feasibility-badge", best ? "Machbar" : "Keine Loesung");

  renderTrajectory(best?.simulation.trajectory ?? []);
  renderCostBars(best);
  renderCandidateTable(report);
  renderCalculation(best);
  renderModelVisuals();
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

  if (points.length === 0) {
    svg.innerHTML = `<text x="${width / 2}" y="${height / 2}" text-anchor="middle">Keine gueltige Flugbahn</text>`;
    return;
  }

  const maxTime = Math.max(...points.map((point) => point.elapsedSeconds));
  const maxAltitude = Math.max(mission.targetAltitudeM, ...points.map((point) => point.altitudeM));
  const x = (seconds: number) =>
    pad.left + (seconds / Math.max(1, maxTime)) * (width - pad.left - pad.right);
  const y = (altitude: number) =>
    height - pad.bottom - (altitude / Math.max(1, maxAltitude)) * (height - pad.top - pad.bottom);
  const path = points.map((point) => `${x(point.elapsedSeconds)},${y(point.altitudeM)}`).join(" ");
  const targetY = y(mission.targetAltitudeM);

  svg.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    <line x1="${pad.left}" y1="${targetY}" x2="${width - pad.right}" y2="${targetY}" class="target-line"></line>
    <polyline points="${path}" class="trajectory-line"></polyline>
    <line x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" class="axis"></line>
    <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${height - pad.bottom}" class="axis"></line>
    ${axisLabel(pad.left, height - 14, "Zeit [min]")}
    ${axisLabel(18, pad.top + 12, "Hoehe [m]")}
    ${tickLabels(maxTime, maxAltitude, x, y, height, pad)}
  `;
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
    { label: "Gas", value: best.cost.gasEur, color: "var(--danger)" }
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
          <td>${escapeHtml(candidate.balloonName)}<br><small>${escapeHtml(candidate.materialName)}</small></td>
          <td>${formatCurrency(candidate.totalCostEur)}</td>
          <td>${formatNumber(candidate.simulation.elapsedSeconds / 60, 1)} min</td>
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
      ["Querschnitt A", `${formatNumber(crossSectionM2, 3)} m2`],
      ["mittlere Schrittweite dz", `${formatNumber(dz, 1)} m`],
      ["Integrationsschritte", `${INTEGRATION_STEPS}`],
      ["Binaere Suchschritte", `${BINARY_SEARCH_STEPS}`],
      ["Ballonkosten", formatCurrency(best.cost.balloonEur)],
      ["Gaskosten", formatCurrency(best.cost.gasEur)],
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
        ["Max. Dauer", `${formatNumber(mission.maxDurationMin, 0)} min`],
        ["Rigging", `${formatNumber(mission.riggingMassKg, 2)} kg`],
        ["Sicherheitsmarge", `${formatNumber(mission.safetyMarginPct, 0)} %`],
        ["Rueckenwind", `${formatNumber(mission.tailwindMps, 1)} m/s`],
        ["Seitenwind", `${formatNumber(mission.crosswindMps, 1)} m/s`],
        ["aktive Gase", `${mission.candidateGasIds.length}`],
        ["aktive Materialien", `${mission.candidateMaterialIds.length}`],
        ["aktive Ballons", `${mission.candidateBalloonIds.length}`]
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
        ["Gasmodell", "ideales Gas, T_gas = T_air"],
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
      <h3>Ballonmodelle</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ballon</th>
              <th>Masse</th>
              <th>Kosten</th>
              <th>Berstdiameter</th>
              <th>Startbereich</th>
              <th>Nutzlast</th>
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
                    <td>${formatNumber(balloon.minLaunchDiameterM, 2)}-${formatNumber(
                      balloon.maxLaunchDiameterM,
                      2
                    )} m</td>
                    <td>${formatNumber(balloon.ratedPayloadKg, 2)} kg</td>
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
    selectedCount(mission.candidateBalloonIds, catalog.balloons.length);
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
        und damit das Kostenminimum bestimmt.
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
      <li>Kosten sind Katalogannahmen und muessen durch echte Lieferantenpreise ersetzt werden.</li>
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
        catalog.atmospheres.length > 0
          ? "ok"
          : "fail",
      evidence: `${catalog.gases.length} Gase, ${catalog.materials.length} Materialien, ${catalog.balloons.length} Ballons, ${catalog.atmospheres.length} Atmosphaeren.`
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
        catalog.gases.every((gas) => gas.costPerM3Eur >= 0 && gas.handlingCostEur >= 0) &&
        catalog.balloons.every((balloon) => balloon.baseCostEur >= 0)
          ? "ok"
          : "warn",
      evidence: "Optimierung setzt nichtnegative variable und fixe Kosten voraus."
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
      label: "Zeitconstraint",
      state: best.simulation.elapsedSeconds <= mission.maxDurationMin * 60 ? "ok" : "fail",
      evidence: `${formatNumber(best.simulation.elapsedSeconds / 60, 1)} min von ${formatNumber(
        mission.maxDurationMin,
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
      label: "Kostenminimum im diskreten Suchraum",
      state: currentReport.candidates[0]?.id === best.id ? "ok" : "warn",
      evidence: `Beste gueltige Kombination von ${currentReport.candidates.length} gueltigen Kandidaten.`
    }
  );

  return checks;
}

function gasModelCard(gas: GasModel, maxGasCost: number): string {
  const effectiveMassGPerMol = effectiveGasMolarMass(gas) * 1000;
  const liftProxy = Math.max(0, MOLAR_MASS_AIR_KG_PER_MOL - effectiveGasMolarMass(gas));
  const maxLiftProxy = Math.max(
    ...catalog.gases.map((item) => Math.max(0, MOLAR_MASS_AIR_KG_PER_MOL - effectiveGasMolarMass(item))),
    1e-6
  );

  return `
    <article class="model-card">
      <div class="model-title">
        <span class="swatch" style="background: ${safeColor(gas.color)}"></span>
        <strong>${escapeHtml(gas.name)}</strong>
      </div>
      ${valueGrid([
        ["M", `${formatNumber(gas.molarMassKgPerMol * 1000, 3)} g/mol`],
        ["M effektiv", `${formatNumber(effectiveMassGPerMol, 3)} g/mol`],
        ["Reinheit", `${formatNumber(gas.purity * 100, 1)} %`],
        ["Preis", `${formatCurrency(gas.costPerM3Eur)} / m3`],
        ["Handling", formatCurrency(gas.handlingCostEur)]
      ])}
      <div class="model-bars">
        <span>Auftriebspotential ${miniBar(liftProxy, maxLiftProxy, "var(--info)")}</span>
        <span>Gaspreis ${miniBar(gas.costPerM3Eur, maxGasCost, "var(--danger)")}</span>
      </div>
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
    materializedBalloon: materializeBalloon(balloon, material)
  };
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
  if (!Array.isArray(value.atmospheres) || value.atmospheres.length === 0) {
    throw new Error("Mindestens ein Atmosphaerenmodell ist erforderlich.");
  }
}

function axisLabel(x: number, y: number, text: string): string {
  return `<text x="${x}" y="${y}" class="axis-label">${text}</text>`;
}

function tickLabels(
  maxTimeSeconds: number,
  maxAltitudeM: number,
  x: (seconds: number) => number,
  y: (altitude: number) => number,
  height: number,
  pad: { bottom: number; left: number }
): string {
  const timeTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const seconds = maxTimeSeconds * ratio;
      return `<text x="${x(seconds)}" y="${height - pad.bottom + 22}" class="tick">${formatNumber(
        seconds / 60,
        0
      )}</text>`;
    })
    .join("");
  const altitudeTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const altitude = maxAltitudeM * ratio;
      return `<text x="${pad.left - 10}" y="${y(altitude) + 4}" text-anchor="end" class="tick">${formatNumber(
        altitude,
        0
      )}</text>`;
    })
    .join("");
  return `${timeTicks}${altitudeTicks}`;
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
