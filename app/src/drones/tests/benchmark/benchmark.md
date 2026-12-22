# Drone sizing compared with real aircraft

Written by `benchmark.test.ts`. Do not edit it by hand.

Each aircraft is designed from nothing but its layout, payload, flight time and cruise speed, with the app's own estimates for the rest. The result is set beside the published figures. A delta is ours less the real one, as a share of the real one. A real aircraft is not a correct answer, so a delta is a thing to watch and not an error.

Each design is made twice: with the app's default battery, and with one of 275 Wh/kg, the pack Foxtech lists for its Baby Shark. "None" means that no mass closes from the app's estimates. Figures nobody publishes are left out. Hover energy is not calculated.

## Empty mass by material

Empty mass is the aircraft ready to fly, without battery and payload. Ours is worked out at the published take-off mass, so neither the flight nor the battery affects it. The app has one structure share for every material, so the deltas show what that leaves out. Percentages in brackets are shares of the take-off mass.

| Material | Aircraft compared | Average delta | Average size of delta |
| --- | --- | --- | --- |
| Carbon fibre | 4 | +35% | 35% |
| Fibreglass | 0 |  |  |
| Kevlar or unnamed composite | 2 | +23% | 23% |
| Foam with carbon fibre | 0 |  |  |
| Foam | 1 | +30% | 30% |
| Not published | 4 | +5% | 14% |
| All | 11 | +22% | 25% |

| Material | Aircraft | Take-off (kg) | Real (kg) | Ours (kg) | Delta |
| --- | --- | --- | --- | --- | --- |
| Carbon fibre | Mugin EV350 | 22.0 | 7.00 (32%) | 11.6 (53%) | +66% |
| Carbon fibre | Yangda FW250 | 12.0 | 5.50 (46%) | 6.87 (57%) | +25% |
| Carbon fibre | Yangda Sky Fury | 13.8 | 6.50 (47%) | 7.57 (55%) | +16% |
| Carbon fibre | Yangda FW320 Pro | 24.8 | 9.50 (38%) | 12.7 (51%) | +34% |
| Kevlar or unnamed composite | Foxtech Baby Shark 260 | 12.0 | 5.50 (46%) | 6.87 (57%) | +25% |
| Kevlar or unnamed composite | Foxtech Great Shark 330 | 20.0 | 9.00 (45%) | 10.8 (54%) | +20% |
| Foam | Foxtech Nimbus VTOL V2 | 6.00 | 2.85 (48%) | 3.70 (62%) | +30% |
| Not published | Yangda FW320 | 23.0 | 12.0 (52%) | 12.0 (52%) | 0% |
| Not published | Yangda Sky Whale Mini | 18.5 | 11.0 (59%) | 10.2 (55%) | -7% |
| Not published | Yangda Sky Whale | 34.0 | 18.5 (54%) | 16.4 (48%) | -11% |
| Not published | E-flite Apprentice STS trainer | 1.67 | 1.42 (85%) | 1.97 (118%) | +39% |

The bare frame, without motors and electronics, beside our structure:

| Material | Aircraft | Take-off (kg) | Real (kg) | Ours (kg) | Delta |
| --- | --- | --- | --- | --- | --- |
| Carbon fibre | T-Drones VA23 | 12.5 | 2.00 (16%) | 3.13 (25%) | +56% |
| Kevlar or unnamed composite | Foxtech Baby Shark 260 | 12.0 | 2.68 (22%) | 3.00 (25%) | +12% |
| Kevlar or unnamed composite | Foxtech Great Shark 330 | 20.0 | 6.35 (32%) | 5.00 (25%) | -21% |
| Foam | HeeWing T1 Ranger VTOL | 0.50 | 0.20 (41%) | 0.13 (25%) | -39% |

## Our designs

With the default battery. No design closes for: Mugin EV350, Yangda FW250, Yangda Sky Fury, MakeFlyEasy Hero VTOL, MakeFlyEasy Striver Mini VTOL, MakeFlyEasy Fighter VTOL, T-Drones VA23, T-Drones VA17, ARACE Griffin Pro, ARACE Roc Pro, ARACE Phoenix.

| Quantity | Aircraft compared | Average delta | Average size of delta |
| --- | --- | --- | --- |
| Empty mass | 3 | +7% | 10% |
| Take-off mass | 7 | +22% | 28% |
| Battery | 6 | -35% | 37% |
| Span | 7 | +39% | 41% |
| Wing area | 2 | +177% | 177% |
| Length | 6 | +68% | 68% |
| Stall speed | 3 | -13% | 13% |

With the 275 Wh/kg battery. No design closes for: Mugin EV350, MakeFlyEasy Fighter VTOL, T-Drones VA23, ARACE Roc Pro, ARACE Phoenix.

| Quantity | Aircraft compared | Average delta | Average size of delta |
| --- | --- | --- | --- |
| Empty mass | 5 | -12% | 17% |
| Take-off mass | 13 | -13% | 24% |
| Battery | 11 | -40% | 45% |
| Span | 13 | +2% | 15% |
| Wing area | 4 | +3% | 28% |
| Length | 10 | +52% | 52% |
| Stall speed | 6 | -6% | 13% |

## Real aircraft in our flight model

This takes the published size, mass and battery and works out only how long it flies, so it tests drag and efficiency apart from the mass estimate.

| Quantity | Aircraft compared | Average delta | Average size of delta |
| --- | --- | --- | --- |
| Endurance | 12 | +81% | 85% |
| Range | 4 | +52% | 54% |

## Each aircraft

### Mugin EV350

Material: carbon fibre.

Flight: 2 kg payload for 180 min at 21 m/s. [Source](https://www.muginuav.com/product/mugin-ev350-carbon-fiber-full-electric-vtol-uav-platform/)

The product page gives 3 h beside the 2 kg payload. The maker's 2023 guide gives the same 3 h without a payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Empty mass (kg) | 7.00 | none |  | none |  |
| Take-off mass (kg) | 23.0 | none |  | none |  |
| Battery (Wh) | 1421 | none |  | none |  |
| Span (m) | 3.50 | none |  | none |  |
| Wing area (m²) | 1.00 | none |  | none |  |
| Length (m) | 1.86 | none |  | none |  |
| Stall speed (m/s) | 16.0 | none |  | none |  |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 180 | 159 | -12% |
| Range (km) | 160 | 200 | +25% |

### Mugin EV460

Material: carbon fibre.

Flight: 8 kg payload for 90 min at 21 m/s. [Source](https://www.muginuav.com/product/mugin-ev460-full-electric-carbon-fiber-uav-platform-10kg-payload/)

The shorter end of 1.5 to 2 h, taken as the one with the heaviest payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 42.0 | 36.7 | -13% | 24.4 | -42% |
| Battery (Wh) | 2930 | 1453 | -50% | 1050 | -64% |
| Span (m) | 4.60 | 4.40 | -4% | 3.59 | -22% |
| Wing area (m²) | 1.60 | 2.16 | +35% | 1.43 | -10% |
| Length (m) | 2.18 | 2.93 | +34% | 2.67 | +22% |
| Stall speed (m/s) | 18.0 | 14.5 | -20% | 14.5 | -20% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 90.0 | 191 | +112% |

### Yangda FW250

Material: carbon fibre.

Flight: 2 kg payload for 90 min at 19 m/s. [Source](https://www.yangdaonline.com/yangda-fw-250-fixed-wing-vtol-plane/)

The shorter end of 1.5 to 2.5 h, taken as the one with the heaviest payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Empty mass (kg) | 5.50 | none |  | 5.90 | +7% |
| Take-off mass (kg) | 12.0 | none |  | 9.58 | -20% |
| Battery (Wh) | 1465 | none |  | 462 | -68% |
| Span (m) | 2.50 | none |  | 2.25 | -10% |
| Length (m) | 1.40 | none |  | 2.15 | +54% |
| Stall speed (m/s) | 16.0 | none |  | 14.5 | -9% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 90.0 | 281 | +212% |

### Yangda Sky Fury

Material: carbon fibre.

Flight: 1.2 kg payload for 108 min at 19 m/s. [Source](https://www.yangdaonline.com/yangda-sky-fury-electric-long-endurance-vtol-drone/)

The shorter end of 1.8 to 2.6 h, taken as the one with the heaviest payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Empty mass (kg) | 6.50 | none |  | 5.49 | -16% |
| Take-off mass (kg) | 13.8 | none |  | 8.55 | -38% |
| Battery (Wh) | 1465 | none |  | 511 | -65% |
| Span (m) | 2.51 | none |  | 2.13 | -15% |
| Length (m) | 1.46 | none |  | 2.10 | +44% |
| Stall speed (m/s) | 16.0 | none |  | 14.5 | -9% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 108 | 240 | +123% |

### Yangda FW320

Material: not published.

Flight: 5 kg payload for 72 min at 19 m/s. [Source](https://www.yangdaonline.com/yangda-fw-320-fixed-wing-vtol-plane/)

The shorter end of 1.2 to 2.6 h, taken as the one with the heaviest payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Empty mass (kg) | 12.0 | 11.6 | -3% | 8.04 | -33% |
| Take-off mass (kg) | 23.0 | 21.9 | -5% | 14.9 | -35% |
| Battery (Wh) | 1465 | 691 | -53% | 517 | -65% |
| Span (m) | 3.20 | 3.41 | +7% | 2.81 | -12% |
| Length (m) | 1.20 | 2.60 | +117% | 2.38 | +98% |
| Stall speed (m/s) | 16.0 | 14.5 | -10% | 14.5 | -10% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 72.0 | 152 | +111% |

### Yangda Sky Whale

Material: not published.

Flight: 10 kg payload for 90 min at 19 m/s. [Source](https://www.yangdaonline.com/yangda-sky-whale-heavy-lift-long-endurance-electric-vtol-drone/)

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Empty mass (kg) | 18.5 | 18.8 | +2% | 14.0 | -24% |
| Take-off mass (kg) | 34.0 | 39.9 | +17% | 27.9 | -18% |
| Battery (Wh) | 2930 | 1444 | -51% | 1075 | -63% |
| Span (m) | 3.91 | 4.59 | +17% | 3.84 | -2% |
| Length (m) | 1.93 | 2.99 | +55% | 2.75 | +42% |
| Stall speed (m/s) | 16.0 | 14.5 | -10% | 14.5 | -10% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 90.0 | 213 | +137% |

### MakeFlyEasy Hero VTOL

Material: EPO foam and carbon fibre.

Flight: 0.6 kg payload for 136 min at 19 m/s. [Source](https://www.3dxr.co.uk/products/make-fly-easy-mfe-hero-2180mm-wingspan-vtol)

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 6.65 | none |  | 8.25 | +24% |
| Battery (Wh) | 488 | none |  | 627 | +28% |
| Span (m) | 2.18 | none |  | 2.09 | -4% |
| Wing area (m²) | 0.53 | none |  | 0.48 | -9% |
| Stall speed (m/s) | 12.0 | none |  | 14.5 | +21% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 136 | 121 | -11% |
| Range (km) | 144 | 138 | -4% |

### MakeFlyEasy Striver Mini VTOL

Material: EPO foam and carbon fibre.

Flight: 0.6 kg payload for 107 min at 19 m/s. [Source](https://ardupilot.org/plane/docs/common-makeflyeasy-striver-mini-vtol.html)

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 6.80 | none |  | 6.82 | 0% |
| Battery (Wh) | 488 | none |  | 438 | -10% |
| Span (m) | 2.10 | none |  | 1.90 | -10% |
| Wing area (m²) | 0.59 | none |  | 0.40 | -32% |
| Length (m) | 1.20 | none |  | 1.99 | +66% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 107 | 133 | +24% |
| Range (km) | 115 | 151 | +31% |

### MakeFlyEasy Believer

Material: EPO foam.

Flight: 0.67 kg payload for 75 min at 20 m/s. [Source](https://www.3dxr.co.uk/products/make-fly-easy-mfe-believer-kit)

The time is the published 90 km at the published cruise speed.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 5.00 | 8.51 | +70% | 3.26 | -35% |
| Battery (Wh) | 488 | 518 | +6% | 230 | -53% |
| Span (m) | 1.96 | 4.39 | +124% | 2.72 | +39% |
| Wing area (m²) | 0.51 | 2.14 | +320% | 0.82 | +61% |
| Length (m) | 1.07 | 2.09 | +95% | 1.68 | +57% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 75.0 | 191 | +155% |
| Range (km) | 90.0 | 230 | +155% |

### MakeFlyEasy Fighter VTOL

Material: EPO foam and carbon fibre.

Flight: 0.6 kg payload for 147 min at 17 m/s. [Source](https://www.3dxr.co.uk/products/make-fly-easy-mfe-fighter-2430mm-wingspan-vtol)

The time is the published 150 km at the slowest published cruise speed.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Span (m) | 2.43 | none |  | none |  |
| Wing area (m²) | 0.72 | none |  | none |  |
| Length (m) | 1.45 | none |  | none |  |
| Stall speed (m/s) | 10.0 | none |  | none |  |

### T-Drones VA23

Material: carbon fibre.

Flight: 1.5 kg payload for 180 min at 18 m/s. [Source](https://www.3dxr.co.uk/products/t-drones-va23)

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Span (m) | 2.30 | none |  | none |  |
| Length (m) | 1.25 | none |  | none |  |

### T-Drones VA17

Material: carbon fibre and EPP foam.

Flight: 0.8 kg payload for 120 min at 15 m/s. [Source](https://www.3dxr.co.uk/products/t-drones-va17-tilt-rotor-vtol-pnp)

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 4.30 | none |  | 5.94 | +38% |
| Battery (Wh) | 429 | none |  | 403 | -6% |
| Span (m) | 1.68 | none |  | 1.77 | +5% |
| Length (m) | 1.18 | none |  | 1.93 | +64% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 120 | 178 | +48% |

### Foxtech Nimbus VTOL V2

Material: EPO foam.

Flight: 0.8 kg payload for 50 min at 15 m/s. [Source](https://www.foxtechfpv.com/product/fixedwing/2008202-Nimbus-manual-en.pdf)

The time is from sUAS News, for a 10 Ah pack. The maker gives this as the longest flight and does not say with which payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Empty mass (kg) | 2.85 | 3.55 | +24% | 3.05 | +7% |
| Take-off mass (kg) | 6.00 | 5.62 | -6% | 4.37 | -27% |
| Battery (Wh) | 222 | 165 | -26% | 143 | -36% |
| Span (m) | 1.80 | 1.73 | -4% | 1.52 | -16% |
| Length (m) | 1.30 | 1.91 | +47% | 1.80 | +38% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 50.0 | 70.7 | +41% |

### ARACE Griffin Pro

Material: composite.

Flight: 1.9 kg payload for 150 min at 15 m/s. [Source](https://araceuas.com/griffin-pro/)

The maker gives this time for a typical payload. The heaviest is used here.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 8.50 | none |  | 9.48 | +12% |
| Span (m) | 2.13 | none |  | 2.24 | +5% |

### ARACE Roc Pro

Material: composite.

Flight: 3 kg payload for 210 min at 19.4 m/s. [Source](https://araceuas.com/roc-pro/)

The maker gives this as the longest flight and does not say with which payload. Its page gives both 210 min and 4 h.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 15.0 | none |  | none |  |
| Span (m) | 3.40 | none |  | none |  |

### ARACE Phoenix

Material: not published.

Flight: 2 kg payload for 360 min at 16 m/s. [Source](https://araceuas.com/phoenix/)

The maker gives this as the longest flight and does not say with which payload.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 12.5 | none |  | none |  |
| Span (m) | 2.29 | none |  | none |  |

### WingtraOne GEN II

Material: not published.

Flight: 0.8 kg payload for 49 min at 16 m/s. [Source](https://www.korecgroup.com/wp-content/uploads/2023/12/Wingtra-Technical-Specifications.pdf)

The time is for its RGB61 camera, the shortest of those listed.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 4.50 | 5.09 | +13% | 4.25 | -6% |
| Battery (Wh) | 198 | 124 | -38% | 123 | -38% |
| Span (m) | 1.25 | 1.78 | +42% | 1.63 | +30% |

| Real aircraft in our flight model | Published | Ours | Delta |
| --- | --- | --- | --- |
| Endurance (min) | 49.0 | 66.0 | +35% |

### AeroVironment Puma 3 AE

Material: not published.

Flight: 1.8 kg payload for 180 min at 13.1 m/s. [Source](https://www.avinc.com/wp-content/uploads/2026/03/2025_Puma3AE_Datasheet_250707_v08.pdf)

The maker gives this time for its standard sensor and does not give the mass of that sensor. The 4 lb payload limit is used here.

| Our design | Real | Ours, default battery | Delta | Ours, 275 Wh/kg battery | Delta |
| --- | --- | --- | --- | --- | --- |
| Take-off mass (kg) | 7.10 | 12.4 | +75% | 5.96 | -16% |
| Span (m) | 2.80 | 5.30 | +89% | 3.68 | +31% |
| Length (m) | 1.40 | 2.28 | +63% | 1.93 | +38% |
