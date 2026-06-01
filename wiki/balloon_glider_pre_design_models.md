# Vorauslegungs-Modelle fuer einen hochalt ausgesetzten Segel-UAV-Gleiter

**Zweck:** technische Spezifikation fuer Codex zur Umsetzung eines interaktiven Vorentwurfs-Visualisierers und spaeteren Optimierers.
**Scope:** zivile, nicht angetriebene oder optional schwach angetriebene Segelflug-Performance eines unbemannten Gleiters nach Aussetzen aus grosser Hoehe. Keine Ziel-/Waffennutzungslogik, keine Missionsplanung gegen Ziele, keine Guidance-/Targeting-Modelle.
**Stand:** 2026-06-01. Werte sind Vorentwurfsannahmen; sie muessen spaeter mit Messdaten, XFOIL/CFD, Strukturtests und realen Massen kalibriert werden.

---

## 0. Kernidee

Die App soll nicht sofort ein einzelnes Flugzeug auslegen, sondern zuerst einen **Design-Space-Explorer** bereitstellen:

- Eingaben: Profil, Nutzlast, Startmasse oder Nutzlastmasse, baubare Streckung, baubare Profildicke, Starthoehe, Mindest-/Maximalgeschwindigkeit, Lieferzeit-/Zeitlimit, Reichweite, Windprofil optional.
- Ausgaben: zulaessige und unzulaessige Bereiche fuer Fluegelflaeche `S`, Streckung `AR`, Spannweite `b`, mittlere Tiefe `c_bar`, Geschwindigkeit, Machzahl, Reynolds-Zahl, Gleitzahl, Flugzeit, Reichweite und Massenanteile.
- Spaeter: Optimierer mit Zielfunktion `min(m0)` oder `max(payload_fraction)` unter Nebenbedingungen.

Wichtig:

> Aus Reichweite allein folgt keine eindeutige ideale Fluegelflaeche. Im einfachen Parabelpolaren-Modell bestimmt `S` vor allem Geschwindigkeit, Machzahl, Reynolds-Zahl, Stallreserve und Strukturmasse. Die maximale Gleitzahl wird primaer durch `CD0`, `AR` und `e` bestimmt.

---

## 1. Einheiten und Konventionen

Alle internen Rechnungen in SI-Einheiten.

| Symbol | Einheit | Bedeutung |
|---|---:|---|
| `m0` | kg | Startmasse / Aussetzmasse des Gleiters |
| `m_payload` | kg | Nutzlastmasse |
| `W = m0 g0` | N | Gewichtskraft |
| `S` | m^2 | Fluegelreferenzflaeche, Planformflaeche |
| `b` | m | Spannweite |
| `AR = b^2/S` | - | Streckung |
| `c_bar = S/b` | m | mittlere aerodynamisch naeherungsweise relevante Tiefe |
| `lambda` | - | Zuspitzung `c_tip/c_root` |
| `tc = t/c` | - | relative Profildicke |
| `rho` | kg/m^3 | Luftdichte |
| `mu` | Pa s | dynamische Viskositaet |
| `a` | m/s | Schallgeschwindigkeit |
| `V_TAS` | m/s | wahre Fluggeschwindigkeit relativ zur Luft |
| `V_ground` | m/s | Geschwindigkeit ueber Grund |
| `M = V_TAS/a` | - | Machzahl |
| `Re = rho V_TAS c_bar / mu` | - | Reynolds-Zahl |
| `q = 0.5 rho V_TAS^2` | Pa | dynamischer Druck |
| `CL`, `CD` | - | Gesamtflugzeug-Auftriebs-/Widerstandsbeiwert |
| `E = L/D = CL/CD` | - | Gleitzahl |
| `gamma` | rad | Gleitbahnwinkel, positiv als Sinkwinkel definieren |

Konstanten:

```text
G0 = 9.80665          # m/s^2
R_AIR = 287.05287     # J/(kg K)
GAMMA_AIR = 1.4       # -
```

---

## 2. Quellenregister

Diese Quellen sind fuer Defaultwerte, Modellwahl und Validierung vorgesehen. Die URLs sollen in der App nicht zwingend angezeigt werden, aber in der Dokumentation erhalten bleiben.

| ID | Quelle | Relevanz | URL |
|---|---|---|---|
| S1 | NASA Glenn, Lift Equation | Grundgleichung `L = CL * 0.5*rho*V^2*S` | https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-equation/ |
| S2 | NASA Glenn, Drag Equation / Drag Coefficient | Grundgleichung fuer Widerstand und Hinweis auf Referenzflaeche | https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/ |
| S3 | NASA Glenn, L/D Ratio | `L/D = d/h = 1/tan(gamma)`, Gleitzahl als Reichweitenmass | https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-to-drag-l-d-ratio/ |
| S4 | NASA Glenn, induced drag coefficient | induzierter Widerstand `CDi = CL^2/(pi*AR*e)` | https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/induced-drag-coefficient/ |
| S5 | U.S. Standard Atmosphere 1976, NASA NTRS | Atmosphaerenmodell bis 85 km | https://ntrs.nasa.gov/citations/19770009539 |
| S6 | PDAS Standard Atmosphere tables | tabellierte ISA-1976-Werte inkl. Dichte, Schallgeschwindigkeit, Viskositaet | https://www.pdas.com/bigtables.html |
| S7 | UIUC Airfoil Data Site, Selig | Profilkoordinaten fuer ca. 1650 Profile | https://m-selig.ae.illinois.edu/ads/coord_database.html |
| S8 | UIUC Low-Speed Airfoil Tests, Selig | experimentelle Low-Re-Profilpolaren fuer Modellflug/small UAS | https://michaelselig.com/ |
| S9 | AirfoilTools | XFOIL-basierte Polaren, Re-Filter, Profildicke/Camber-Filter | https://airfoiltools.com/search/index |
| S10 | Drela & Youngren, XFOIL | 2D-Profilanalyse, viskos/inviszid, Karman-Tsien-Korrektur | https://link.springer.com/chapter/10.1007/978-3-642-84010-4_1 |
| S11 | Scholz/HAW Hamburg, Oswald factor estimation | Vorentwurfsabschaetzung des Spannweiteneffizienz-/Oswald-Faktors | https://www.fzt.haw-hamburg.de/pers/Scholz/OPerA/OPerA_PRE_DLRK_12-09-10_MethodOnly.pdf |
| S12 | Raymer wing weight equation, via RCAIDE docs | empirische Fluegelmassenformel mit `AR`, `S`, `tc`, `Nz` | https://www.docs.rcaide.leadsresearchgroup.com/_autosummary/RCAIDE.Library.Methods.Mass_Properties.Weight_Buildups.Conventional.Transport.Raymer.compute_main_wing_weight.html |
| S13 | AeroSandbox Raymer/Torenbeek implementations | Open-Source-Implementierung klassischer Gewichtskorrelationen | https://aerosandbox.readthedocs.io/ |
| S14 | JAFM 2024, Automated Design Process of Fixed Wing UAV Maximizing Endurance | UAV-Vorentwurfsworkflow mit OpenVSP, VSPAERO, XFOIL, Python, Gewicht, Drag, Stall | https://www.jafmonline.net/article_2498_399ba3a124920d44bb412dcea05a2471.pdf |
| S15 | Ananda, Sukumar, Selig 2015, low-Re finite wings | Low-Re-Wing-Daten, AR 2-5, Re 50k-150k typisch fuer viele small UAVs | https://m-selig.ae.illinois.edu/pubs/AnandaSukumarSelig-2015-AeroSciTech-LowReWings.pdf |
| S16 | NASA Helios Prototype Fact Sheet | HALE-UAV-Referenz: AR ~31, 12% Dicke, Carbon spar/ribs, Styrofoam LE, Kunststofffolie | https://www.nasa.gov/wp-content/uploads/2021/09/120318main_FS-068-DFRC.pdf |
| S17 | U.S. Air Force RQ-4 Global Hawk Fact Sheet | HALE-UAV-Referenz: Spannweite, Masse, Composite wings, Payload, Ceiling | https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104516/rq-4-global-hawk/ |
| S18 | AALTO/Zephyr technical interface document | Zephyr HAPS: ca. 75 kg, 25 m Spannweite, Betrieb bis ca. 80,000 ft | https://www.aaltohaps.com/wp-content/uploads/2026/02/Tech-Interface-Document_130226.pdf |
| S19 | ACP Composites material reference | CF/GF/Kevlar-Laminat-Kennwerte, Dichten, Modul, Festigkeit | https://acpcomposites.com/wp-content/uploads/2023/12/Mechanical-Properties-of-Carbon-Fiber-Composite-Materials.pdf |
| S20 | Rock West / Toray T300 data sheet | T300 Carbonfaser: Zugfestigkeit, Modul, Dichte | https://www.rockwestcomposites.com/on/demandware.static/Sites-RWC-Site/Sites-rwc-master-catalog/-/wysiwyg/T300DataSheet_1.pdf |
| S21 | Goodfellow E-glass/epoxy | GFK-/E-glass-Epoxy-Materialeigenschaften | https://www.goodfellow.com/global/resources/e-glass-epoxy-sheet-material-information/ |
| S22 | Borrega et al., Mechanics of Balsa | Balsa-Mechanik, starke Dichteabhaengigkeit, Modul/Festigkeit | https://www.sciencedirect.com/science/article/pii/S0167663615000216 |
| S23 | Wood Database, Balsa | Balsa-Dichte grob 8-14 lb/ft^3 | https://www.wood-database.com/balsa/ |
| S24 | EPS ASTM C578 data sheet | EPS-Dichte-/Druckfestigkeitsklassen | https://universalconstructionfoam.com/downloads/eps-data-sheet.pdf |
| S25 | Fixed-wing UAV design paper, SciDirect 2023 | Beispiel fuer UAV Design Point: Wing loading 3 lbf/ft^2, T/W 0.3 | https://www.sciencedirect.com/science/article/pii/S2090447922004051 |
| S26 | High-aspect-ratio wing review | HAR/UHAR-Fluegel, UAV- und Seglerbeispiele, Global Hawk AR ~25 | https://www.sciencedirect.com/science/article/pii/S0376042124000095 |

---

## 3. Atmosphaerenmodell

### 3.1 Default

Nutze **U.S. Standard Atmosphere 1976** bis 85 km.

Minimal benoetigte Funktionen:

```python
def atmosphere_isa1976(h_m: float) -> AtmosphereState:
    return {
        "T": T,       # K
        "p": p,       # Pa
        "rho": rho,   # kg/m^3
        "a": a,       # m/s
        "mu": mu,     # Pa s
        "nu": mu/rho, # m^2/s
    }
```

### 3.2 Schallgeschwindigkeit

\[
a = \sqrt{\gamma R T}
\]

### 3.3 Dynamische Viskositaet nach Sutherland

\[
\mu = \mu_0 \left(\frac{T}{T_0}\right)^{3/2}\frac{T_0 + S_\mu}{T + S_\mu}
\]

Default:

```text
mu0 = 1.716e-5 Pa s
T0 = 273.15 K
S_mu = 110.4 K
```

### 3.4 Referenzwerte fuer Plausibilitaetschecks

Die Werte sind mit ISA-1976-Formeln naeherungsweise berechnet. Codex soll diese als Unit-Test verwenden, Toleranz z. B. 1-2%.

| Hoehe h | T | p | rho | a | rho/rho0 |
|---:|---:|---:|---:|---:|---:|
| 0 m | 288.15 K | 101325 Pa | 1.2250 kg/m^3 | 340.29 m/s | 1.000 |
| 11 km | 216.65 K | 22632 Pa | 0.3639 kg/m^3 | 295.07 m/s | 0.297 |
| 20 km | 216.65 K | 5475 Pa | 0.0880 kg/m^3 | 295.07 m/s | 0.0719 |
| 30 km | 226.65 K | 1172 Pa | 0.0180 kg/m^3 | 301.80 m/s | 0.0147 |
| 36 km | 239.85 K | 484 Pa | 0.00703 kg/m^3 | 310.47 m/s | 0.00574 |
| 40 km | 251.05 K | 278 Pa | 0.00385 kg/m^3 | 317.63 m/s | 0.00314 |

### 3.5 Windmodell

Version 0.1: windlos.
Version 0.2: tabelliertes Windprofil `u_wind(h)` entlang Flugrichtung.

```python
def wind_along_track(h_m: float) -> float:
    # positive Werte = Rueckenwind, negative Werte = Gegenwind
    return interpolate(wind_profile_table, h_m)
```

---

## 4. Geometriemodell

### 4.1 Grundgeometrie

\[
b = \sqrt{AR \cdot S}
\]

\[
\bar{c} = \frac{S}{b} = \sqrt{\frac{S}{AR}}
\]

Bei Trapezfluegel:

\[
S = \frac{b}{2}(c_\text{root}+c_\text{tip})
\]

\[
\lambda = \frac{c_\text{tip}}{c_\text{root}}
\]

\[
c_\text{root} = \frac{2S}{b(1+\lambda)}
\]

\[
c_\text{tip} = \lambda c_\text{root}
\]

Naeherung fuer mittlere aerodynamische Tiefe bei Trapez:

\[
MAC = \frac{2}{3} c_\text{root}\frac{1+\lambda+\lambda^2}{1+\lambda}
\]

### 4.2 Defaultparameter fuer Vorentwurf

| Parameter | Default | Bereich | Kommentar |
|---|---:|---:|---|
| `lambda` | 0.45 | 0.3-1.0 | 0.4-0.6 oft guter Kompromiss fuer Induzierter Widerstand/Struktur/Stall |
| `sweep_quarter_chord` | 0 deg | 0-10 deg | fuer langsame UAVs meist ungepfeilt |
| `dihedral` | 3 deg | 0-10 deg | Stabilitaet; nicht im Reichweitenmodell |
| `twist_tip` | -1.5 deg | -0.5 bis -4 deg | Stallverhalten; spaeter im 3D-Modell |
| `tail_area_ratio` | 0.18 | 0.12-0.30 | Leitwerksflaeche relativ zu Fluegelflaeche, nur Initialwert |

---

## 5. Profil- und Polarenmodell

### 5.1 Profilbibliothek

Die Profilbibliothek soll als Datenbank implementiert werden:

```python
@dataclass
class Airfoil:
    name: str
    thickness_ratio: float
    camber_ratio: float | None
    source: str
    polar_tables: list[AirfoilPolarTable]
    notes: str
```

`AirfoilPolarTable`:

```python
@dataclass
class AirfoilPolarTable:
    re: float
    mach: float | None
    ncrit: float | None
    alpha_deg: np.ndarray
    cl: np.ndarray
    cd: np.ndarray
    cm: np.ndarray | None
    source: str
```

### 5.2 Empfohlene erste Profilliste

Diese Liste ist bewusst klein. Codex soll die App so bauen, dass neue Profile per JSON/CSV hinzukommen koennen.

| Profil | t/c ca. | Kategorie | Startnutzung | Quelle/Basis |
|---|---:|---|---|---|
| NACA 0009 | 9% | symmetrisch, duenn | schneller, wenig Moment, einfache Struktur | UIUC/AirfoilTools |
| NACA 0012 | 12% | symmetrisch, robust | Baseline, Validierung | UIUC/AirfoilTools |
| NACA 2412 | 12% | leicht gewoelbt | klassisches gutmuetiges UAV-/Modellflugprofil | UIUC/AirfoilTools |
| NACA 4412 | 12% | staerker gewoelbt | mehr Auftrieb, niedrige Speed | UIUC/AirfoilTools |
| Clark Y | ~11.7% | flache Unterseite, gut baubar | einfache Bauweise, gutmuetig | UIUC/AirfoilTools |
| SD7037 | ~9% | Low-Re Segel-/UAV-Profil | kleine bis mittlere UAVs | UIUC/AirfoilTools/Selig |
| SD7003 | ~8.5% | Low-Re | niedrige Reynolds-Zahlen | UIUC/AirfoilTools/Selig |
| S3021 | ~9.5% | Segelmodell/Low-Re | effiziente kleine Gleiter | UIUC/AirfoilTools/Selig |
| E387 | ~9% | Low-Re | Referenzprofil fuer Low-Re-Tests | UIUC/Selig |
| S1223 | ~12% | sehr hoher Auftrieb | niedrige Geschwindigkeit, aber Drag kritisch | UIUC/AirfoilTools |
| MH32 | ~8.7% | schneller Modellsegler | hoeherer Speed, geringere Dicke | UIUC/AirfoilTools |
| AG35/AG36 | ~8-9% | Drela low-Re Familie | effiziente kleine Segler | UIUC/AirfoilTools |

### 5.3 Polarennutzung

Fuer Version 0.1 genuegt eine vereinfachte Polare pro Profil:

\[
c_d = c_{d,\min} + k_\text{prof}(c_l - c_{l,cdmin})^2
\]

Fuer Version 0.2: Tabelleninterpolation ueber `Re`, `alpha` und optional `Mach`:

```python
def airfoil_coefficients(airfoil, alpha_deg, Re, Mach):
    # 1) relevante Polartabellen finden
    # 2) in Re logarithmisch interpolieren
    # 3) in alpha linear/spline interpolieren
    # 4) falls Machdaten fehlen: Mach-Guardrail statt blind extrapolieren
    return cl_2d, cd_2d, cm_2d, validity_flags
```

### 5.4 Gueltigkeitsflags

```text
POLAR_OK
RE_BELOW_TABLE
RE_ABOVE_TABLE
MACH_OUT_OF_RANGE
ALPHA_OUT_OF_RANGE
CL_NEAR_STALL
CL_POST_STALL
XFOIL_NONCONVERGED
```

Bei `RE_BELOW_TABLE`, `MACH_OUT_OF_RANGE` oder `CL_POST_STALL` keine harte Extrapolation ohne Warnung.

---

## 6. Aerodynamisches Gesamtmodell

### 6.1 Low-Fidelity-Parabelpolare

Version 0.1:

\[
C_D = C_{D0} + k C_L^2
\]

\[
k = \frac{1}{\pi e AR}
\]

\[
E(C_L) = \frac{C_L}{C_{D0}+kC_L^2}
\]

Optimum:

\[
C_{L,\text{best}} = \sqrt{\frac{C_{D0}}{k}}
\]

\[
E_\text{max} = \frac{1}{2\sqrt{C_{D0}k}}
\]

\[
E_\text{max} = \frac{1}{2}\sqrt{\frac{\pi e AR}{C_{D0}}}
\]

### 6.2 Profilpolare plus induzierter Widerstand

Version 0.2:

\[
C_D = C_{D,profile}(C_L, Re, M) + C_{D,i} + C_{D,body} + C_{D,tail} + C_{D,misc} + C_{D,wave}
\]

\[
C_{D,i}=\frac{C_L^2}{\pi e AR}
\]

Naeherung fuer 2D-zu-3D:

- Nutze `CL` als Gesamtflugzeugbeiwert.
- Fuer den Fluegel setze initial `cl_section ~= CL / eta_CL`, mit `eta_CL = 0.95...1.05`.
- In Version 0.3 kann eine Lifting-Line-/VLM-Korrektur eingebaut werden.

### 6.3 Nullwiderstand `CD0`

Version 0.1: direkter Defaultwert aus Bauweise.
Version 0.2: Komponentenweise:

\[
C_{D0} = C_{D0,wing} + C_{D0,fuselage} + C_{D0,tail} + C_{D0,misc}
\]

\[
C_{D0,wing} \approx c_{d,profile,min} \cdot FF_\text{wing}\cdot Q_\text{wing}\cdot \frac{S_\text{wing,wet}}{S}
\]

Fuer einen duennen Fluegel grob:

\[
S_\text{wing,wet} \approx 2.0 S \cdot (1 + 0.2 tc)
\]

`FF`, `Q` sind Form-/Interferenzfaktoren. Fuer den ersten Visualizer genuegt ein pauschaler Korrekturfaktor.

### 6.4 Oswald-/Spannweiteneffizienz `e`

Defaultwerte:

| Geometrie/Qualitaet | `e` Default | Bereich | Quelle/Basis |
|---|---:|---:|---|
| Rechteckfluegel, einfache Enden | 0.70 | 0.60-0.78 | NASA induced drag + Scholz/HAW Vorentwurfslogik |
| Trapezfluegel, guter Grundriss | 0.82 | 0.75-0.88 | Scholz/HAW, Raymer/Torenbeek-Praxis |
| sehr sauberer Segler-/HALE-Fluegel | 0.90 | 0.86-0.95 | HAR-/Seglerpraxis, nur bei sauberem Aufbau |
| sehr niedrige AR oder starke Stoerungen | 0.60 | 0.50-0.70 | konservativer Guardrail |

Implementiere als Funktion:

```python
def estimate_oswald(AR, taper, sweep_quarter_chord_deg, build_quality):
    e_base = lookup_by_build_quality(build_quality)
    taper_penalty = ...
    sweep_penalty = ...
    ar_penalty = ...
    return clamp(e_base * taper_penalty * sweep_penalty * ar_penalty, 0.45, 0.95)
```

### 6.5 Kompressibilitaet / Machzahl

Fuer Version 0.1:

- Keine fragwuerdige Drag-Rise-Extrapolation erzwingen.
- Stattdessen harte Warn- und Abbruchgrenzen:

| Bereich | Bewertung |
|---:|---|
| `M < 0.3` | inkompressibel ok |
| `0.3 <= M < 0.5` | Kompressibilitaet leicht relevant; Polaren mit Vorsicht |
| `0.5 <= M < 0.7` | kritisch fuer einfache UAV-Profile; Drag-rise/Profilvaliditaet pruefen |
| `M >= 0.7` | fuer diesen Low-Fidelity-Visualizer ungueltig, ausser explizites transsonisches Modell vorhanden |

Optionaler Penaltypfad fuer Visualisierung, nicht fuer finale Optimierung:

\[
C_{D,wave} = K_w \max(0, M - M_\text{crit})^4
\]

Default:

```text
K_w = 20...80
M_crit = user_input or conservative function(profile_thickness, CL)
```

Wenn kein belastbares transsonisches Modell vorliegt, soll der Optimierer Designs mit `M > M_limit` verwerfen statt sie ueber diesen Term scheinbar praezise zu bewerten.

### 6.6 Reynolds-Zahl

\[
Re = \frac{\rho V \bar{c}}{\mu}
\]

Flags:

| Re-Bereich | Bewertung |
|---:|---|
| `< 50,000` | sehr kritisch; viele XFOIL/Profilpolaren unzuverlaessig |
| `50,000...150,000` | typischer small-UAV-Low-Re-Bereich, aber stark profil-/oberflaechenabhaengig |
| `150,000...1,000,000` | guter Bereich fuer viele Modell-/UAV-Polaren |
| `>1,000,000` | fuer small-UAV-Polaren ggf. oberhalb Tabelle, aber aerodynamisch oft weniger problematisch |

Ananda/Selig nennen Re 50k-150k als typisch fuer viele small-scale UAVs in ihren Low-Re-Wing-Tests; AirfoilTools stellt XFOIL-Polaren haeufig im Bereich 50k bis 1M bereit.

---

## 7. Flugmechanik- und Trajektorienmodell

### 7.1 Stationaerer Gleitflug

Lift und Drag:

\[
L = C_L q S
\]

\[
D = C_D q S
\]

\[
q = \frac{1}{2}\rho V^2
\]

Stationaere Naeherung fuer kleine Sinkwinkel:

\[
L \approx W
\]

Daraus:

\[
V(h, C_L)=\sqrt{\frac{2W}{\rho(h)S C_L}}
\]

Gleitzahl:

\[
E = \frac{L}{D} = \frac{C_L}{C_D}
\]

Sinkwinkel:

\[
\tan(\gamma)=\frac{1}{E}
\]

### 7.2 Optimales Gleiten je Hoehe

Fuer jede Hoehe `h_i`:

```python
def best_glide_at_height(design, h_i):
    atm = atmosphere(h_i)
    candidates = []
    for CL in CL_grid:
        V = sqrt(2*W/(rho*S*CL))
        M = V/a
        Re = rho*V*c_bar/mu
        CD = aircraft_drag(design, CL, Re, M)
        E = CL/CD
        if constraints_local_ok(CL, V, M, Re):
            candidates.append((E, CL, CD, V, M, Re))
    return max(candidates, key=E)
```

In Version 0.1 kann direkt `CL_best` aus der Parabelpolare verwendet werden, aber trotzdem muessen `V`, `M`, `Re`, `CLmax` geprueft werden.

### 7.3 Diskrete Missionsintegration

Hoehe von `h_start` nach `h_end` in Stufen `dh`, z. B. 100 m bis 1000 m.

Fuer jede Stufe:

\[
E_i = \frac{C_{L,i}}{C_{D,i}}
\]

\[
\gamma_i = \arctan\left(\frac{1}{E_i}\right)
\]

\[
V_{x,air,i}=V_i\cos(\gamma_i)=V_i\frac{E_i}{\sqrt{1+E_i^2}}
\]

\[
V_{z,i}=V_i\sin(\gamma_i)=V_i\frac{1}{\sqrt{1+E_i^2}}
\]

\[
\Delta t_i = \frac{|\Delta h_i|}{V_{z,i}}
\]

\[
\Delta x_{air,i} = V_{x,air,i}\Delta t_i
\]

Mit Wind entlang Kurs:

\[
\Delta x_{ground,i} = (V_{x,air,i}+u_{wind,i})\Delta t_i
\]

Summen:

\[
R_{air}=\sum_i \Delta x_{air,i}
\]

\[
R_{ground}=\sum_i \Delta x_{ground,i}
\]

\[
t_{mission}=\sum_i \Delta t_i
\]

### 7.4 Einfachster Reichweitencheck

Wenn keine Hoehenvariation betrachtet wird:

\[
R_{air} \approx E_{eff}(h_{start}-h_{end})
\]

`E_eff` darf nicht einfach `Emax` am Boden sein. Fuer 36 km Start muss `E_eff` aus der Hoehenintegration kommen, weil `M` und `Re` den Betrieb limitieren koennen.

---

## 8. Fluegelflaechen- und Streckungsauslegung

### 8.1 Gegebenes `m0`, `S`, `AR`

Der Visualizer berechnet direkt:

1. `b = sqrt(AR*S)`
2. `c_bar = S/b`
3. `W/S`
4. `CL_best`, `Emax`
5. `V(h)`, `M(h)`, `Re(h)`
6. `R`, `t`
7. Constraints und Feasibility.

### 8.2 `S` aus Speed-Constraint

Am Punkt besten Gleitens:

\[
V_{best}(h)=\sqrt{\frac{2W}{\rho(h)S C_{L,best}}}
\]

Um bei einer Referenzhoehe `h_ref` eine Zielgeschwindigkeit `V_target` zu erreichen:

\[
S = \frac{2W}{\rho(h_{ref})V_{target}^2 C_{L,best}}
\]

Wichtige Wahl fuer `h_ref`:

| Wahl | Bedeutung |
|---|---|
| `h_ref = h_start` | konservativ fuer Mach-/Steuerbarkeit direkt nach Aussetzen |
| `h_ref = 20 km` | relevant, wenn oberste Phase steiler/ballistisch akzeptiert wird |
| `h_ref = h_mid` | mittlere Performance-Schaetzung |
| `h_ref = h_end` | Bodengeschwindigkeit/Stall bei dichter Luft |

### 8.3 Flaechenuntergrenze gegen Stall

Fuer eine gegebene maximale zulaessige `CL_use <= CLmax/SF_stall`:

\[
S \ge \frac{2W}{\rho V^2 C_{L,use}}
\]

Wenn ein Mindest-Speed `V_min` eigentlich eine **Stall-/Kontrollgeschwindigkeitsgrenze nach unten** ist, muss gelten:

\[
V(h) \ge V_{min}
\]

Das erzeugt eine Obergrenze fuer `S` bei gegebenem `CL`:

\[
S \le \frac{2W}{\rho(h)V_{min}^2 C_L}
\]

Wenn dagegen `V_min` als **maximal erlaubte niedrige Speed fuer Flugfaehigkeit aus 36 km** gemeint ist, muss die UI das klar benennen. Besser zwei Parameter trennen:

```text
V_air_min_required   # Mindestfahrt fuer Mission/Steuerung, V >= Wert
V_air_max_allowed    # Maximalfahrt wegen Mach/Struktur, V <= Wert
```

### 8.4 Flaechenuntergrenze gegen Machlimit

Mit `V <= M_limit * a(h)`:

\[
S \ge \frac{2W}{\rho(h)(M_{limit}a(h))^2 C_L}
\]

Bei 36 km ist das oft der dominierende Constraint.

### 8.5 Spannweiten- und Streckungsgrenzen

\[
b = \sqrt{AR S} \le b_{max}
\]

\[
AR \le AR_{build,max}
\]

Daraus:

\[
S \le \frac{b_{max}^2}{AR}
\]

und:

\[
AR \le \frac{b_{max}^2}{S}
\]

### 8.6 Zieldefinition fuer "ideale Fluegelflaeche"

Die App soll mindestens drei Modi anbieten:

| Modus | Zielfunktion | Typisches Ergebnis |
|---|---|---|
| `best_range` | maximiere `R` | grosse `AR`, sauberer Fluegel, oft groesser/leichter |
| `min_mass` | minimiere `m0` bei `R >= R_req`, `t <= t_max` | kleinste zulaessige Flaeche/Spannweite mit genug Performance |
| `max_payload_fraction` | maximiere `m_payload/m0` | Strukturmasse entscheidet, `AR` nicht immer maximal |
| `fast_delivery` | minimiere `t` bei `R >= R_req` | kleinere Flaeche/hoehere Speed, Machlimit kritisch |

---

## 9. Massen- und Strukturmodell

### 9.1 Massenbilanz

\[
m_0 = m_{payload}+m_{wing}+m_{fuselage}+m_{tail}+m_{avionics}+m_{energy}+m_{actuators}+m_{margin}
\]

Fuer reinen Gleiter kann `m_energy` klein sein, aber Avionik/Aktuatoren/Batterie fuer Steuerung bleiben erforderlich.

### 9.2 Iterativer Loesungsansatz

Da `m_wing` von `m0` abhaengt:

```python
def solve_mass(payload, geometry, build_class):
    m0 = initial_guess(payload)
    for _ in range(max_iter):
        masses = estimate_component_masses(m0, geometry, build_class)
        m0_new = payload + sum_non_payload(masses)
        if abs(m0_new - m0) / m0 < 1e-4:
            break
        m0 = 0.5*m0 + 0.5*m0_new
    return m0, masses
```

### 9.3 Fluegelmassenmodell A: Raymer-Korrelation

Raymer-Form fuer Fluegelmasse, wie in RCAIDE dokumentiert:

\[
W_{wing} = 0.0051(W_{dg}N_z)^{0.557}S_w^{0.649}A^{0.5}(t/c)^{-0.4}(1+\lambda)^{0.1}\cos(\Lambda)^{-1.0}S_{cs}^{0.1}
\]

Einheiten dieser klassischen Form sind imperial; bei Verwendung SI <-> imperial sauber konvertieren.

Variablen:

| Symbol | Bedeutung |
|---|---|
| `W_dg` | design gross weight |
| `N_z` | ultimate load factor |
| `S_w` | wing area |
| `A` | aspect ratio |
| `t/c` | thickness ratio |
| `lambda` | taper ratio |
| `Lambda` | quarter-chord sweep |
| `S_cs` | control surface area |

**Hinweis:** Diese Korrelation stammt aus bemannter Flugzeugstatistik und ist fuer kleine UAVs/ultraleichte HALE-Strukturen nicht automatisch gueltig. Deshalb nur als Modelloption und Vergleichswert verwenden.

### 9.4 Fluegelmassenmodell B: skalierte Bauweisen-Prior

Fuer kleine UAVs besser als editierbarer Prior:

\[
m_{wing}=\sigma_{wing,ref} S
\left(\frac{AR}{AR_{ref}}\right)^p
\left(\frac{tc_{ref}}{tc}\right)^q
\left(\frac{n_{ult}}{n_{ult,ref}}\right)^r
\left(\frac{m_0}{m_{0,ref}}\right)^s
\]

Default-Referenzen:

```text
AR_ref = 10
tc_ref = 0.12
n_ult_ref = 5.7        # z. B. limit 3.8 * 1.5
m0_ref = 10 kg
```

Exponenten-Defaults:

| Exponent | Default | Bereich | Bedeutung |
|---|---:|---:|---|
| `p` | 0.8 | 0.5-1.5 | AR-Strukturstrafe |
| `q` | 0.8 | 0.4-1.4 | duenneres Profil = schwerere Struktur |
| `r` | 0.5 | 0.3-0.8 | Lastvielfach-Strafe |
| `s` | 0.3 | 0.2-0.6 | Skalierung mit Gesamtmasse |

Dieses Modell ist absichtlich als kalibrierbare Vorentwurfsfunktion definiert.

### 9.5 Fluegelmassenmodell C: einfacher Balken-/Holmcheck

Fuer jedes Design zusaetzlich strukturmechanischen Plausibilitaetscheck berechnen.

Elliptische Auftriebsverteilung, Wurzelbiegemoment pro Halbfluegel grob:

\[
M_{root} \approx \frac{n W b}{8}
\]

Konservativer Rechtecklast-Check:

\[
M_{root} \approx \frac{n W b}{4}\cdot C_{load}
\]

mit `C_load = 0.35...0.6` je nach Lastverteilung. Fuer elliptisch liegt man niedriger als Rechtecklast.

Holmhoehe:

\[
h_{spar} \approx \eta_h tc c_{root}
\]

Default:

```text
eta_h = 0.55...0.75
```

Erforderliche Gurtkraft:

\[
F_{cap} \approx \frac{M_{root}}{h_{spar}}
\]

Erforderliche Gurtflaeche:

\[
A_{cap} \ge \frac{F_{cap}}{\sigma_{allow}}
\]

Gurtmasse grob:

\[
m_{caps} \approx 2 b A_{cap} \rho_{cap} k_{joint}
\]

Default:

```text
k_joint = 1.2...1.8
```

Dieser Check soll keine Detailstruktur ersetzen, aber unplausibel hohe AR/duenne Profile markieren.

---

## 10. Bauweisen und Defaultwerte

### 10.1 Materialkennwerte fuer Defaults

Diese Werte sind fuer Vorentwurf, nicht fuer finale Festigkeitsnachweise.

| Material / Halbzeug | Dichte | E-Modul | Festigkeit | Verwendung | Quelle |
|---|---:|---:|---:|---|---|
| EPS-Schaum | ca. 10-30 kg/m^3 | sehr niedrig | Druckfestigkeit typ. 70-200 kPa je Typ | Kern, Form, nicht primaere Struktur | S24 |
| Balsa | ca. 128-224 kg/m^3 laut Wood Database; mechanische Werte stark dichteabhaengig | bis ca. 6 GPa axial bei hoher Dichte berichtet | bis ca. 40 MPa axial Druck bei hoher Dichte berichtet | Rippen, Stege, Sandwichkern | S22, S23 |
| E-glass/Epoxy | ca. 1.8-2.0 g/cm^3 | grob 20-40 GPa laminate-abhaengig | stark lagen-/faseranteilabhaengig | GFK-Schale, robuste Struktur | S19, S21 |
| Carbon/Epoxy fabric | ca. 1.4-1.6 g/cm^3 Laminat | grob 50-100+ GPa laminate-abhaengig | stark lagenabhaengig | CFK-Schale, Holme | S19 |
| T300 Carbonfaser | ca. 1.76 g/cm^3 | 230 GPa | 3530 MPa | Referenzfaser fuer UD-Gurte | S20 |
| Kevlar/Aramid | ca. 1.4 g/cm^3 | niedriger als CF, zaeh | zugfest, druckkritisch | Schlag-/Abriebschutz, lokale Verstaerkung | S19 |
| Kunststofffolie / Mylar / Bespannfolie | ca. 20-150 g/m^2 je Produkt | - | - | ultraleichte Fluegelhaut | Produktdaten, in App als Userwert |

### 10.2 Bauklassen fuer Visualizer

Die folgenden Werte sind **Startpriors**. Quellen liefern Material- und Referenzflugzeugdaten, nicht universelle UAV-Konstanten. Deshalb soll die UI die Werte editierbar machen und die App soll spaeter reale Referenz-UAVs zur Kalibrierung aufnehmen.

| Bauklasse | Typische Struktur | `AR_build_max` | `tc_min` | `e_default` | `CD0_total_default` | `sigma_wing_ref` kg/m^2 | Anmerkung / Quellenbasis |
|---|---|---:|---:|---:|---:|---:|---|
| `foam_simple` | EPS/EPP/XPS-Kern, Tape/Folie, einfacher Holm | 6-10 | 0.12 | 0.68-0.78 | 0.045-0.080 | 0.4-1.2 | EPS-Dichte aus S24; einfach, rau, geringe AR sinnvoll |
| `foam_carbon_spar` | Schaumkern + CFK-Rohr/UD-Gurt + Folie | 8-16 | 0.10 | 0.75-0.85 | 0.030-0.060 | 0.5-1.5 | Materialbasis S19/S20/S24; small-UAV-Praxis, kalibrieren |
| `balsa_builtup` | Balsa-Rippen, Holme, Folienbespannung | 8-18 | 0.09 | 0.76-0.88 | 0.028-0.055 | 0.6-1.8 | Balsa-Dichte/Mechanik S22/S23; gute Oberflaeche moeglich |
| `gfrp_sandwich` | GFK/epoxy + Schaum/Balsa-Kern | 8-18 | 0.10 | 0.75-0.86 | 0.025-0.050 | 1.2-3.5 | GFK-Daten S19/S21; robuster aber schwerer |
| `cfrp_sandwich` | CFK-Schale/UD-Holm + Kern | 12-28 | 0.08 | 0.82-0.92 | 0.020-0.040 | 0.9-3.0 | CFK-Daten S19/S20; hohe AR moeglich, aeroelastisch pruefen |
| `hale_ultralight` | CFK-Rohrholm, Rippen, Styrofoam LE, Kunststofffolie | 20-35 | 0.10-0.12 | 0.86-0.94 | 0.025-0.045 | 0.3-1.2 | NASA Helios: AR ~31, t/c 12%, Carbon spar/ribs, Styrofoam LE, Folie; S16 |

`CD0_total_default` bezieht sich auf das Gesamtflugzeug und enthaelt Fluegel, Rumpf, Leitwerke und Kleinteile. Er ist nicht identisch mit `cd_min` des Profils.

### 10.3 Referenzflugzeuge fuer Kalibrierung

| System | Spannweite | Masse | Payload | Hoehe | AR / Geometrie | Strukturhinweis | Quelle |
|---|---:|---:|---:|---:|---|---|---|
| NASA Helios Prototype | 75.3 m | MTOW ca. 929 kg HP01; HP03 ca. 1052 kg | HP01 ca. 329 kg | bis ca. 29.5 km | AR ca. 30.9, chord 2.4 m, t/c 12% | Carbon spar, Carbon/epoxy ribs, Styrofoam LE, clear plastic film | S16 |
| RQ-4 Global Hawk | 39.8 m | MTOW 14,628 kg | 1,360 kg | 18.3 km ceiling | HAR-UAV, Review nennt AR ~25 | composite wings, aluminum semi-monocoque fuselage | S17, S26 |
| Zephyr HAPS | 25 m | ca. 75 kg | payload budget je Version | bis ~80,000 ft | sehr leichtes HAPS | solar-electric fixed-wing stratocraft | S18 |
| small low-Re UAV test regime | - | - | - | low altitude | AR 2-5 in finite-wing tests | Re 50k-150k relevant | S15 |
| fixed-wing payload UAV example | - | 9 kg target in example papers / design point 3 lbf/ft^2 in SciDirect paper | 2 kg in one UAV design paper; 3 lbf/ft^2 in another | low altitude | trainer/cargo style | conventional fixed-wing UAV | S25 |

---

## 11. Defaultbereiche fuer Vorentwurf

### 11.1 Streckung `AR`

| Klasse | `AR` Bereich | Default | Kommentar |
|---|---:|---:|---|
| einfacher Trainer-/Foam-UAV | 5-8 | 6.5 | robust, leicht baubar, schlechtere Gleitzahl |
| normaler fixed-wing UAV | 8-14 | 10 | guter Startbereich |
| effizienter Gleiter/UAV | 12-22 | 16 | Struktur beginnt stark zu dominieren |
| HALE-/Segler-artig | 20-35 | 25 | nur mit sehr leichter/steifer Struktur sinnvoll |

### 11.2 Relative Profildicke `tc`

| Zweck | Bereich | Default | Kommentar |
|---|---:|---:|---|
| schnell/duenn | 0.08-0.10 | 0.09 | wenig Strukturhoehe, Mach/Drag evtl. guenstig |
| normal UAV | 0.10-0.14 | 0.12 | guter Kompromiss |
| robust/einfach baubar | 0.14-0.18 | 0.15 | viel Holmraum, mehr Profilwiderstand moeglich |
| extrem leicht/HALE | 0.10-0.12 | 0.12 | Helios-artige Referenz, aeroelastisch kritisch |

### 11.3 Gesamt-`CD0`

| Qualitaet | `CD0_total` | Kommentar |
|---|---:|---|
| sehr sauberer CFK-/Segler-/HALE-Aufbau | 0.018-0.028 | ambitioniert |
| guter UAV | 0.025-0.040 | realistischer Startwert |
| einfacher Foam-/Balsa-UAV | 0.040-0.070 | rau, Interferenz, Kleinteile |
| sehr grob / viel externe Stoerung | 0.070-0.120 | fuer Reichweite schlecht |

### 11.4 Lastvielfache

| Parameter | Default | Bereich | Kommentar |
|---|---:|---:|---|
| `n_limit` | 3.0 | 2.0-4.0 | fuer ruhigen Gleitflug konservativ genug? Missions-/Regelungsabhaengig |
| `safety_factor` | 1.5 | 1.3-2.0 | ultimate factor |
| `n_ult` | 4.5 | 3.0-6.0 | `n_limit * safety_factor` |
| `gust_margin` | 1.2 | 1.0-2.0 | spaeter mit Gustmodell ersetzen |

Bei hochflexiblen HAR-Fluegeln ist nicht nur Festigkeit, sondern Durchbiegung/Flattern relevant. Der Visualizer soll dafuer mindestens Warnflags ausgeben.

---

## 12. Constraints und Feasibility

### 12.1 Lokale Constraints je Hoehe

| Constraint | Formel / Check | Flag |
|---|---|---|
| Stallreserve | `CL <= CLmax / SF_stall` | `STALL_MARGIN_FAIL` |
| Machlimit | `M <= M_limit` | `MACH_FAIL` |
| Reynolds-Gueltigkeit | `Re_min_table <= Re <= Re_max_table` | `RE_OUT_OF_RANGE` |
| dynamischer Druck | `q <= q_max_struct` | `Q_FAIL` |
| Speed min | `V_TAS >= V_min_air` | `SPEED_MIN_FAIL` |
| Speed max | `V_TAS <= V_max_air` | `SPEED_MAX_FAIL` |

Defaults:

```text
SF_stall = 1.2     # also CL <= CLmax/1.2
M_limit = 0.55     # konservativ fuer Low-Fidelity-UAV-Modell
Re_min_valid = 5e4
q_max_struct = user_input or derived from structure
```

### 12.2 Globale Mission Constraints

| Constraint | Check |
|---|---|
| Reichweite | `R_ground >= R_req` |
| Flugzeit | `t_mission <= t_max` |
| Spannweite | `b <= b_max` |
| Streckung | `AR <= AR_build_max` |
| Profildicke | `tc >= tc_min_build` |
| Nutzlastanteil | `payload_fraction >= payload_fraction_min` optional |
| Masse | `m0 <= m0_max` optional |

### 12.3 Ampellogik

```text
GREEN  = all constraints satisfied and no major validity warning
YELLOW = constraints satisfied but model validity weak, e.g. Re near boundary or M>0.45
RED    = at least one hard constraint violated
GRAY   = solver failed / polar invalid / mass iteration nonconvergent
```

---

## 13. Optimierer-Spezifikation

### 13.1 Eingaben spaeterer Optimierer

```python
@dataclass
class MissionRequirements:
    payload_mass_kg: float
    range_required_m: float
    delivery_time_max_s: float | None
    h_start_m: float
    h_end_m: float
    v_air_min_mps: float | None
    v_air_max_mps: float | None
    wind_profile: list[tuple[float, float]] | None
```

```python
@dataclass
class BuildConstraints:
    build_class: str
    span_max_m: float | None
    aspect_ratio_max: float
    thickness_ratio_min: float
    mach_limit: float
    n_limit: float
    safety_factor: float
```

### 13.2 Designvariablen

```python
@dataclass
class DesignVariables:
    airfoil_name: str              # diskret
    S_m2: float                    # kontinuierlich
    AR: float                      # kontinuierlich
    taper_ratio: float             # kontinuierlich, optional
    thickness_ratio: float         # meist vom Profil, optional skaliert
    m0_guess_kg: float | None      # falls direct design mode
    CD0_misc: float                # kontinuierlich / bauweiseabhängig
```

### 13.3 Zielfunktionen

Empfohlen zuerst:

\[
\min m_0
\]

unter:

\[
R \ge R_{req}
\]

\[
t \le t_{max}
\]

\[
M(h) \le M_{limit}
\]

\[
C_L(h) \le C_{L,max}/SF
\]

\[
b \le b_{max}
\]

\[
AR \le AR_{build,max}
\]

Alternative Multi-Objective:

\[
\min [m_0, -R, t, -m_{payload}/m_0]
\]

### 13.4 Optimierverfahren

Version 0.1:

- Grid Search ueber `airfoil`, `S`, `AR`, `build_class`.
- Vorteil: robust, gut visualisierbar, keine versteckten lokalen Minima.

Version 0.2:

- Differential Evolution oder CMA-ES fuer kontinuierliche Variablen.
- Profil bleibt diskret; pro Profil separater Optimierungslauf.

Version 0.3:

- NSGA-II fuer Paretofronten.

### 13.5 Penalty-Funktion

Fuer numerischen Optimierer:

```python
objective = m0
penalty = 0
penalty += big * max(0, R_req - R)**2 / R_req**2
penalty += big * max(0, t - t_max)**2 / t_max**2
penalty += big * max(0, M_max - M_limit)**2 / M_limit**2
penalty += big * max(0, b - b_max)**2 / b_max**2
penalty += big * max(0, AR - AR_max)**2 / AR_max**2
return objective * (1 + penalty)
```

Aber fuer die erste App besser harte Filterung + Sortierung.

---

## 14. Visualisierungen

### 14.1 Einzel-Design

Plotliste:

| Plot | x-Achse | y-Achse | Zweck |
|---|---|---|---|
| Flugbahn | Strecke | Hoehe | Reichweite und Sinkprofil |
| Hoehe-Zeit | Zeit | Hoehe | Lieferzeit |
| TAS ueber Hoehe | Hoehe | `V_TAS` | Speed/Mach-Constraints |
| Mach ueber Hoehe | Hoehe | `M` | kritisch bei 36 km |
| Reynolds ueber Hoehe | Hoehe | `Re` log | Profilgueltigkeit |
| Gleitzahl ueber Hoehe | Hoehe | `E` | Performanceverlust sichtbar machen |
| `CL/CLmax` ueber Hoehe | Hoehe | Reserve | Stallreserve |
| dynamischer Druck | Hoehe | `q` | Strukturbelastung |
| Massenaufteilung | Kategorie | Masse | Payload fraction |

### 14.2 Design-Space

Heatmaps:

| Plot | Achsen | Farbe | Overlay |
|---|---|---|---|
| Reichweite | `S` vs `AR` | `R_ground` | Constraint-Grenzen |
| Flugzeit | `S` vs `AR` | `t_mission` | Zeitlimit |
| Startmasse | `S` vs `AR` | `m0` | beste Punkte |
| Mach-Max | `S` vs `AR` | `max(M)` | `M_limit` Kontur |
| Re-Min | `S` vs `AR` | `min(Re)` | Polargrenzen |
| Feasibility | `S` vs `AR` | GREEN/YELLOW/RED/GRAY | Optimumpunkt |
| Payload fraction | `S` vs `AR` | `m_payload/m0` | Paretofront |

### 14.3 UI-Hinweise

- Jedes Ergebnis muss die dominierende Constraint-Verletzung anzeigen.
- Niemals nur "nicht machbar" anzeigen; stattdessen z. B.:
  - `MACH_FAIL at h=36.0 km: M=0.72 > 0.55`
  - `RE_OUT_OF_RANGE below 70k between 34-36 km`
  - `SPAN_FAIL: b=18.4 m > b_max=12 m`

---

## 15. Implementierungsarchitektur

### 15.1 Module

```text
src/
  atmosphere.py
  airfoils.py
  geometry.py
  aerodynamics.py
  mass_models.py
  trajectory.py
  constraints.py
  optimizer.py
  plotting.py
  schemas.py
  data/
    airfoils/
    polars/
    build_classes.yaml
    sources.yaml
```

### 15.2 Zentrale Funktionen

```python
def evaluate_design(design: DesignVariables,
                    mission: MissionRequirements,
                    build: BuildConstraints,
                    options: ModelOptions) -> PerformanceResult:
    geometry = compute_geometry(design)
    mass = solve_mass(mission.payload_mass_kg, geometry, build)
    trajectory = integrate_glide(geometry, mass, design, mission, build, options)
    constraints = evaluate_constraints(geometry, mass, trajectory, mission, build)
    return PerformanceResult(geometry, mass, trajectory, constraints)
```

### 15.3 Ergebnisdatenstruktur

```python
@dataclass
class PerformanceResult:
    feasible: bool
    status: str
    hard_failures: list[str]
    warnings: list[str]
    geometry: GeometryResult
    mass: MassBreakdown
    trajectory: TrajectoryResult
    summary: dict
```

```python
@dataclass
class TrajectoryResult:
    h_m: np.ndarray
    x_air_m: np.ndarray
    x_ground_m: np.ndarray
    t_s: np.ndarray
    V_TAS_mps: np.ndarray
    V_ground_mps: np.ndarray
    mach: np.ndarray
    reynolds: np.ndarray
    CL: np.ndarray
    CD: np.ndarray
    glide_ratio: np.ndarray
    q_pa: np.ndarray
```

---

## 16. Validierungs- und Plausibilitaetstests

### 16.1 Atmosphaere

Unit-Test gegen Tabelle in Abschnitt 3.4.

```python
def test_isa_36km():
    atm = atmosphere_isa1976(36000)
    assert approx(atm.rho, rel=0.02) == 0.00703
    assert approx(atm.a, rel=0.01) == 310.47
```

### 16.2 Parabelpolare

Input:

```text
AR = 15
e = 0.85
CD0 = 0.030
```

Erwartung:

```text
k = 1/(pi*0.85*15) = 0.02497
CL_best = sqrt(0.030/0.02497) = 1.096
Emax = 18.26
R from 36 km without wind = 657 km
```

### 16.3 Geschwindigkeit bei 36 km

Bei:

```text
m0 = 10 kg
S = 1.0 m^2
CL = 1.0
rho_36 = 0.00703 kg/m^3
```

\[
V = \sqrt{\frac{2m_0g}{\rho S C_L}} \approx 167\,m/s
\]

Mach:

\[
M \approx 167/310 = 0.54
\]

Dieser Test zeigt, warum 36 km kritisch ist.

### 16.4 Reichweite

Wenn `E` konstant 20 und `h_start-h_end=36 km`:

```text
R_air = 720 km
```

---

## 17. Bekannte Modellgrenzen

1. **XFOIL/2D-Polaren sind bei sehr niedrigen Reynolds-Zahlen, Ablosung, rauer Oberflaeche und hohen Machzahlen unsicher.**
2. **36 km Start kann Machzahl und Re gleichzeitig kritisch machen.** Hohe TAS wegen niedriger Dichte, aber Re kann wegen kleiner Dichte und kleiner Tiefe trotzdem niedrig sein.
3. **Raymer/Torenbeek-Gewichtskorrelationen sind nicht fuer ultraleichte small UAVs kalibriert.** Als Vergleich, nicht als Wahrheit verwenden.
4. **Struktur-/Aeroelastik fuer hohe AR ist dominierend.** Ein `AR=30`-Design kann aerodynamisch attraktiv und strukturell unbrauchbar sein.
5. **Wind kann Bodenreichweite massiv aendern.** Windlos ist nur Luftmassenreichweite.
6. **Thermik/Dynamik/Regelung fehlen.** Version 0.1 ist stationaerer Punktmassenflug.
7. **Keine automatische Profilskalierung ohne Revalidierung.** Profildicke beeinflusst Struktur und Polare.

---

## 18. Empfohlene Entwicklungsreihenfolge

### Version 0.1: Parabelpolare + ISA + Design-Space

- `CD = CD0 + kCL^2`
- `CL_best`, `Emax` analytisch
- Hoehenintegration mit `V(h)`, `M(h)`, `Re(h)`
- einfache Massen-Priors nach Bauklasse
- Heatmaps `S x AR`

### Version 0.2: Profilpolaren

- Profilbibliothek aus UIUC/AirfoilTools/XFOIL
- Interpolation ueber `Re`
- `CLmax(Re)`
- Flags fuer Gueltigkeit

### Version 0.3: Strukturmodell

- Holm-/Balkencheck
- Fluegelmassenmodell mit kalibrierbaren Parametern
- Durchbiegungswarnung

### Version 0.4: Optimierer

- Grid Search + Paretofront
- Spaeter Differential Evolution / NSGA-II

### Version 0.5: Wind und Unsicherheit

- Windprofile
- Monte-Carlo ueber `CD0`, `e`, Masse, Wind, Profilpolare
- Konfidenzintervalle fuer Reichweite/Zeit

---

## 19. Beispiel-Konfiguration

```yaml
mission:
  payload_mass_kg: 2.0
  range_required_m: 300000
  delivery_time_max_s: 7200
  h_start_m: 36000
  h_end_m: 500
  v_air_min_mps: 25
  v_air_max_mps: 180
  wind_profile: null

build:
  build_class: cfrp_sandwich
  span_max_m: 12.0
  aspect_ratio_max: 22
  thickness_ratio_min: 0.10
  mach_limit: 0.55
  n_limit: 3.0
  safety_factor: 1.5

design_space:
  airfoils: [NACA2412, SD7037, S3021, MH32]
  S_m2: {min: 0.5, max: 8.0, n: 80, scale: linear}
  AR: {min: 6, max: 24, n: 73, scale: linear}
  taper_ratio: 0.45
  CD0_misc: 0.012

model_options:
  atmosphere: isa1976
  aero_model: parabolic_with_re_flags
  mass_model: build_class_prior
  dh_m: 250
```

---

## 20. Minimaler Codex-Arbeitsauftrag

Codex soll zuerst Folgendes implementieren:

1. Datenklassen aus Abschnitt 15.
2. ISA-1976-Atmosphaere bis mindestens 40 km.
3. Geometrie aus `S`, `AR`, `lambda`.
4. Parabelpolare mit analytischem `CL_best` und `Emax`.
5. Hoehenintegration mit `V`, `M`, `Re`, `q`, `R`, `t`.
6. Bauklassen-Prior fuer Massen.
7. Constraint-Flags.
8. Heatmap-Datenarray fuer `S x AR`.
9. Beispiel-Notebook oder Streamlit-/Dash-Prototyp.
10. Unit-Tests aus Abschnitt 16.

Noch nicht implementieren:

- Ziel-/Guidance-Logik.
- transsonisches Detailmodell ohne Daten.
- echte Struktur-FEA.
- XFOIL-on-demand im UI, bevor Caching und Timeout-Handling stehen.

---

## 21. Wichtigste Designentscheidung fuer den Optimierer

Die App muss klar zwischen diesen beiden Faellen unterscheiden:

### Fall A: sofortiger stabiler Gleitflug ab 36 km

Dann muessen `S`, `AR`, `tc` und `m0` so gewaehlt werden, dass bei 36 km bereits gilt:

```text
M <= M_limit
Re in usable range
CL <= CLmax/SF
control speed valid
```

Das fuehrt tendenziell zu grosser Flaeche und niedriger Flaechenbelastung.

### Fall B: Uebergangsphase bis dichtere Luft erlaubt

Dann wird erst ab einer Aktivierungshoehe `h_glide_start`, z. B. 25 km oder 20 km, der optimale Gleitflug verlangt. Oberhalb davon wird ein separates, einfaches Sink-/Stabilisierungsmodell benoetigt. Das kann die Fluegelflaeche deutlich reduzieren, muss aber als anderer Missionsmodus gekennzeichnet werden.

```yaml
mission_mode:
  type: immediate_glide | delayed_glide
  h_glide_start_m: 25000   # only for delayed_glide
```

Ohne diese Unterscheidung produziert der Optimierer scheinbar praezise, aber physikalisch mehrdeutige Ergebnisse.

---

## 22. Ballongas-Auswahl und Kostenmodell

Stand der Gasdaten: 2026-06-01. Das Tool behandelt Ballongase als eigene Modellfamilie neben Ballon, Material und Glider. Es werden nur physikalisch und praktisch sinnvolle Auftriebsgase als Standarddaten gefuehrt: Helium, Wasserstoff und daraus abgeleitete Helium/Wasserstoff-Mischungen. Luft, Stickstoff, CO2, Argon, Sauerstoff, Formiergas 95/5 N2/H2, Neon, Methan/Erdgas und Ammoniak sind keine Standard-Auftriebsgase fuer diese App.

### 22.1 Gasdatensatz v1

Direkt oeffentlich bepreiste Gasoptionen:

| ID | Name | Kategorie | Molar mass | Nettoauftrieb Std. | Smooth-Kostenmodell | Gueltig | Risiko |
|---|---|---|---:|---:|---:|---:|---|
| `helium-balloon-ap` | Ballongas Helium / Balloonium | direct-public-price | 0.0052507 kg/mol | 1.003 kg/m3 | 27.23 EUR + 49.11 EUR/m3 | 1.8-9.1 m3 | low |
| `helium-46-pac` | Helium 4.6 | direct-public-price | 0.0040026 kg/mol | 1.056 kg/m3 | 173.00 EUR + 99.00 EUR/m3 | 2-180 m3 | low |
| `helium-50-pac` | Helium 5.0 | direct-public-price | 0.0040026 kg/mol | 1.056 kg/m3 | 147.32 EUR + 115.03 EUR/m3 | 2-180 m3 | low |
| `hydrogen-30-pac` | Wasserstoff 3.0 | direct-public-price | 0.0020159 kg/mol | 1.140 kg/m3 | 80.69 EUR + 10.47 EUR/m3 | 1-10 m3 | high |
| `hydrogen-50-pac` | Wasserstoff 5.0 | direct-public-price | 0.0020159 kg/mol | 1.140 kg/m3 | 231.27 EUR + 11.47 EUR/m3 | 2-10 m3 | high |

Abgeleitete Engineering-Estimates:

| ID | Name | Kategorie | Molar mass | Nettoauftrieb Std. | Smooth-Kostenmodell | Gueltig | Risiko |
|---|---|---|---:|---:|---:|---:|---|
| `he-h2-95-5` | Helium/Wasserstoff 95/5 | derived-mixture | 0.0039033 kg/mol | 1.060 kg/m3 | 250 EUR + 52.2 EUR/m3 | 10-1000 m3 | medium |
| `he-h2-90-10` | Helium/Wasserstoff 90/10 | derived-mixture | 0.0038039 kg/mol | 1.064 kg/m3 | 250 EUR + 50.2 EUR/m3 | 10-1000 m3 | medium |
| `he-h2-80-20` | Helium/Wasserstoff 80/20 | derived-mixture | 0.0036053 kg/mol | 1.073 kg/m3 | 250 EUR + 46.4 EUR/m3 | 10-1000 m3 | high |
| `he-h2-70-30` | Helium/Wasserstoff 70/30 | derived-mixture | 0.0034066 kg/mol | 1.081 kg/m3 | 250 EUR + 42.5 EUR/m3 | 10-1000 m3 | high |
| `he-h2-60-40` | Helium/Wasserstoff 60/40 | derived-mixture | 0.0032079 kg/mol | 1.089 kg/m3 | 250 EUR + 38.7 EUR/m3 | 10-1000 m3 | high |

### 22.2 Physik

Konstanten:

```text
R = 8.314462618 J/(mol K)
p_std = 101325 Pa
T_std = 288.15 K
M_air = 0.0289652 kg/mol
```

Molare Masse einer Mischung:

```text
M_mix = sum(volume_fraction_i * M_i)
```

Gasdichte:

```text
rho_gas = p * M_gas / (R * T)
```

Nettoauftrieb pro Kubikmeter:

```text
net_lift_kg_per_m3 = rho_air - rho_gas
```

Fuer die vollstaendige Ballonauslegung wird daraus die nutzbare Auftriebsmasse:

```text
usable_lift_kg = V_gas * (rho_air - rho_gas) - m_envelope - m_rigging - m_payload - margins
```

### 22.3 Kostenmodelle

Der Optimierer nutzt das glatte lineare Modell:

```text
gas_cost_smooth = handling_cost + cost_per_m3 * quantity_m3
```

Die Ergebnisansicht kann zusaetzlich ein Package-Modell aus Preisstichproben ausweisen:

```text
package_cost(q) = min over samples(ceil(q / sample_volume_m3) * sample_price_eur)
```

Mischgase mit `category = derived-mixture` sind nicht als Lieferantenangebot zu verstehen. Sie bleiben Engineering Estimates mit Warnung und brauchen fuer Beschaffung ein echtes Angebot.

### 22.4 UI- und Optimizer-Regeln

Default fuer den Optimizer:

```text
helium-balloon-ap
hydrogen-30-pac
he-h2-95-5
he-h2-90-10
```

Warnungen werden ausgegeben bei:

- Wasserstoffanteil oder sonstiger Entzuendbarkeit.
- Engineering Estimate statt oeffentlich bepreistem Gas.
- Menge ausserhalb des kalibrierten Kostenbereichs.
- fehlenden Package-Preisproben.

Harte Standard-Constraints fuer spaetere Safety-Modi:

```text
exclude riskLevel == high unless advancedModeSafetyAcknowledged
exclude engineering-estimate for procurementMode == strict
exclude net_lift_kg_per_m3 <= 0
```

### 22.5 Quellenanker

Preis- und Plausibilitaetsquellen sind im Code als `sourceIds` gepflegt. Die wichtigsten IDs sind:

| Source ID | Relevanz |
|---|---|
| `SRC-AIRPRODUCTS-BALLOONIUM-50` | Balloonium 50 L, 9.10 m3, 399 EUR netto |
| `SRC-PAC-HELIUM-46` | Helium 4.6 Preisstaffel |
| `SRC-PAC-HELIUM-50` | Helium 5.0 Preisstaffel |
| `SRC-PAC-HYDROGEN-30` | Wasserstoff 3.0 Preisstaffel |
| `SRC-PAC-HYDROGEN-50` | Wasserstoff 5.0 Preisbasis |
| `SRC-LINDE-HYDROGEN-SAFETY` | Sicherheitsklassifizierung Wasserstoff |
| `SRC-LINDE-GAS-MIXTURES` | Gasgemische als Produktkategorie |
| `SRC-LINDE-ULTRAMIX-40H2-HE` | Plausibilitaet fuer H2-in-He-Mischgas |
