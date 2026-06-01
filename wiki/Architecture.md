# Architecture

## Komponenten

Die App ist eine statische TypeScript-Anwendung:

```text
src/data/catalog.ts
        |
        v
src/domain/types.ts <--- src/domain/atmosphere.ts
        |             \-- src/domain/physics.ts
        |              \- src/domain/optimizer.ts
        v
src/main.ts
        |
        v
index.html + src/styles.css
```

## Datenfluss

1. Die UI liest Missionsparameter und Kandidatenlisten.
2. `optimizeMission` waehlt Atmosphaere, Gase, Materialien und Ballons aus dem Katalog.
3. Pro Kombination wird die kleinste noch machbare Startfuellung gesucht.
4. `simulateFlight` integriert den Aufstieg bis zur Zielhoehe.
5. Gueltige Kandidaten werden nach Gesamtkosten sortiert.
6. Die UI zeigt bestes Setup, Kosten, Aufstiegsprofil und Kandidatenrangliste.

## Erweiterungspunkte

- Weitere Atmosphaerenmodelle ueber neue `AtmosphereKind`-Implementierungen.
- Herstellerkataloge ueber JSON-Import oder statische Dateien in `src/data/`.
- Zusaetzliche Constraints wie Fallschirmmasse, maximale Start-Aufstiegsrate, Luftraumfreigabe oder Mindest-Berstreserve.
- Tests fuer Domain-Module ohne Browser-Abhaengigkeit.

