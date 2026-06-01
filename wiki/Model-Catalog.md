# Model Catalog

Die Modellbibliothek ist ein JSON-kompatibles Objekt mit Metadaten und mehreren Modelllisten.

## Metadata

`metadata` beschreibt die Preis- und Quellenbasis des Katalogs:

- `currency`: Zielwaehrung der Kostenmodelle.
- `priceBasisDate`: Stichtag der Preisrecherche.
- `usdToEurRate`: verwendeter Umrechnungskurs fuer USD-Quellen.
- `sources`: Liste der Shop-, Norm- und Marktdatenquellen mit URL, Abrufdatum und Notiz.

## GasModel

Wichtige Felder:

- `category`: `direct-public-price` fuer oeffentlich bepreiste Gase oder `derived-mixture` fuer abgeleitete Mischgase.
- `components`: Volumen-/Molanteile mit molarer Masse; daraus wird die effektive molare Masse berechnet.
- `purityDisplay`: Anzeige der Zusammensetzung oder Reinheit.
- `molarMassKgPerMol`: gespeicherte molare Masse des Gases oder der Mischung.
- `netLiftKgPerM3AtStd`: Nettoauftrieb bei 101325 Pa und 288.15 K.
- `costModel`: lineares Smooth-Modell fuer den Optimierer oder Komponentenblend fuer Mischgase.
- `priceSamples`: oeffentliche Flaschen-/Paketpreise fuer das Package-Kostenmodell.
- `safety`: Risikostufe, Entzuendbarkeit, Erstickungsgefahr und Warntexte.
- `sourceIds`: Quellenanker aus `metadata.sources`.

Kompatibilitaetsfelder:

- `purity`: alter Reinheitswert, falls `components` fehlen.
- `costPerM3Eur` und `handlingCostEur`: Spiegelwerte aus `costModel` fuer alte UI-Pfade.

Der Produktionsdatensatz v1 enthaelt:

| ID | Kostenmodell | Sicherheitsklasse |
|---|---|---|
| `helium-balloon-ap` | public linear fit | low |
| `helium-46-pac` | public linear fit | low |
| `helium-50-pac` | public linear fit | low |
| `hydrogen-30-pac` | public linear fit | high |
| `hydrogen-50-pac` | public linear fit | high |
| `he-h2-95-5` | engineering component blend | medium |
| `he-h2-90-10` | engineering component blend | medium |
| `he-h2-80-20` | engineering component blend | high |
| `he-h2-70-30` | engineering component blend | high |
| `he-h2-60-40` | engineering component blend | high |

## BalloonModel

Wichtige Felder:

- `baseMassKg`: Nennmasse des Ballons.
- `baseBurstDiameterM`: Berstdurchmesser ohne Materialmultiplikator.
- `minLaunchDiameterM` und `maxLaunchDiameterM`: zulaessiger Startbereich.
- `ratedPayloadKg`: grobe Nutzlastgrenze fuer die Vorauswahl.
- `dragCoefficient`: Widerstandsbeiwert fuer die Aufstiegsnaeherung.
- `manufacturer`, `sourceLabel`, `sourceUrl`: Herkunft des Modells.
- `confidence`: `direct`, `estimated` oder `extrapolated`.
- `isoStandard`, `isoType`, `isoSizeG`: Normbezug, aktuell ISO 17717:2024.
- `isoBurstDiameterMinM`: Mindest-Berstdurchmesser aus ISO 17717 Tabelle 5 oder 6.
- `isoInflatableInspectionDiameterMinM`: Pruefdurchmesser aus ISO 17717 Tabelle B.1 oder B.2.
- `costMethod`: Herkunft oder Fit-Methode der Kosten.

Stratoflights-Modelle verwenden direkte Shoppreise und Herstellerdaten. ISO-T2-Referenzmodelle verwenden ISO-Mindestwerte fuer Berst- und Pruefdurchmesser; ihre Kosten sind ein Marktfit aus Stratoflights, High Altitude Science, Hwoyee/weatherballoons.net, Rocketman/Kaymont und Overlook Horizon, weil ISO 17717 keine Preise enthaelt.

## BalloonMaterialModel

Materialien modifizieren ein Ballonmodell:

- `massMultiplier`
- `burstDiameterMultiplier`
- `costMultiplier`

Dadurch lassen sich Varianten simulieren, ohne jeden Ballon mehrfach anzulegen.

## AtmosphereModel

Aktuell wird `kind: "isa"` unterstuetzt. `surfaceTemperatureK` und `surfacePressurePa` erlauben einfache Tagesvarianten.
