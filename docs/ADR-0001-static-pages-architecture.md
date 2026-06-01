# ADR 0001: Static Pages App With Typed Domain Core

## Status

Accepted.

## Context

Die Anwendung soll ueber GitHub Pages laufen, interaktiv sein und austauschbare Kosten-, Gas-, Atmosphaeren- und Ballonmodelle unterstuetzen. Gleichzeitig soll das Projekt aus einer definierten Umgebung reproduzierbar wiederhergestellt werden koennen.

## Decision

Wir verwenden eine statische Vite/TypeScript-App. Die fachliche Logik liegt nicht in UI-Komponenten, sondern in `src/domain/`:

- `atmosphere.ts`: Atmosphaeren-Sampling.
- `physics.ts`: Geometrie, Auftrieb, Drag und Flugzeitintegration.
- `optimizer.ts`: Auswahl des guenstigsten gueltigen Setups.
- `types.ts`: stabile Vertrage zwischen Modellbibliothek, Simulation und UI.

Default-Modelle liegen in `src/data/catalog.ts`. Die UI kann diese Modelle als JSON bearbeiten, damit spaeter Hersteller- oder Projektkataloge an derselben Schnittstelle angeschlossen werden koennen.

## Consequences

- GitHub Pages kann die App ohne Backend hosten.
- Die Domain-Module sind testbar und koennen spaeter in eine API oder ein Notebook wiederverwendet werden.
- Exakte Herstellerdaten und Zulassungsregeln muessen separat gepflegt und validiert werden.

