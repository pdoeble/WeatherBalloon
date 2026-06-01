# Physics Assumptions

Diese Seite beschreibt exakt die Formeln, die die App aktuell fuer Vorentwurf, Simulation und Kostenoptimierung nutzt.

## Modellguete

Die Herangehensweise ist fuer eine fruehe, kostengetriebene Vorauslegung plausibel:

- Alle Kandidaten werden mit denselben physikalischen Annahmen verglichen.
- Gasmenge, Gasexpansion, Auftrieb, Widerstand und Flugzeit sind dimensionskonsistent modelliert.
- Die Optimierung sucht pro Kombination die kleinste machbare Fuellung und minimiert dadurch die Kosten bei positivem Gaspreis.

Sie ist kein Flugfreigabe- oder Sicherheitsnachweis. Herstellerdaten, reale Wetterprofile, rechtliche Grenzen und reale Missionshardware muessen vor einer Mission separat validiert werden.

## 1. Atmosphaere

Das Atmosphaerenmodell ist ISA-aehnlich. Fuer jede Schicht gilt:

```text
T(z) = T_b + L * (z - z_b)
```

Bei einer Schicht mit Temperaturgradient `L != 0`:

```text
p(z) = p_b * (T(z) / T_b)^(-g0 * M_air / (R * L))
```

Bei isothermer Schicht `L = 0`:

```text
p(z) = p_b * exp(-g0 * M_air * (z - z_b) / (R * T_b))
```

Die Luftdichte folgt aus der idealen Gasgleichung:

```text
rho_air(z) = p(z) * M_air / (R * T(z))
```

## 2. Ballongeometrie

Der Ballon wird als Kugel angenaehert:

```text
V = pi / 6 * d^3
d = cbrt(6 * V / pi)
A = pi * (d / 2)^2
```

## 3. Gasmenge und Expansion

Die Startfuellung `V0` bestimmt die Stoffmenge:

```text
n = p0 * V0 / (R * T0)
```

Fuer jede Hoehe:

```text
V(z) = n * R * T(z) / p(z)
d(z) = cbrt(6 * V(z) / pi)
```

Die effektive molare Masse des Gases wird primaer aus den Volumen-/Molanteilen der Komponenten berechnet:

```text
M_gas_eff = sum(component.volume_fraction * component.molar_mass)
m_gas = n * M_gas_eff
```

Fuer alte oder importierte Kataloge ohne `components` bleibt die bisherige Reinheitsnaeherung als Fallback gueltig:

```text
M_gas_eff = purity * M_gas + (1 - purity) * M_air
```

## 4. Massen und Auftrieb

Die Trockenmasse besteht aus Nutzlast, Rigging und Ballon:

```text
m_dry = m_payload + m_rigging + m_balloon
m_dry_margin = m_dry * (1 + safety_margin)
```

Das Massenaequivalent des Nettoauftriebs:

```text
m_displaced(z) = rho_air(z) * V(z)
free_lift(z) = m_displaced(z) - m_gas - m_dry_margin
```

## 5. Aufstiegsgeschwindigkeit

Die App nutzt eine Terminalgeschwindigkeitsnaeherung aus Auftrieb und quadratischem Widerstand:

```text
v(z) = sqrt(2 * free_lift(z) * g0 / (Cd * rho_air(z) * A(z)))
```

Wenn `free_lift(z) <= 0`, ist der Kandidat ungueltig.

## 6. Flugzeitintegration

Die Zielhoehe wird in diskrete Hoehenschritte geteilt:

```text
dz = target_altitude / integration_steps
t = sum(dz / v(z))
average_rate = target_altitude / t
```

Aktuell verwendet die App `220` Integrationsschritte.

## 7. Winddrift

Ruecken- und Seitenwind werden als konstante horizontale Komponenten eingegeben. Sie beeinflussen aktuell nicht die vertikale Aufstiegsrate und nicht die Kostenoptimierung. Aus der simulierten Flugzeit wird eine erste Driftabschaetzung berechnet:

```text
x = v_tail * t
y = v_cross * t
r = sqrt(x^2 + y^2)
```

Dabei ist `x` die Drift in Flugrichtung, `y` die Seitendrift und `r` der horizontale Driftbetrag. Ein echtes Windprofil ueber der Hoehe ist noch nicht modelliert.

## 8. Constraints

Eine Kombination ist gueltig, wenn alle Bedingungen erfuellt sind:

```text
min_launch_diameter <= d0 <= max_launch_diameter
payload <= rated_payload
d(z) <= burst_diameter for all sampled z
free_lift(z) > 0 for all sampled z
t <= max_duration
```

## 9. Kostenoptimierung

Pro Ballon/Material/Gas-Kombination wird zuerst das groesste noch zulaessige Startvolumen bestimmt:

```text
V0_max = min(V_launch_limit, V_burst_limit_at_target)
```

Wenn dieses Volumen die Mission nicht schafft, wird die Kombination verworfen. Sonst sucht eine binaere Suche die kleinste machbare Fuellung:

```text
V0_best = smallest feasible V0 in [V0_min, V0_max]
```

Die Zielfunktion nutzt das glatte lineare Gas-Kostenmodell:

```text
gas_cost_smooth = gas_handling_cost + V0_best * gas_cost_per_m3
total_cost = balloon_cost + gas_cost_smooth
```

Zusaetzlich wird, falls Preisproben vorhanden sind, ein realistischeres Package-Modell berechnet:

```text
gas_cost_package = min over samples(ceil(V0_best / sample_volume_m3) * sample_price_eur)
total_cost_package = balloon_cost + gas_cost_package
```

Alle gueltigen Kandidaten werden nach dem Smooth-`total_cost` sortiert. Package-Kosten sind eine Beschaffungsanzeige, nicht die Optimierer-Zielfunktion.

## 10. Nicht modelliert

- Hoehenabhaengige Windprofile, Landeellipse und Luftraumfreigabe.
- Temperaturdifferenz zwischen Gas und Umgebung.
- Ballon-Alterung, Chargentoleranzen, Feuchte und UV-Einfluss.
- Fallschirm, Tracker, Nutzlasttraeger und Startprozedur jenseits der Riggingmasse.
- Flaschenmiete, Versand, Gasverlust beim Fuellen und verbindliche Lieferantenangebote.
