# Model Catalog

Die Modellbibliothek ist ein JSON-kompatibles Objekt mit vier Listen.

## GasModel

Wichtige Felder:

- `molarMassKgPerMol`: molare Masse des Fuellgases.
- `purity`: Anteil des Zielgases. Der Rest wird als Luftnaeherung behandelt.
- `costPerM3Eur`: variable Gaskosten pro Kubikmeter Startfuellung.
- `handlingCostEur`: fixe Kosten fuer Beschaffung, Sicherheit oder Flaschenhandling.

## BalloonModel

Wichtige Felder:

- `baseMassKg`: Nennmasse des Ballons.
- `baseBurstDiameterM`: Berstdurchmesser ohne Materialmultiplikator.
- `minLaunchDiameterM` und `maxLaunchDiameterM`: zulaessiger Startbereich.
- `ratedPayloadKg`: grobe Nutzlastgrenze fuer die Vorauswahl.
- `dragCoefficient`: Widerstandsbeiwert fuer die Aufstiegsnaeherung.

## BalloonMaterialModel

Materialien modifizieren ein Ballonmodell:

- `massMultiplier`
- `burstDiameterMultiplier`
- `costMultiplier`

Dadurch lassen sich Varianten simulieren, ohne jeden Ballon mehrfach anzulegen.

## AtmosphereModel

Aktuell wird `kind: "isa"` unterstuetzt. `surfaceTemperatureK` und `surfacePressurePa` erlauben einfache Tagesvarianten.

