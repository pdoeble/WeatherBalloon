# Codex Workflow

## Commit-Verhalten

Codex arbeitet in kleinen, nachvollziehbaren Abschnitten und committet abgeschlossene Arbeit direkt lokal.

Grundregeln:

- Jeder Commit soll einen klaren fachlichen oder technischen Zweck haben.
- Nicht zusammengehoerende Aenderungen werden in getrennte Commits aufgeteilt.
- Vor einem Commit wird der relevante Stand mit `git status` geprueft.
- Vor technischen App-Commits werden passende Checks wie `npm run test` oder `npm run build` ausgefuehrt, sofern sie fuer den Abschnitt relevant sind.
- Bestehende, nicht von Codex verursachte Aenderungen werden nicht zurueckgesetzt.
- Pushes zu `origin` erfolgen nur nach ausdruecklicher Aufforderung.

## Aktuelle Commit-Aufteilung

Fuer dieses Projekt sind sinnvolle Abschnitte:

- Projekt- und Tooling-Grundlage.
- Domain-Modell, Simulation und Optimierung.
- Interaktive UI und Visualisierung.
- Dokumentation, Wiki und Arbeitsregeln.
- Importierte oder generierte Norm-/Referenzmaterialien separat von der App.

