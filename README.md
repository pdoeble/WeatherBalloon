# Weather Balloon Mission Designer

Interaktive GitHub-Pages-App zum Auslegen und Kostenoptimieren einfacher Wetterballon-Missionen.

Die App beantwortet als erstes Ziel:

> Welches Setup bringt `y kg` Nutzlast innerhalb von `x Minuten` auf `z Meter` mit minimalen Ballon- und Gaskosten?

## Schnellstart

```powershell
conda env create -f environment.yml
conda activate weatherballoon
npm ci
npm run dev
```

Der lokale Entwicklungsserver zeigt danach die App an. Fuer einen produktionsnahen Build:

```powershell
npm run build
npm run preview
```

## Projektstruktur

```text
.
├── index.html
├── src/
│   ├── data/              # Austauschbare Default-Modelle
│   ├── domain/            # Physik, Atmosphaere, Simulation, Optimierung
│   ├── main.ts            # UI-Zustand und Rendering
│   └── styles.css
├── wiki/                  # Versionierbare Wiki-Inhalte
├── docs/                  # Architekturentscheidungen und Betriebsnotizen
├── environment.yml        # Reproduzierbare Conda-Umgebung
└── .github/workflows/     # GitHub-Pages-Deployment
```

## Modellkonzept

Die App trennt bewusst zwischen austauschbaren Modellen und Missionseingaben:

- `GasModel`: molare Masse, Reinheit, Volumenkosten und Handlingkosten.
- `BalloonModel`: Basismasse, Berstdurchmesser, Startdurchmesser, Kosten und Drag-Koeffizient.
- `BalloonMaterialModel`: Multiplikatoren fuer Masse, Berstdurchmesser und Kosten.
- `AtmosphereModel`: Atmosphaerenprofil, aktuell ISA-basiert mit anpassbarem Bodendruck und Bodentemperatur.
- `MissionParameters`: Nutzlast, Zielhoehe, Maximaldauer, Riggingmasse, Sicherheitsmarge und Kandidatenlisten.

Im UI kann die Modellbibliothek als JSON bearbeitet und direkt angewendet werden. Spaeter kann dieselbe Schnittstelle fuer importierte Herstellerdaten oder validierte Katalogdateien genutzt werden.

## UI-Arbeitsbereiche

Die rechte Seite ist in Tabs gegliedert:

- `Ergebnis`: Kostenminimum, Flugprofil, Kostenbreakdown und Kandidatenrangliste.
- `Berechnung`: gerenderte Formeln, Zwischenschritte und Hoehensamples des besten Setups.
- `Modelle`: Missionsannahmen, Konstanten, Atmosphaere, Gas-, Material- und Ballonmodelle.
- `Quellen`: interaktiver Quellenplot der Ballonmodelle mit waehlbaren Achsen, Punktgroesse, Punktfarbe und Kosten-Isolinien.
- `Validierung`: Plausibilitaetschecks, Grenzen des Ansatzes und abgelehnte Kandidaten.

Ruecken- und Seitenwind sind Missionsparameter. Sie werden als konstante horizontale Windkomponenten interpretiert und ergeben eine Driftabschaetzung aus der simulierten Flugzeit.

## GitHub Pages

Das Deployment liegt in `.github/workflows/pages.yml`. Es baut die App mit `npm run build` und veroeffentlicht `dist/` als Pages-Artefakt.

Im Repository muss unter `Settings -> Pages` als Quelle `GitHub Actions` aktiviert sein.

## Grenzen des aktuellen Modells

Das aktuelle Simulationsmodell ist ein nachvollziehbares Engineering-Modell fuer die fruehe Auslegung, aber keine Flugfreigabe:

- Wind, Ballonelastizitaet, Temperaturdifferenz zwischen Gas und Umgebung sowie Hersteller-Toleranzen werden vereinfacht.
- Die Kostenoptimierung sucht ueber diskrete Ballon-, Material- und Gasmodelle und bestimmt pro Kombination die kleinste ausreichend schnelle Fuellmenge.
- ISO-Referenzballons verwenden Norm-Mindestwerte und geschaetzte Marktpreise; direkte Shoppreise sind in den Quellenmetadaten markiert.
- Zulassung, Flugsicherung, Tracking, Fallschirm und Nutzlastintegration sind noch nicht als harte Constraints modelliert.

Weitere Details stehen im versionierten Wiki unter `wiki/`.
