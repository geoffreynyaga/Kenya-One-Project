# How to write a drone study file for Ostrich

Ostrich is a browser app for the early design of a fixed-wing or VTOL drone. A study is one JSON file. You write the file, a person imports it, and the app does the calculations and draws the aircraft. There is no API and nothing to log in to. Studies stay in the person's browser.

Links here are relative to the site that served this file.

## Steps

1. Ask the person for the mission: what it carries, how far, how long, how high, and how it launches and lands.
2. Pick the closest file under [Existing designs](#existing-designs), or start from the [annotated file](#annotated-file).
3. Change its entries. Follow the rules below.
4. Save it as a .json file without comments and give it to the person.
5. The person opens /drones on this site and drops the file anywhere on the page. It opens on the 3D design.
6. Steps with something missing or wrong are marked in red. Ask the person what they show, correct the file, and give it a new id.

## Rules

1. Every value in choices is text, including numbers: "15", not 15. Use the unit in the comment. Leave out thousands separators and units.
2. Leave out what you do not know. The app marks a missing entry in yellow, or suggests a value with its source and labels it an estimate. Both are better than a guess.
3. If you suggest a value yourself, put it in choices and put its id in provisional. The app shows it as an estimate and calculates nothing from it until the person confirms it. Tell the person where each one came from.
4. Never put a calculated result in the file. Mass, wing area, energy and balance are worked out by the app and have no entry.
5. Give every file a new id. If the browser already holds a study with that id, the import keeps the person's own entries and ignores yours.
6. Spell ids and options exactly as shown. An unknown id is ignored without a message, and an unknown option counts as not chosen.
7. Leave revisions and pins empty and parent null. A saved version whose checksum does not match makes the app refuse the whole file.

## What the app does not work out

- Jet fuel. Energy covers batteries and petrol engines only.
- Energy used in the change between hover and forward flight. A VTOL needs more battery than the result shows.
- Materials. The material entry is a label. Structure is a share of takeoff mass, so a foam or carbon airframe differs only in the structureShare you give it.
- More or fewer than four rotors in hover, such as a tilting tricopter with one motor at the back.
- Stability of the whole aircraft. The static margin counts the wing and tail alone, and balance limits have to come from the person.

## Smallest useful file

The app opens this on Design with a full set of suggested dimensions to confirm.

```json
{
  "format": "ostrich-drone-study",
  "study": {
    "schema": 1,
    "id": "replace-with-a-new-uuid",
    "name": "Hand-launched mapper",
    "createdAt": "2026-12-21T00:00:00.000Z",
    "updatedAt": "2026-12-21T00:00:00.000Z",
    "version": 0,
    "draft": {
      "choices": {
        "launch": "hand",
        "layout": "conventional",
        "role": "survey",
        "profile": "overhead",
        "payloadMass": "0.45"
      },
      "provisional": [],
      "locked": [],
      "parent": null
    },
    "revisions": [],
    "pins": []
  }
}
```

## Annotated file

Every entry the app reads, with what it is, its unit, its limits and when it is needed. Values are from the Standard VTOL survey design. An entry that design does not use is commented out. JSON has no comments, so remove them all before saving.

```jsonc
{
  "format": "ostrich-drone-study",
  "study": {
    "schema": 1,
    // Any text no other study uses, such as a new UUID. See rule 5.
    "id": "replace-with-a-new-uuid",
    // 1 to 80 characters, shown in the list of studies.
    "name": "Standard VTOL survey",
    "createdAt": "2026-12-21T00:00:00.000Z",
    "updatedAt": "2026-12-21T00:00:00.000Z",
    "version": 0,
    "draft": {
      "choices": {
        // ----- Launch and layout. Settle these first, they decide what else is asked -----
        // Launch method. How the aircraft goes from standing still to flying.
        //   hand: Hand launch. Thrown by one person.
        //   catapult: Catapult. Accelerated along a rail.
        //   wheels: Wheeled takeoff. Rolls on landing gear.
        //   vtol: VTOL. Lifts vertically, then cruises.
        "launch": "vtol",
        // Landing method. Needed when launch is catapult, and then only net or parachute. How the aircraft comes to rest. Choose the recovery equipment available at the landing site.
        //   skid: Belly or skid. Slides on the airframe.
        //   wheels: Wheels. Rolls to a stop.
        //   vertical: Vertical. Descends onto a pad.
        //   net: Net. Caught by a net or line.
        //   parachute: Parachute. Descends under canopy.
        // "landing": "skid | wheels | vertical | net | parachute",
        // Aircraft layout. Which lifting surfaces the aircraft has and how they are arranged. Dimensions come later.
        //   flying-wing: Flying wing. One wing, no separate tail.
        //   canard: Canard. Small wing ahead of the main wing.
        //   bwb: Blended wing body. Wide centre section that also lifts.
        //   conventional: Conventional. Main wing, body and aft tail.
        "layout": "conventional",
        // Vertical lift arrangement. Needed when launch is vtol. What holds the aircraft up before the wing does. VTOL alone does not say this, and each arrangement passes through a different transition to cruise.
        //   separate: Separate lift rotors. Lift rotors stop in cruise.
        //   tilt: Tilting front rotors. The front pair lifts, then tilts to push. The rear pair only lifts.
        //   tail-sitter: Tail-sitter. The whole aircraft pitches over.
        "lift": "separate",
        // Lift motor layout. Needed when lift is separate or tilt. How the four lift motors are spaced, seen from above. X puts them at the corners of a square, so they are as far apart side to side as front to rear. H lets the two distances differ, and is usually longer front to rear. The booms run straight front to rear in both. This sets the spacing only, not which way each propeller turns.
        //   x: X layout. Motors at the corners of a square.
        //   h: H layout. Motors at the corners of a rectangle, longer front to rear.
        // "liftLayout": "x | h",
        // A real aircraft to size from. Optional. Its published figures become estimates for entries left out.
        //   Use the id of a design listed under Existing designs, or mission to size from the mission alone.
        "referenceAirframe": "decode1",
        // What the airframe is made of, in a few words. Optional. It changes no result.
        //   Such as carbon fibre, fibreglass, Kevlar, composite, EPO foam, EPP foam, balsa and plywood, aluminium. It sets how the aircraft looks in 3D.
        //   To allow for a lighter or heavier airframe, change structureShare.
        "material": "carbon fibre",

        // ----- Mission -----
        // The person's own words. Optional. Kept for reading, never calculated from.
        "brief": "Survey a site 15 km away with a 1 kg camera for 20 minutes and return. Separate lift rotors take off and land vertically.",
        // Mission role. What the flight is for. The role describes the job and does not change the layout.
        //   delivery: Delivery. Carries a load to a site.
        //   survey: Survey. Covers an area with a sensor.
        //   inspection: Inspection. Looks closely at one place.
        //   interceptor: Interceptor. Reaches a moving target quickly.
        //   custom: Custom. Described in the brief.
        "role": "survey",
        // Flight profile. The order of the flight phases. It decides which distances, altitudes and times are asked for next.
        //   return: Out and back. Reach the site, then return to launch.
        //   station-return: Out, stay, back. Work on station before returning.
        //   one-way: One way. Land at the site.
        //   overhead: Stay near launch. Work around the launch point.
        "profile": "station-return",
        // Outbound distance, km (above 0). Needed when profile is return, station-return or one-way. Distance flown over the ground from launch to the site, along the route you expect to fly.
        "outboundKm": "15",
        // Return distance, km (above 0). Needed when profile is return or station-return. Distance flown over the ground from the site back to launch. It can differ from the outbound distance when the route differs.
        "returnKm": "15",
        // Energy for the return. Needed when profile is return or station-return. Whether the energy loaded at launch has to cover both legs.
        //   same: Same pack or tank. One load covers the whole flight.
        //   replenished: Swapped or recharged at the site. Each leg starts full.
        "pack": "same",
        // Where the map starts, as JSON text with name, latitude and longitude. Optional. It changes no result.
        // "mapOrigin": "",

        // ----- Altitude, all in altitudeUnit -----
        // Altitude unit. Optional. Switching converts the heights already entered. One foot is 0.3048 m.
        //   m: m. Metres.
        //   ft: ft. Feet.
        // "altitudeUnit": "m | ft",
        // Launch elevation, m. Height of the launch point above mean sea level. Sea level is 0, and places below it are negative.
        "launchElevation": "0",
        // Maximum altitude, m. The highest the aircraft may fly on this mission. It is a limit, so it does not set the cruise altitude.
        "ceiling": "120",
        // Maximum measured. Local airspace limits are usually given above the ground, and charted ones above sea level.
        //   launch: Above launch. Measured from the launch point.
        //   sea: Above sea level. Measured from mean sea level.
        "ceilingDatum": "launch",
        // Flight altitudes measured. The reference for every level height below.
        //   launch: Above launch. Measured from the launch point.
        //   sea: Above sea level. Measured from mean sea level.
        "cruiseDatum": "launch",
        // Outbound altitude, m. Needed when profile is return, station-return or one-way. The level height held on the way to the site.
        "outboundAltitude": "120",
        // On-station altitude, m. Needed when profile is station-return or overhead. The level height held while working on station.
        "stationAltitude": "120",
        // Return altitude, m. Needed when profile is return or station-return. The level height held on the way back. With the load gone it may differ from the outbound height.
        "returnAltitude": "120",

        // ----- Time, all in timeUnit -----
        // Time unit. Optional. Switching converts the times already entered.
        //   min: min. Minutes.
        //   h: h. Hours.
        // "timeUnit": "min | h",
        // What the time limits. The same two hours is a different requirement in each case. Airborne time and time on station are minimums. A deadline is a maximum.
        //   endurance: Time airborne, at least. From launch to landing.
        //   station: Time on station, at least. Travel to and from the site is extra.
        //   deadline: Whole flight, at most. Landed before the time runs out.
        "timeMeasure": "station",
        // Required time, min (above 0). The time the choice below refers to.
        "requiredTime": "20",
        // Time on station, min (above 0). Needed when profile is station-return and timeMeasure is not station. How long the aircraft works at the site between the outbound and return legs.
        // "stationTime": "min",

        // ----- Payload -----
        // Payload at launch, kg (0 or more). Everything carried for the mission rather than for flying, such as a parcel with its packaging or a camera. Enter 0 to launch empty.
        "payloadMass": "1",
        // What happens to it. The change is taken at the end of the first flight phase. On a flight to a site, that is on arrival.
        //   retain: Kept on board. Comes back unchanged.
        //   deliver: Delivered. Some or all is left.
        //   collect: Collected. More is picked up.
        //   exchange: Exchanged. One load is left and another picked up.
        "payloadEvent": "retain",
        // Mass delivered, kg (above 0). Needed when payloadEvent is deliver or exchange. How much of the launch payload is left at the site. Packaging or a holder that comes back is not delivered.
        // "deliveredMass": "kg",
        // Mass collected, kg (above 0). Needed when payloadEvent is collect or exchange. What the aircraft picks up at the site and carries from then on.
        // "collectedMass": "kg",
        // Length, mm (above 0). Needed when the aircraft carries a load at any point. Longest size along the flight direction, with packaging and any space the load needs around it.
        "payloadLength": "140",
        // Width, mm (above 0). Needed when the aircraft carries a load at any point. Largest size across the span, with packaging.
        "payloadWidth": "90",
        // Height, mm (above 0). Needed when the aircraft carries a load at any point. Largest vertical size, with packaging.
        "payloadHeight": "90",
        // Where it is carried. Needed when the aircraft carries a load at any point. An internal load sets the size of the body. An external one adds drag.
        //   internal: Inside the airframe. In a bay.
        //   belly: Under the body. Out in the airflow.
        //   wing: Under the wings. Half on each side.
        "mount": "internal",

        // ----- Shape. The app can suggest all of these, so leave out what is not known -----
        // Wing outline. Needed when layout is not bwb. A break lets the inner and outer parts of each half taper and sweep differently.
        //   straight: One panel a side. Root to tip.
        //   cranked: Two panels a side. With a break.
        "outline": "straight",
        // Span, m (above 0). Tip to tip, measured flat as seen from above.
        "span": "2.9483",
        // Root chord, m (above 0). Wing depth from leading to trailing edge on the centreline, including any part hidden by the body.
        "rootChord": "0.3276",
        // Break position, % (above 0, below 100). Needed when outline is cranked, or layout is bwb. Where the inner panel ends, as a share of the half-span. On a blended wing body this is the edge of the centre body.
        // "breakShare": "%",
        // Break chord, m (above 0). Needed when outline is cranked, or layout is bwb. Wing depth at the break.
        // "breakChord": "m",
        // Tip chord, m (above 0). Wing depth at the tip.
        //   Usual: 0.4 to 0.5 of the root chord with little sweep, 0.2 to 0.3 when swept.
        //   Source: Raymer, Aircraft Design, 6th ed., section 4.3, taper ratio.
        "tipChord": "0.3276",
        // Leading-edge sweep, degrees (above -90, below 90). Angle of the leading edge behind a line straight out from the side. Negative sweeps forward. With a break, this is the inner panel.
        "sweep": "0",
        // Outer sweep, degrees (above -90, below 90). Needed when outline is cranked, or layout is bwb. Leading-edge sweep from the break to the tip.
        // "outerSweep": "degrees",
        // Dihedral, degrees (above -90, below 90). Upward tilt of each half from level. Negative droops the tips.
        //   Usual: Unswept: 5 to 7 for a low wing, 0 to 2 for a high one. Swept: 3 to 7 low, -5 to -2 high.
        //   Source: Raymer, Aircraft Design, 6th ed., Table 4.2.
        "dihedral": "2",
        // Section thickness, % (above 0, below 100). Greatest thickness of the airfoil as a share of its chord. One value serves every wing and tail surface.
        "thickness": "15",
        // Body shape. Needed when layout is conventional or canard. Cross-sections give the body a nose, flat sides and a tail, which packs square equipment better than an ellipse.
        //   sections: Cross-sections. Rounded boxes from nose to tail.
        //   ellipse: One ellipse. Nose to tail.
        "bodyShape": "sections",
        // Body length, m (above 0). Needed when layout is conventional or canard. Nose to tail of the body, without tail surfaces.
        //   Usual: 6 to 8 body diameters for the least drag around a fixed volume.
        //   Source: Raymer, Aircraft Design, 6th ed., section 6.5, fineness ratio.
        "bodyLength": "1.934475",
        // Body width, m (above 0). Needed when layout is conventional or canard. At the widest point.
        "bodyWidth": "0.15",
        // Body height, m (above 0). Needed when layout is conventional or canard. At the tallest point.
        "bodyHeight": "0.2",
        // Nose ahead of wing, m. Needed when layout is conventional or canard. Distance from the nose back to the wing root leading edge.
        "bodyNose": "0.7081",
        // Cross-sections. Needed when bodyShape is sections. The body cut across at several places from front to back. Each cut is a rectangle with rounded corners. The outside runs smoothly from one to the next.
        //   Text. Cross-sections from front to back, apart by semicolons, each with five numbers in %: distance from the front over body length, width over bodyWidth, height over bodyHeight, corner radius over half the shorter side (0 square, 100 round), and height of its middle above the wing root over bodyHeight. The first is at 0 and the last at 100. One has to reach 100 wide and one 100 high.
        "bodySections": "0 40 40 100 -4; 2 66 66 80 -3; 6 90 90 55 -1; 11 100 100 42 0; 52 100 100 42 0; 60 72 70 50 6; 66 38 32 80 12; 100 34 28 100 12",
        // Tailplane span, m (above 0). Needed when layout is conventional. Tip to tip.
        "tailplaneSpan": "0.7974",
        // Tailplane root chord, m (above 0). Needed when layout is conventional. At the base.
        "tailplaneRoot": "0.1993",
        // Tailplane tip chord, m (above 0). Needed when layout is conventional. At the tip.
        "tailplaneTip": "0.1993",
        // Tailplane sweep, degrees (above -90, below 90). Needed when layout is conventional. Leading-edge sweep, positive backwards.
        "tailplaneSweep": "0",
        // Tailplane position, m. Needed when layout is conventional. How far its root leading edge is behind the wing root leading edge.
        "tailplanePosition": "1.027075",
        // Foreplane span, m (above 0). Needed when layout is canard. Tip to tip.
        // "foreplaneSpan": "m",
        // Foreplane root chord, m (above 0). Needed when layout is canard. At the base.
        // "foreplaneRoot": "m",
        // Foreplane tip chord, m (above 0). Needed when layout is canard. At the tip.
        // "foreplaneTip": "m",
        // Foreplane sweep, degrees (above -90, below 90). Needed when layout is canard. Leading-edge sweep, positive backwards.
        // "foreplaneSweep": "degrees",
        // Foreplane position, m. Needed when layout is canard. How far its root leading edge is ahead of the wing root leading edge.
        // "foreplanePosition": "m",
        // Fin height, m (above 0). Needed when layout is conventional or canard. From the top of the body to the tip.
        "finSpan": "0.586",
        // Fin root chord, m (above 0). Needed when layout is conventional or canard. At the base.
        "finRoot": "0.1953",
        // Fin tip chord, m (above 0). Needed when layout is conventional or canard. At the tip.
        "finTip": "0.1953",
        // Fin sweep, degrees (above -90, below 90). Needed when layout is conventional or canard. Leading-edge sweep, positive backwards.
        "finSweep": "0",
        // Fin position, m. Needed when layout is conventional or canard. How far its root leading edge is behind the wing root leading edge.
        "finPosition": "1.028075",

        // ----- Motors, battery and equipment -----
        // Motors used in cruise: 1, 2, 3, 4. Optional, taken as 2. One goes on the nose, two or more along the wing. Leave it out when lift is tilt, where the front pair tilts forward and is the motor of hardwareId.
        "motorCount": "1",
        // Matched motor, propeller, controller and battery, from the table under Power systems.
        //   Ignored when propulsionType is reciprocating.
        //   Leave out to size the battery from its specific energy instead.
        "hardwareId": "at5220-6s-380-18-16000",
        // Cruise power. Optional. What turns the cruise propeller. A petrol engine is chosen on Equipment, and lift rotors stay electric. Jets are sized here only, and Energy does not cover them.
        //   battery: Battery electric. Constant-mass electric sizing (Eqs. 3.52, 3.54).
        //   reciprocating: Piston or turboprop. One petrol engine, named in engineId.
        //   jet: Jet. Fuel-burning jet Breguet sizing (Eqs. 3.33, 3.35).
        // "propulsionType": "battery | reciprocating | jet",
        // Petrol engine that turns the cruise propeller, from the table under Petrol engines. Needed when propulsionType is reciprocating.
        //   Lift rotors stay electric, so lift cannot be tilt.
        // "engineId": "id",
        // Engine installation, kg (above 0). Needed when propulsionType is reciprocating. Mass of the propeller, engine mount, empty fuel tank, fuel lines, throttle servo and ignition battery together. The engine maker does not publish it. Weigh the parts or add up their makers' figures.
        //   Source: Gundlach, Eq. 6.54, and Keane et al., Table 15.1.
        // "engineInstallKg": "kg",
        // BSFC, g/(kW-h) (above 0). Needed when propulsionType is reciprocating. Brake specific fuel consumption: grams of fuel burned per kilowatt-hour of shaft work (1 lb/(hp-h) = 608.3 g/(kW-h)).
        //   Usual: 426 to 608 g/(kW-h) for petrol two-stroke model engines, about 304 for four-strokes.
        //   Source: Gundlach, Designing Unmanned Aircraft Systems, 2012, Table 8.1 and section 8.3.4.
        // "bsfcGKwh": "g/(kW-h)",
        // Engine position. Needed when propulsionType is reciprocating. Where the engine starts on the drawing. You can still move it.
        //   tractor: Nose (tractor). The propeller pulls.
        //   pusher: Tail (pusher). The propeller pushes.
        // "engineMount": "tractor | pusher",
        // Battery for the lift rotors and electronics when propulsionType is reciprocating, from the table under Batteries. Optional.
        //   Leave out to size it from its specific energy instead.
        // "liftBatteryId": "id",
        // Motor, propeller and controller of each rotor that only lifts, from the table under Lift motors.
        //   Needed when lift is separate (four rotors) or tilt (the rear two). Its voltage has to match the battery.
        "liftSystemId": "mn5008-340-18-6s",
        // Boom material. Needed when lift is separate or tilt. What the two tubes that carry the lift motors are made of. It sets their stiffness, strength and mass.
        //   carbon: Woven carbon fibre. 70 GPa stiffness, 570 MPa strength, 1600 kg/m^3.
        //   aluminium: Aluminium 6061-T6. 68.3 GPa stiffness, 248 MPa strength, 2713 kg/m^3.
        "boomMaterial": "carbon",
        // Boom outside diameter, mm (above 0). Needed when lift is separate or tilt. Each tube runs from the front lift motor to the rear one on its side. A wider tube bends far less for the same mass.
        //   Source: Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 15.1.
        "boomOuter": "25",
        // Boom wall thickness, mm (above 0). Needed when lift is separate or tilt. Thickness of the tube wall. Pick a size that is sold, since tubes are rarely made to order.
        //   Usual: 0.75 to 2 mm for carbon tubes on aircraft up to 30 kg.
        //   Source: Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 14.1.
        "boomWall": "1.4",
        // Spar material. The spar is the tube inside the wing that holds it straight. It sets how far the wing bends and when it breaks.
        //   carbon: Woven carbon fibre. 70 GPa stiffness, 570 MPa strength, 1600 kg/m^3.
        //   aluminium: Aluminium 6061-T6. 68.3 GPa stiffness, 248 MPa strength, 2713 kg/m^3.
        //   none: No tube spar. The wing is held by its skin or by another kind of spar, which is not checked here.
        "sparMaterial": "carbon",
        // Spar outside diameter, mm (above 0). Needed when sparMaterial is not none. One straight tube in each half of the wing, from the centreline to the tip at a quarter of the chord. It has to fit inside the wing all the way.
        //   Source: Keane et al., Small Unmanned Fixed-wing Aircraft Design, sections 14.1 and 14.2.
        "sparOuter": "20",
        // Spar wall thickness, mm (above 0). Needed when sparMaterial is not none. Thickness of the tube wall. Pick a size that is sold, since tubes are rarely made to order.
        //   Usual: 0.75 to 2 mm for carbon tubes on aircraft up to 30 kg.
        //   Source: Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 14.1.
        "sparWall": "2",
        // Design load factor, g (1 or more). Needed when sparMaterial is not none. How many times its own weight the wing must carry in a turn, a pull-up or a gust. Level flight is 1.
        //   Usual: About 4 for a small drone, and 3.8 at most for manoeuvres under FAR 25.
        //   Source: Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 11.3.
        "loadFactor": "4",
        // Rib material. Ribs are the flat plates across the wing that hold its shape and join the skin to the spar. A foam wing needs only a few, where it is joined or where a servo or hinge pulls on it.
        //   birch: Birch plywood. 720 kg/m^3.
        //   nylon: Printed nylon. 930 kg/m^3.
        //   carbon: Woven carbon fibre. 1600 kg/m^3.
        //   aluminium: Aluminium 6061-T6. 2713 kg/m^3.
        //   none: No ribs. The wing is solid foam or a moulded shell that holds its own shape.
        "ribMaterial": "birch",
        // Rib gap at the body, mm (above 0). Needed when ribMaterial is not none. The widest gap allowed between ribs beside the body, where the wing bends and twists hardest. The gap grows evenly from here to the tip.
        //   Usual: About half the mean chord for a built-up wing. A foam wing needs only four or five ribs in each half.
        //   Source: Gudmundsson, General Aviation Aircraft Design, section 6.5, and Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 3.4.
        "ribGapBody": "160",
        // Rib gap at the tip, mm (above 0). Needed when ribMaterial is not none. The widest gap allowed between ribs at the wing tip, where the loads are small.
        //   Usual: About one mean chord for a built-up wing. A foam wing needs only four or five ribs in each half.
        //   Source: Gudmundsson, General Aviation Aircraft Design, section 6.5, and Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 3.4.
        "ribGapTip": "320",
        // Rib thickness, mm (above 0). Needed when ribMaterial is not none. Thickness of the plate each rib is cut or printed from.
        //   Usual: 3 to 10 mm for laser-cut plywood and 1.5 to 8 mm for printed parts, on aircraft up to 30 kg.
        //   Source: Keane et al., Small Unmanned Fixed-wing Aircraft Design, section 14.1.
        "ribThickness": "3",
        // How the load is drawn: cargo or camera. Optional, taken as cargo.
        // "payloadShape": "cargo | camera",
        // Companion computer. Optional.
        // "equipment.companion.fitted": "yes",
        // Power distribution board. Optional.
        // "equipment.powerboard.fitted": "yes",
        // Position of a part's centre in mm, from the leading edge of the wing root: x backwards, y to the right, z up.
        //   The same three entries exist for battery, payload, computer, receiver, companion, powerboard, systems,
        //   structure, left and right (the servos), motor0 to motor3, esc0 to esc3 and lift0 to lift3.
        //   With a petrol engine there is engine and fuel in place of motor0 to motor3 and esc0 to esc3.
        //   With lift tilt they are tilt0, tilt1, tiltEsc0, tiltEsc1, lift1 and lift3.
        //   A front lift motor has no y. It takes the y of the rear one on its boom: lift1 on the left, lift3 on the right.
        //   With liftLayout x no lift motor has a y. It is half the front to rear spacing.
        //   A load under the body is payloadBelly, and one under the wings is payloadLeft and payloadRight.
        //   Leave them all out unless the person gave positions. The app suggests a layout to confirm.
        "equipment.battery.x": "60",
        // Size of a part in mm, with .width and .height, for computer, receiver, companion, powerboard, left, right, engine and fuel (the tank).
        //   Leave out to use a named reference product.
        "equipment.computer.length": "84.8",
        // Foremost balance point allowed, mm behind the leading edge of the wing root. Optional.
        //   Only from a stability analysis. Never estimate it.
        // "cgForwardMm": "mm",
        // Rearmost balance point allowed, in the same way.
        // "cgAftMm": "mm",

        // ----- Control surfaces -----
        // Aileron inner span, % (above 0, below 100). Optional. Inboard start of the aileron or elevon as a percentage of half-span. Leave blank for 60%.
        //   Usual: 55 to 70% of half-span.
        //   Source: Sadraey, Aircraft Design, section 12.3.
        // "ctrlAileronInnerPct": "%",
        // Aileron outer span, % (above 0, up to 100). Optional. Outboard end of the aileron or elevon as a percentage of half-span. Leave blank for 95%.
        //   Usual: 90 to 98% of half-span.
        //   Source: Sadraey, Aircraft Design, section 12.3.
        // "ctrlAileronOuterPct": "%",
        // Aileron chord ratio, % (5 or more, up to 50). Optional. Hinged surface chord over local wing chord. Leave blank for 25%.
        //   Usual: 20 to 30% of local chord.
        //   Source: Sadraey, Aircraft Design, Table 12.1.
        // "ctrlAileronChordPct": "%",
        // Max aileron deflection, degrees (above 0, up to 45). Optional. Maximum upward/downward aileron deflection angle. Leave blank for 20degrees.
        //   Usual: 15 to 25degrees.
        //   Source: Sadraey, Aircraft Design, section 12.3.
        // "ctrlAileronMaxDeg": "degrees",
        // Elevator chord ratio, % (10 or more, up to 100). Optional. Hinged elevator or foreplane chord over surface chord (100% for all-moving). Leave blank for 35%.
        //   Usual: 30 to 45% (or 100% all-moving).
        //   Source: Sadraey, Aircraft Design, section 12.4.
        // "ctrlElevatorChordPct": "%",

        // ----- Flight, mass and efficiency -----
        // Cruise airspeed, km/h (above 0). True airspeed held in level flight, on every phase. In still air it is also the speed over the ground.
        "cruiseSpeed": "90",
        // Avionics, kg (0 or more). Autopilot, radio, navigation and wiring. It does not grow with the aircraft.
        "avionicsMass": "1.3",
        // Structure, % (0 or more, below 100). Airframe mass as a share of loaded mass. It is held fixed, so a longer wing does not get heavier here.
        //   The app suggests 25.
        //   Source: Gundlach, Designing Unmanned Aircraft Systems, 2012, Example 3.1.
        "structureShare": "25",
        // Subsystems, % (0 or more, below 100). Actuators, landing gear and similar parts that grow with the aircraft, as a share of loaded mass.
        //   The app suggests 5.
        //   Source: Gundlach, Designing Unmanned Aircraft Systems, 2012, Example 3.1.
        "subsystemsShare": "5",
        // Propulsion, % (0 or more, below 100). Needed when hardwareId and engineId are left out. Motor, controller and propeller as a share of loaded mass, without the battery.
        //   The app suggests 10.
        //   Source: Gundlach, Designing Unmanned Aircraft Systems, 2012, Example 3.2.
        "propulsionShare": "10",
        // Friction coefficient (above 0). Drag that does not come from lift, per unit of wetted area. It covers friction and a usual amount of separation.
        //   Usual: 0.0045 to 0.0055 for light propeller aircraft.
        //   The app suggests 0.0055.
        //   Source: Raymer, Aircraft Design, 6th ed., Table 12.3.
        "friction": "0.0055",
        // Oswald efficiency (above 0, up to 1). How close the drag due to lift comes to the least possible for this aspect ratio.
        //   Usual: 0.7 to 0.85.
        //   The app suggests 0.8.
        //   Source: Raymer, Aircraft Design, 6th ed., p. 444.
        "spanEfficiency": "0.8",
        // Battery specific energy, Wh/kg (above 0). Needed when hardwareId is left out, unless liftBatteryId names a battery. Energy stored per kilogram of complete pack, with its casing and wiring. A bare cell stores more.
        //   The app suggests 130.
        //   Source: Gudmundsson, General Aviation Aircraft Design, Example 20-4.
        "specificEnergy": "130",
        // Usable charge, % (above 0, up to 100). Share of the stored energy you are willing to draw before the pack counts as empty. Take it from the cell maker's discharge limit.
        "usableShare": "80",
        // Discharge efficiency, % (above 0, up to 100). Share of the drawn energy that reaches the pack terminals rather than heating the pack. Take it from the pack's test data.
        "packEfficiency": "95",
        // Controller efficiency, % (above 0, up to 100). Needed when propulsionType is battery, or lift is separate. Electrical power out of the speed controller over power in.
        //   The app suggests 98.
        //   Source: Raymer, Aircraft Design, 6th ed., p. 756.
        "controllerEfficiency": "98",
        // Motor efficiency, % (above 0, up to 100). Needed when propulsionType is battery, or lift is separate. Shaft power out over electrical power in, at the cruise setting.
        //   The app suggests 95.
        //   Source: Raymer, Aircraft Design, 6th ed., p. 756.
        "motorEfficiency": "95",
        // Propeller efficiency, % (above 0, up to 100). Thrust times airspeed over shaft power, at cruise.
        //   The app suggests 80.
        //   Source: Raymer, Aircraft Design, 6th ed., p. 756.
        "propellerEfficiency": "80",
        // Sustained turn n, g (1 or more). Needed when propulsionType is reciprocating. Average load factor during loiter or banked cruise. Leave blank for 1 g level flight.
        //   Usual: 1.0 level; 1.15 to 1.4 loiter.
        //   Source: Gundlach, Designing Unmanned Aircraft Systems, 2012, p. 70.
        // "sizingLoadFactor": "g",

        // ----- Component drag -----
        // Wing laminar share, % (0 or more, up to 100). Optional. Share of wing chord with laminar boundary layer before transition. Leave blank for 25% (smooth composite UAV wing).
        //   Usual: 15 to 40% for smooth composite or foam UAV wings at Re 100k-500k.
        //   Source: Raymer, Aircraft Design, 6th ed., section 12.5.3; Gundlach, section 5.4.
        // "dragWingLaminar": "%",
        // Body laminar share, % (0 or more, up to 100). Optional. Share of fuselage length with laminar flow. Leave blank for 10%.
        //   Usual: 5 to 15% for smooth drone fuselages.
        //   Source: Raymer, Aircraft Design, 6th ed., section 12.5.3.
        // "dragBodyLaminar": "%",
        // Leakage and misc, % (0 or more, up to 100). Optional. Allowance for control horns, gaps, antennae, and fasteners on top of component drag. Leave blank for 5%.
        //   Usual: 5 to 10% for fixed-wing UAVs.
        //   Source: Raymer, Aircraft Design, 6th ed., section 12.5.9.
        // "dragExcrescence": "%",

        // ----- Performance constraints -----
        // Sustained turn load, g (1 or more). Optional. Sustained bank load factor at cruise speed (1 / cos phi). Leave blank for 1.4 g (~45degrees bank).
        //   Usual: 1.15 (30degrees bank) to 1.41 (45degrees bank).
        //   Source: Gudmundsson, General Aviation Aircraft Design, Eq. 3-1.
        // "constraintTurnG": "g",
        // Ceiling climb rate, m/s (above 0). Optional. Minimum rate of climb still available at the mission ceiling altitude. Leave blank for 0.5 m/s (~100 fpm).
        //   Usual: 0.5 m/s (100 fpm).
        //   Source: Gudmundsson, General Aviation Aircraft Design, Eq. 3-6.
        // "constraintCeilingRoc": "m/s",

        // ----- Energy -----
        // Climb rate, m/s (above 0). Vertical speed held in every climb, flown at the cruise airspeed. A faster climb needs more power for less time.
        "climbRate": "5",
        // Electronics power, W (0 or more). Average draw of the autopilot, radio, payload and anything else on the main battery, for the whole flight.
        "auxiliaryPower": "43",
        // Headwind, km/h (0 or more). Wind against the aircraft, taken on the way out and on the way back. Enter 0 for still air.
        "headwind": "0",
        // Reserve, % (0 or more, below 100). Share of the usable battery energy that must be left at landing. With a petrol engine the same share of the fuel is kept as well.
        "reserveShare": "10",
        // Battery power limit, W/kg (above 0). Needed when hardwareId is left out, unless liftBatteryId names a battery. The most power the pack can give continuously, per kilogram of pack. From the cell maker: rated continuous current times voltage, over pack mass.
        "packPower": "600",
        // Hover time, s (0 or more). Needed when launch is vtol. Time spent in hover for each battery charge, takeoff and landing together. Enter 0 or clear it to leave hover out of the energy budget.
        "hoverTimeS": "24",
        // Hover figure of merit, % (above 0, up to 100). Needed when launch is vtol. Ideal hover power over the power the rotor shaft really takes. Used with Hover time and the chosen lift rotors. Small propellers at full throttle on a bench come out lower than the typical range.
        //   Usual: 70 to 80%.
        //   Source: Gundlach, Designing Unmanned Aircraft Systems, Eq. 8.10.
        "hoverFm": "60",

        // ----- Flight envelope -----
        // Positive manoeuvre limit, g (1 or more). Optional. Maximum positive manoeuvre load factor. Leave blank for 3.8 g (FAR 23 normal / STANAG 4671 baseline).
        //   Usual: 3.8 to 4.4 g for small fixed-wing UAVs.
        //   Source: Keane et al., section 11.3; 14 CFR section 23.337.
        // "envLimitG": "g",
        // Negative manoeuvre limit, g (below 0). Optional. Maximum negative manoeuvre load factor. Leave blank for -0.4 x positive limit.
        //   Usual: -1.5 to -2.0 g.
        //   Source: 14 CFR section 23.337(b).
        // "envNegG": "g",
        // Dive speed ratio VD / VC (1.1 or more). Optional. Ratio of design dive speed to cruise speed. Leave blank for 1.25 (typical UAV) or use 1.40 (FAR 23).
        //   Usual: 1.25 to 1.40.
        //   Source: Raymer, Aircraft Design, 6th ed., section 14.3; 14 CFR section 23.335.
        // "envDiveRatio": "number",
        // Cruise gust speed Ude, m/s (0 or more). Optional. Derived sharp-edged vertical gust velocity at cruise speed VC. Leave blank for 15.24 m/s (50 ft/s, FAR 23.333).
        //   Usual: 10 to 15.24 m/s.
        //   Source: Raymer, 6th ed., section 14.3; 14 CFR section 23.333 & section 23.341.
        // "envGustVc": "m/s",
        // Dive gust speed Ude, m/s (0 or more). Optional. Derived vertical gust velocity at dive speed VD. Leave blank for 7.62 m/s (25 ft/s, FAR 23.333).
        //   Usual: 5 to 7.62 m/s.
        //   Source: Raymer, 6th ed., section 14.3; 14 CFR section 23.333 & section 23.341.
        // "envGustVd": "m/s",

        // ----- Evidence -----
        // Maximum lift coefficient (above 0). The most lift the whole wing gives before it stalls, per unit of wing area and dynamic pressure. The area of a canard counts its foreplane too. Take it from tests of your section at this size. A finite wing gives less than its section does.
        "maxLift": "1.3",
        // Launch airspeed, km/h (above 0). Needed when launch is not vtol. Airspeed as the aircraft leaves the hand, the rail or the ground. It has to be safely above the stalling speed.
        // "launchSpeed": "km/h",

        // ----- Cost -----
        // Airframe and materials, USD (0 or more). Optional. Composites, foam, printed parts, spars, fasteners, and fabrication labour for one airframe.
        // "costAirframeUsd": "USD",
        // Forward propulsion, USD (0 or more). Optional. Cruise motors, speed controllers and propellers, or the petrol engine, propeller and tank.
        // "costPropulsionUsd": "USD",
        // VTOL lift system, USD (0 or more). Needed when lift is separate or tilt. Lift motors, controllers, propellers, and booms.
        // "costLiftUsd": "USD",
        // Avionics and links, USD (0 or more). Optional. Autopilot, GPS, telemetry radio, RC receiver, servos, and wiring.
        // "costAvionicsUsd": "USD",
        // Payload / sensor, USD (0 or more). Optional. Camera, lidar, gimbal, or delivery mechanism.
        // "costPayloadUsd": "USD",
        // Battery pack, USD (0 or more). Optional. Replacement price of one flight battery pack.
        // "costBatteryUsd": "USD",
        // Battery cycle life, cycles (above 0). Optional. Useful charge cycles before pack capacity falls below mission reserve (typically 200-400 for LiPo).
        // "costBatteryCycles": "cycles",
        // Petrol price, USD/L (0 or more). Needed when propulsionType is reciprocating. Price of a litre of petrol, with the oil mixed into it.
        // "costFuelUsdL": "USD/L",
        // Maintenance and spares, USD/h (0 or more). Optional. Routine inspection, propeller replacement, and airframe upkeep per flight hour.
        // "costMaintenanceUsdHr": "USD/h",
        // Flight hours per year, h/yr (above 0). Optional. Planned annual utilization used to amortize the airframe over its service life.
        // "costAnnualHours": "h/yr",
        // Airframe life, yr (above 0). Optional. Expected operational service life in years.
        // "costLifeYears": "yr",

        // ----- Limits, priorities and search -----
        // Widest span allowed, m (above 0). Needed because the mass model charges nothing for a longer wing. Set it from the launcher, transport or storage.
        "spanLimit": "3.54",
        // Heaviest takeoff allowed, kg (above 0). Optional. From the launcher, the operating rules or who has to lift it. Leave blank for no limit.
        // "massLimit": "kg",
        // Low takeoff mass, 0 to 100. Optional, taken as 0. Mass as it leaves the ground, with payload, battery and fuel.
        "weight.mass": "100",
        // Low energy use, 0 to 100. Optional, taken as 0. Energy taken from the battery over the whole flight. Petrol counts with its full heat of burning, 44.3 MJ/kg.
        "weight.energy": "100",
        // Endurance, 0 to 100. Optional, taken as 0. Judged by average power in flight. The battery is sized to the mission, so a design that draws less power is the one that would stay up longer on the same battery.
        // "weight.power": "0 to 100",
        // Lift-to-drag ratio, 0 to 100. Optional, taken as 0. The lowest value over the flight phases, at the cruise airspeed.
        // "weight.glide": "0 to 100",
        // Compact span, 0 to 100. Optional, taken as 0. Tip to tip.
        // "weight.span": "0 to 100",
        // Method. Optional. Both try the same number of designs between the same bounds. Neither can prove that nothing better exists.
        //   random: Random. Covers the whole range evenly..
        //   evolution: Evolution. Breeds new designs from the better ones found so far..
        "searchMethod": "evolution",
        // How far to look, +/- % (above 0, below 100). Optional. How far each wing dimension may move from the current design, either way.
        "searchReach": "20",
        // Repeat number (whole number, 0 or more). Optional. The same number on the same design always gives the same search. Change it to try other shapes. Blank counts as 0.
        // "searchSeed": "number",
      },
      // Ids of entries in choices that you suggested and the person has not agreed to. See rule 3.
      "provisional": [],
      // Ids of entries the app must not change.
      "locked": [],
      "parent": null
    },
    // Saved versions. Each carries a checksum, so leave this empty and let the app fill it.
    "revisions": [],
    "pins": []
  }
}
```

## Existing designs

Each file imports as it is. The person can also pick one in the app at /drones/create, under Start from. The first 3 are complete studies with every entry filled in. The rest name a real aircraft in referenceAirframe, and the app fills in its published figures as PROVISIONAL.

| File | Design | What it holds |
| --- | --- | --- |
| [vtol-survey.json](/agents/designs/vtol-survey.json) | Standard VTOL survey | Complete study. 2.95 m span, 1 kg payload, 15 km each way, 20 min on station |
| [tail-sitter-inspection.json](/agents/designs/tail-sitter-inspection.json) | Tail-sitter inspection | Complete study. 2 m span, 0.5 kg payload, 8 km each way, 10 min on station |
| [hand-launched-survey.json](/agents/designs/hand-launched-survey.json) | Hand-launched survey | Complete study. 2.26 m span, 0.45 kg payload, 45 min near launch |
| [decode1.json](/agents/designs/decode1.json) | University of Southampton Decode-1 | 2.95 m span |
| [decode2.json](/agents/designs/decode2.json) | University of Southampton Decode-2 | 3.94 m span |
| [spotter.json](/agents/designs/spotter.json) | University of Southampton SPOTTER | 4.20 m span |
| [mugin-ev350.json](/agents/designs/mugin-ev350.json) | Mugin EV350 | 3.5 m span, 23 kg takeoff, 2 kg payload, up to 3 h |
| [mugin-ev460.json](/agents/designs/mugin-ev460.json) | Mugin EV460 | 4.6 m span, 42 kg takeoff, 8 kg payload, 1.5 to 2 h |
| [yangda-fw250.json](/agents/designs/yangda-fw250.json) | Yangda FW250 | 2.5 m span, 12 kg takeoff, 1.5 to 2.5 h |
| [yangda-sky-fury.json](/agents/designs/yangda-sky-fury.json) | Yangda Sky Fury | 2.506 m span, 13.75 kg takeoff, 1.8 to 2.6 h |
| [yangda-fw320.json](/agents/designs/yangda-fw320.json) | Yangda FW320 | 3.2 m span, 23 kg takeoff, 1.2 to 2.6 h |
| [yangda-fw320-pro.json](/agents/designs/yangda-fw320-pro.json) | Yangda FW320 Pro | 3.2 m span, 24.8 kg takeoff, 1.5 to 2.6 h |
| [yangda-sky-whale-mini.json](/agents/designs/yangda-sky-whale-mini.json) | Yangda Sky Whale Mini | 3.375 m span, 18.5 kg takeoff, 1.7 to 2.5 h |
| [yangda-sky-fury-pro.json](/agents/designs/yangda-sky-fury-pro.json) | Yangda Sky Fury Pro | 3.5 m span, 35 kg takeoff, 10 kg payload, 2.8 h empty |
| [yangda-sky-whale.json](/agents/designs/yangda-sky-whale.json) | Yangda Sky Whale | 3.914 m span, 34 kg takeoff, 1.5 to 2.7 h |
| [yangda-sky-fury-max.json](/agents/designs/yangda-sky-fury-max.json) | Yangda Sky Fury Max | 3.95 m span, 31 kg takeoff, 5 kg payload, 2.8 h empty |
| [yangda-sky-fury-max-hybrid.json](/agents/designs/yangda-sky-fury-max-hybrid.json) | Yangda Sky Fury Max Hybrid | 4.42 m span, 40 kg takeoff, 10 kg payload, 6 h or more empty |
| [mugin-gv293.json](/agents/designs/mugin-gv293.json) | Mugin GV293 | 2.93 m span, 23 kg takeoff, 3 kg payload, up to 5 h |
| [mugin-gv360.json](/agents/designs/mugin-gv360.json) | Mugin GV360 | 3.6 m span, 40 kg takeoff, 6 kg payload, up to 4 h |
| [mugin-gv400.json](/agents/designs/mugin-gv400.json) | Mugin GV400 | 4 m span, 25 kg takeoff, 4 kg payload, up to 5 h |
| [mugin-gv472.json](/agents/designs/mugin-gv472.json) | Mugin GV472 | 4.72 m span, 42 kg takeoff, 8 kg payload, up to 5 h |
| [mugin-gv500.json](/agents/designs/mugin-gv500.json) | Mugin GV500 | 5 m span, 100 kg takeoff, 20 kg payload, up to 5 h |
| [mugin-gv600.json](/agents/designs/mugin-gv600.json) | Mugin GV600 | 6 m span, 110 kg takeoff, 25 kg payload, up to 5 h |
| [foxtech-baby-shark.json](/agents/designs/foxtech-baby-shark.json) | Foxtech Baby Shark 260 | 2.5 m span, 12 kg takeoff |
| [foxtech-great-shark.json](/agents/designs/foxtech-great-shark.json) | Foxtech Great Shark 330 | 3.3 m span, 20 kg takeoff |
| [foxtech-nimbus.json](/agents/designs/foxtech-nimbus.json) | Foxtech Nimbus VTOL V2 | 1.8 m span, 6 kg takeoff, 0.8 kg payload |
| [heewing-t2-cruza.json](/agents/designs/heewing-t2-cruza.json) | HeeWing T2 Cruza VTOL | 1.22 m span, 3.5 kg takeoff |
| [heewing-t1-ranger.json](/agents/designs/heewing-t1-ranger.json) | HeeWing T1 Ranger VTOL | 0.73 m span, 0.75 kg takeoff, up to 35 min |
| [arace-griffin-pro.json](/agents/designs/arace-griffin-pro.json) | ARACE Griffin Pro | 2.13 m span, 8.5 kg takeoff, 1.9 kg payload, up to 2.5 h |
| [arace-roc-pro.json](/agents/designs/arace-roc-pro.json) | ARACE Roc Pro | 3.4 m span, 15 kg takeoff, 3 kg payload, up to 4 h |
| [arace-phoenix.json](/agents/designs/arace-phoenix.json) | ARACE Phoenix | 2.29 m span, 12.5 kg takeoff, 2 kg payload, up to 6 h |
| [mfe-pioneer.json](/agents/designs/mfe-pioneer.json) | MakeFlyEasy Pioneer | 3.2 m span, 24.9 kg takeoff, 5 kg payload |
| [mfe-fighter.json](/agents/designs/mfe-fighter.json) | MakeFlyEasy Fighter VTOL | 2.43 m span, 11.5 kg takeoff, 1.5 kg payload |
| [mfe-hero.json](/agents/designs/mfe-hero.json) | MakeFlyEasy Hero VTOL | 2.18 m span, 7 kg takeoff, 1 kg payload, up to 136 min |
| [mfe-striver-mini.json](/agents/designs/mfe-striver-mini.json) | MakeFlyEasy Striver Mini VTOL | 2.1 m span, 7.5 kg takeoff, 1 kg payload |
| [mfe-believer.json](/agents/designs/mfe-believer.json) | MakeFlyEasy Believer | 1.96 m span, 5.5 kg takeoff |
| [t-drones-va23.json](/agents/designs/t-drones-va23.json) | T-Drones VA23 | 2.3 m span, 12.5 kg takeoff, 2.5 kg payload, up to 4 h |
| [t-drones-va17.json](/agents/designs/t-drones-va17.json) | T-Drones VA17 | 1.68 m span, 4.3 kg takeoff, 0.9 kg payload, up to 2 h |
| [x-uav-talon.json](/agents/designs/x-uav-talon.json) | X-UAV Talon | 1.718 m span, 4 kg takeoff, 1.5 to 3 h |
| [wingtra-one.json](/agents/designs/wingtra-one.json) | WingtraOne GEN II | 1.25 m span, 4.5 kg takeoff, 0.8 kg payload, up to 59 min |
| [aerovironment-quantix.json](/agents/designs/aerovironment-quantix.json) | AeroVironment Quantix Recon | 0.975 m span, 2.27 kg takeoff |
| [shield-ai-v-bat.json](/agents/designs/shield-ai-v-bat.json) | Shield AI V-BAT | 3.8 m span, 75 kg takeoff, 18.1 kg payload, more than 12 h |
| [sensefly-ebee-x.json](/agents/designs/sensefly-ebee-x.json) | senseFly eBee X | 1.16 m span, 1.6 kg takeoff, up to 90 min |
| [aerovironment-raven.json](/agents/designs/aerovironment-raven.json) | AeroVironment Raven RQ-11B | 1.4 m span, 2.2 kg takeoff, 60 to 90 min |
| [aerovironment-puma.json](/agents/designs/aerovironment-puma.json) | AeroVironment Puma 3 AE | 2.8 m span, 7 kg takeoff, up to 3 h |
| [trimble-ux5.json](/agents/designs/trimble-ux5.json) | Trimble UX5 | 1 m span, 2.5 kg takeoff, up to 50 min |
| [eflite-apprentice.json](/agents/designs/eflite-apprentice.json) | E-flite Apprentice STS trainer | 1.5 m span, 2 kg takeoff |

## Fuselages

[fuselages.json](/agents/fuselages.json) holds the bodies of real drones: length, width and height, and the width, height, corner radius and place of each cross-section in millimetres. Each says whether its sizes are published or read from pictures. Nearly all are boxes with rounded corners, not tubes.

To draw a body, pick the aircraft closest in layout and size. Set bodyShape to sections and copy its bodySections. Then set bodyLength, bodyWidth and bodyHeight for the new design. The cross-sections are shares of those three, so the outline stretches to fit.

## Published figures

Figures from the maker or seller linked in each row, for judging whether a new design is reasonable. An estimated wing area is worked out from the takeoff mass and stall speed where both are published, and otherwise from a usual aspect ratio. A dash means not published.

| referenceAirframe | Aircraft | Launch, layout, lift | Span m | Length m | Wing area m^2 | Takeoff kg | Payload kg | Cruise m/s | Stall m/s | Endurance | Material |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mugin-ev350 | [Mugin EV350](https://www.muginuav.com/product/mugin-ev350-carbon-fiber-full-electric-vtol-uav-platform/) | vtol, conventional, separate | 3.5 | 1.86 | 1 | 23 | 2 | 21 to 24 | 16 | up to 3 h | carbon fibre |
| mugin-ev460 | [Mugin EV460](https://www.muginuav.com/product/mugin-ev460-full-electric-carbon-fiber-uav-platform-10kg-payload/) | vtol, conventional, separate | 4.6 | 2.18 | 1.6 | 42 | 8 | 21 to 24 | 18 | 1.5 to 2 h | carbon fibre |
| yangda-fw250 | [Yangda FW250](https://www.yangdaonline.com/yangda-fw-250-fixed-wing-vtol-plane/) | vtol, conventional, separate | 2.5 | 1.4 | 0.58 estimated | 12 | - | 19 to 25 | 16 | 1.5 to 2.5 h | carbon fibre |
| yangda-sky-fury | [Yangda Sky Fury](https://www.yangdaonline.com/yangda-sky-fury-electric-long-endurance-vtol-drone/) | vtol, conventional, separate | 2.506 | 1.46 | 0.66 estimated | 13.75 | - | 19 to 28 | 16 | 1.8 to 2.6 h | carbon fibre |
| yangda-fw320 | [Yangda FW320](https://www.yangdaonline.com/yangda-fw-320-fixed-wing-vtol-plane/) | vtol, conventional, separate | 3.2 | 1.2 | 1.11 estimated | 23 | - | 19 to 28 | 16 | 1.2 to 2.6 h | - |
| yangda-fw320-pro | [Yangda FW320 Pro](https://www.yangdaonline.com/yangda-fw-320-pro-fixed-wing-vtol-plane/) | vtol, conventional, separate | 3.2 | 1.26 | 1.19 estimated | 24.8 | - | 19 to 28 | 16 | 1.5 to 2.6 h | carbon fibre |
| yangda-sky-whale-mini | [Yangda Sky Whale Mini](https://www.yangdaonline.com/yangda-sky-whale-mini-electric-long-endurance-vtol-drone/) | vtol, conventional, separate | 3.375 | 1.73 | 0.89 estimated | 18.5 | - | 19 to 28 | 16 | 1.7 to 2.5 h | - |
| yangda-sky-fury-pro | [Yangda Sky Fury Pro](https://www.yangdaonline.com/yangda-fw320-pro-vtol-drone-airframe-1788157251913889.html) | vtol, conventional, separate | 3.5 | 1.88 | 1.36 estimated | 35 | 10 | 21 | - | 2.8 h empty | carbon fibre |
| yangda-sky-whale | [Yangda Sky Whale](https://www.yangdaonline.com/yangda-sky-whale-heavy-lift-long-endurance-electric-vtol-drone/) | vtol, conventional, separate | 3.914 | 1.933 | 1.64 estimated | 34 | - | 19 to 28 | 16 | 1.5 to 2.7 h | - |
| yangda-sky-fury-max | [Yangda Sky Fury Max](https://www.yangdaonline.com/yangda-sky-fury-max-vtol-drone-airframe.html) | vtol, conventional, separate | 3.95 | 1.83 | 1.73 estimated | 31 | 5 | 21 | - | 2.8 h empty | carbon fibre |
| yangda-sky-fury-max-hybrid | [Yangda Sky Fury Max Hybrid](https://www.yangdaonline.com/yangda-sky-fury-max-hybrid-vtol-drone-airframe.html), engine in cruise | vtol, conventional, separate | 4.42 | 2.075 | 2.17 estimated | 40 | 10 | 20 | - | 6 h or more empty | - |
| mugin-gv293 | [Mugin GV293](https://www.muginuav.com/product/mugin-2-pro-2930mm-h-tail-full-carbon-fiber-vtol-uav-platform/), engine in cruise | vtol, conventional, separate | 2.93 | 2.021 | 0.97 | 23 | 3 | 21 to 23 | 18 | up to 5 h | carbon fibre |
| mugin-gv360 | [Mugin GV360](https://www.muginuav.com/product/mugin-3-pro-3600mm-carbon-fiber-vtol-uav/), engine in cruise | vtol, conventional, separate | 3.6 | 2.42 | 1.32 | 40 | 6 | 30 to 32 | 24 | up to 4 h | carbon fibre |
| mugin-gv400 | [Mugin GV400](https://www.muginuav.com/product/mugin-4-pro-4000mm-h-tail-full-carbon-fiber-vtol-uav-platform/), engine in cruise | vtol, conventional, separate | 4 | 2.021 | 1.22 | 25 | 4 | 21 to 24 | 18 | up to 5 h | carbon fibre |
| mugin-gv472 | [Mugin GV472](https://www.muginuav.com/product/mugin-4720mm-h-tail-pro-carbon-fiber/), engine in cruise | vtol, conventional, separate | 4.72 | 2.45 | 1.66 | 42 | 8 | 28 to 32 | 24 | up to 5 h | carbon fibre |
| mugin-gv500 | [Mugin GV500](https://www.muginuav.com/product/mugin-5-pro-5000mm-super-large-vtol-uav-platform/), engine in cruise | vtol, conventional, separate | 5 | 3.5 | 2.6 | 100 | 20 | 30 to 35 | 25 | up to 5 h | carbon fibre |
| mugin-gv600 | [Mugin GV600](https://www.muginuav.com/product/mugin-6000mm-extra-large-huge-vtol-uav-platform/), engine in cruise | vtol, conventional, separate | 6 | 3.5 | 3.12 | 110 | 25 | 30 to 35 | 25 | up to 5 h | carbon fibre |
| foxtech-baby-shark | [Foxtech Baby Shark 260](https://store.foxtech.com/baby-shark-260-vtol-new-folding-version) | vtol, conventional, separate | 2.5 | 1.4 | 0.58 estimated | 12 | - | 21 to 22 | 16 | - | composite |
| foxtech-great-shark | [Foxtech Great Shark 330](https://f.foxtech.com/manual/greatshark-manual-240113.pdf) | vtol, conventional, separate | 3.3 | 1.75 | 1.21 estimated | 20 | - | 22 to 23 | - | - | Kevlar |
| foxtech-nimbus | [Foxtech Nimbus VTOL V2](https://www.foxtechfpv.com/product/fixedwing/2008202-Nimbus-manual-en.pdf) | vtol, conventional, tilt | 1.8 | 1.3 | 0.36 estimated | 6 | 0.8 | - | - | - | EPO foam |
| heewing-t2-cruza | [HeeWing T2 Cruza VTOL](https://www.rotorama.com/product/heewing-t2-cruza-vtol-pnp) | vtol, conventional, tilt | 1.22 | 1.11 | 0.17 estimated | 3.5 | - | - | - | - | EPP foam |
| heewing-t1-ranger | [HeeWing T1 Ranger VTOL](https://kiwiquads.co.nz/product/hee-wing-t1-ranger-vtol-fixed-wing-730mm-pnp) | vtol, conventional, tilt | 0.73 | 0.645 | 0.06 estimated | 0.75 | - | - | - | up to 35 min | EPP foam |
| arace-griffin-pro | [ARACE Griffin Pro](https://araceuas.com/griffin-pro/) | vtol, conventional, tilt | 2.13 | - | 0.50 estimated | 8.5 | 1.9 | 15 | - | up to 2.5 h | composite |
| arace-roc-pro | [ARACE Roc Pro](https://araceuas.com/roc-pro/) | vtol, conventional, separate | 3.4 | - | 1.28 estimated | 15 | 3 | 19.4 | - | up to 4 h | composite |
| arace-phoenix | [ARACE Phoenix](https://araceuas.com/phoenix/) | vtol, conventional, tilt | 2.29 | - | 0.58 estimated | 12.5 | 2 | 16 | - | up to 6 h | - |
| mfe-pioneer | [MakeFlyEasy Pioneer](https://www.3dxr.co.uk/products/mfe-pioneer-fixed-wing-vtol-kit) | vtol, conventional, separate | 3.2 | 1.68 | 1 | 24.9 | 5 | 22 | 14 | - | - |
| mfe-fighter | [MakeFlyEasy Fighter VTOL](https://www.3dxr.co.uk/products/make-fly-easy-mfe-fighter-2430mm-wingspan-vtol) | vtol, conventional, separate | 2.43 | 1.45 | 0.725 | 11.5 | 1.5 | 17 to 20 | 10 | - | EPO foam and carbon fibre |
| mfe-hero | [MakeFlyEasy Hero VTOL](https://www.3dxr.co.uk/products/make-fly-easy-mfe-hero-2180mm-wingspan-vtol) | vtol, conventional, separate | 2.18 | - | 0.53 | 7 | 1 | 17 to 22 | 12 | up to 136 min | EPO foam and carbon fibre |
| mfe-striver-mini | [MakeFlyEasy Striver Mini VTOL](https://www.3dxr.co.uk/products/make-fly-easy-mfe-mini-striver-mini-fighter-2100m-wingspan-vtol) | vtol, conventional, separate | 2.1 | 1.2 | 0.59 | 7.5 | 1 | 18 to 21 | - | - | EPO foam and carbon fibre |
| mfe-believer | [MakeFlyEasy Believer](https://www.3dxr.co.uk/products/make-fly-easy-mfe-believer-kit) | hand, conventional | 1.96 | 1.07 | 0.51 | 5.5 | - | 20 | - | - | EPO foam |
| t-drones-va23 | [T-Drones VA23](https://www.3dxr.co.uk/products/t-drones-va23) | vtol, conventional, separate | 2.3 | 1.25 | 0.59 estimated | 12.5 | 2.5 | 18 to 20 | - | up to 4 h | carbon fibre |
| t-drones-va17 | [T-Drones VA17](https://www.3dxr.co.uk/products/t-drones-va17-tilt-rotor-vtol-pnp) | vtol, conventional, tilt | 1.68 | 1.178 | 0.31 estimated | 4.3 | 0.9 | 15 to 18 | - | up to 2 h | carbon fibre and EPP foam |
| x-uav-talon | [X-UAV Talon](https://www.3dxr.co.uk/products/x-uav-talon-full-size-1718mm-v3) | hand, conventional | 1.718 | 1.1 | 0.33 estimated | 4 | - | - | - | 1.5 to 3 h | EPO foam |
| wingtra-one | [WingtraOne GEN II](https://www.korecgroup.com/wp-content/uploads/2023/12/Wingtra-Technical-Specifications.pdf) | vtol, flying-wing, tail-sitter | 1.25 | - | 0.26 estimated | 4.5 | 0.8 | 16 | - | up to 59 min | - |
| aerovironment-quantix | [AeroVironment Quantix Recon](https://www.janes.com/defence-intelligence-insights/defence-news/aerovironment-introduces-quantix-recon-vtol-uav) | vtol, flying-wing, tail-sitter | 0.975 | - | 0.16 estimated | 2.27 | - | - | - | - | - |
| shield-ai-v-bat | [Shield AI V-BAT](https://shield.ai/v-bat/), engine in cruise | vtol, conventional, tail-sitter | 3.8 | 2.9 | 1.60 estimated | 75 | 18.1 | - | - | more than 12 h | - |
| sensefly-ebee-x | [senseFly eBee X](https://ageagle.com/wp-content/uploads/2025/05/eBee-X-2025-brochure-US-LETTER.pdf) | hand, flying-wing | 1.16 | - | 0.22 estimated | 1.6 | - | 11 to 30 | - | up to 90 min | EPP foam |
| aerovironment-raven | [AeroVironment Raven RQ-11B](https://www.avinc.com/solution/raven-b/) | hand, conventional | 1.4 | 0.9 | 0.22 estimated | 2.2 | - | - | - | 60 to 90 min | - |
| aerovironment-puma | [AeroVironment Puma 3 AE](https://www.avinc.com/solution/puma-3-ae/) | hand, conventional | 2.8 | 1.4 | 0.87 estimated | 7 | - | - | - | up to 3 h | - |
| trimble-ux5 | [Trimble UX5](https://delair.aero/wp-content/uploads/2018/01/Delair-datasheet-UX5-WEB-Oct2017vA.pdf) | catapult, flying-wing | 1 | - | 0.17 estimated | 2.5 | - | 22.2 | - | up to 50 min | EPP foam on a carbon frame |
| eflite-apprentice | [E-flite Apprentice STS trainer](https://www.amainhobbies.com/eflite-apprentice-sts-1.5m-rtf-basic-smart-trainer-electric-airplane-1500mm-efl370001/p1465508) | wheels, conventional | 1.5 | 1.08 | 0.25 estimated | 2 | - | - | - | - | - |

### Ranges across the VTOL aircraft with separate lift rotors

Use these to check a design. They are not limits.

| Figure | Range | From |
| --- | --- | --- |
| Takeoff mass over wing area, kg/m^2 | 13 to 38 | 12 with a published wing area |
| Aspect ratio, span^2 over wing area | 7.5 to 13.4 | 12 with a published wing area |
| Overall length over span | 0.37 to 0.70 | 23 aircraft |
| Slowest cruise over stall speed | 1.17 to 1.70 | 18 with both speeds |
| Heaviest payload, % of takeoff mass | 9 to 29 | 17 with a payload that excludes the battery |
| Mass without battery or load, % of takeoff mass | 38 to 59 | 9 with a published empty mass |

## Power systems

For hardwareId. Thrust is on a test stand at full throttle, for one motor.

| hardwareId | Motor, propeller and battery | Battery V | Battery Wh | Battery kg | Thrust kg |
| --- | --- | --- | --- | --- | --- |
| x2820-920-11-3700 | X2820 920 KV, APC 11x5.5E, 4S 3700 mAh | 14.8 | 55 | 0.361 | 2.36 |
| x2820-800-12-3700 | X2820 800 KV, APC 12x6E, 4S 3700 mAh | 14.8 | 55 | 0.361 | 2.24 |
| x2820-920-12-3700 | X2820 920 KV, APC 12x6E, 4S 3700 mAh | 14.8 | 55 | 0.361 | 2.86 |
| x2820-920-11-5200 | X2820 920 KV, APC 11x5.5E, 4S 5200 mAh | 14.8 | 77 | 0.4365 | 2.36 |
| x2820-800-12-5200 | X2820 800 KV, APC 12x6E, 4S 5200 mAh | 14.8 | 77 | 0.4365 | 2.24 |
| x2820-920-12-5200 | X2820 920 KV, APC 12x6E, 4S 5200 mAh | 14.8 | 77 | 0.4365 | 2.86 |
| x2820-920-11-16000 | X2820 920 KV, APC 11x5.5E, 4S 16000 mAh | 14.8 | 237 | 1.59 | 2.36 |
| x2820-800-12-16000 | X2820 800 KV, APC 12x6E, 4S 16000 mAh | 14.8 | 237 | 1.59 | 2.24 |
| x2820-920-12-16000 | X2820 920 KV, APC 12x6E, 4S 16000 mAh | 14.8 | 237 | 1.59 | 2.86 |
| x2820-920-11-16000-1s2p | X2820 920 KV, APC 11x5.5E, 4S 32000 mAh (2 x 4S 16000 mAh in parallel) | 14.8 | 474 | 2.702 | 2.36 |
| x2820-800-12-16000-1s2p | X2820 800 KV, APC 12x6E, 4S 32000 mAh (2 x 4S 16000 mAh in parallel) | 14.8 | 474 | 2.702 | 2.24 |
| x2820-920-12-16000-1s2p | X2820 920 KV, APC 12x6E, 4S 32000 mAh (2 x 4S 16000 mAh in parallel) | 14.8 | 474 | 2.702 | 2.86 |
| at5220-6s-380-18-16000 | AT5220-A 380 KV, APC 18x8E, 6S 16000 mAh | 22.2 | 355 | 1.988 | 6.73 |
| at5220-6s-380-18-30000 | AT5220-A 380 KV, APC 18x8E, 6S 30000 mAh | 22.2 | 666 | 3.505 | 6.73 |
| at5220-6s-380-18-30000-1s2p | AT5220-A 380 KV, APC 18x8E, 6S 60000 mAh (2 x 6S 30000 mAh in parallel) | 22.2 | 1332 | 7.01 | 6.73 |
| at5220-12s-220-18-16000 | AT5220-A 220 KV, APC 18x8E, 12S 16000 mAh | 44.4 | 710 | 4.141 | 8.19 |
| at5220-12s-220-18-22000 | AT5220-A 220 KV, APC 18x8E, 12S 22000 mAh | 44.4 | 977 | 5.8 | 8.19 |
| at5220-12s-220-18-30000-2s1p | AT5220-A 220 KV, APC 18x8E, 12S 30000 mAh (2 x 6S 30000 mAh in series) | 44.4 | 1332 | 7.01 | 8.19 |
| at5220-12s-220-18-22000-1s2p | AT5220-A 220 KV, APC 18x8E, 12S 44000 mAh (2 x 12S 22000 mAh in parallel) | 44.4 | 1954 | 12 | 8.19 |
| at3520-6s-550-14-8000 | AT3520 long shaft 550 KV, APC 14x7E, 6S 8000 mAh | 22.2 | 178 | 1.16 | 4.12 |
| at3520-6s-550-14-8000-1s2p | AT3520 long shaft 550 KV, APC 14x7E, 6S 16000 mAh (2 x 6S 8000 mAh in parallel) | 22.2 | 355 | 2.32 | 4.12 |
| at4130-6s-450-18-8000-1s2p | AT4130 long shaft 450 KV, APC 18x8E, 6S 16000 mAh (2 x 6S 8000 mAh in parallel) | 22.2 | 355 | 2.32 | 7.02 |
| at4130-6s-450-18-30000 | AT4130 long shaft 450 KV, APC 18x8E, 6S 30000 mAh | 22.2 | 666 | 3.505 | 7.02 |
| at4130-6s-450-18-30000-1s2p | AT4130 long shaft 450 KV, APC 18x8E, 6S 60000 mAh (2 x 6S 30000 mAh in parallel) | 22.2 | 1332 | 7.01 | 7.02 |
| at4130-12s-230-16-8000-2s1p | AT4130 long shaft 230 KV, APC 16x8E, 12S 8000 mAh (2 x 6S 8000 mAh in series) | 44.4 | 355 | 2.32 | 6.39 |
| at4130-12s-230-16-30000-2s1p | AT4130 long shaft 230 KV, APC 16x8E, 12S 30000 mAh (2 x 6S 30000 mAh in series) | 44.4 | 1332 | 7.01 | 6.39 |
| at4130-12s-230-16-22000-1s2p | AT4130 long shaft 230 KV, APC 16x8E, 12S 44000 mAh (2 x 12S 22000 mAh in parallel) | 44.4 | 1954 | 12 | 6.39 |
| at7215-12s-200-19-22000 | AT7215 long shaft 200 KV, APC 19x10E, 12S 22000 mAh | 44.4 | 977 | 6 | 10.55 |
| at7215-12s-200-19-30000-2s1p | AT7215 long shaft 200 KV, APC 19x10E, 12S 30000 mAh (2 x 6S 30000 mAh in series) | 44.4 | 1332 | 7.01 | 10.55 |
| at7215-12s-200-19-22000-1s2p | AT7215 long shaft 200 KV, APC 19x10E, 12S 44000 mAh (2 x 12S 22000 mAh in parallel) | 44.4 | 1954 | 12 | 10.55 |
| at8020-12s-180-24-22000 | AT8020 180 KV, T-MOTOR AMZ 24x10, 12S 22000 mAh | 44.4 | 977 | 6 | 16.89 |
| at8020-12s-180-24-22000-1s2p | AT8020 180 KV, T-MOTOR AMZ 24x10, 12S 44000 mAh (2 x 12S 22000 mAh in parallel) | 44.4 | 1954 | 12 | 16.89 |
| at8025-12s-160-24-22000 | AT8025 160 KV, T-MOTOR AMZ 24x10, 12S 22000 mAh | 44.4 | 977 | 6 | 15.42 |
| at8025-12s-160-24-30000-2s1p | AT8025 160 KV, T-MOTOR AMZ 24x10, 12S 30000 mAh (2 x 6S 30000 mAh in series) | 44.4 | 1332 | 7.01 | 15.42 |
| at8025-12s-160-24-22000-1s2p | AT8025 160 KV, T-MOTOR AMZ 24x10, 12S 44000 mAh (2 x 12S 22000 mAh in parallel) | 44.4 | 1954 | 12 | 15.42 |
| at8025-12s-160-24-22000-1s5p | AT8025 160 KV, T-MOTOR AMZ 24x10, 12S 110000 mAh (5 x 12S 22000 mAh in parallel) | 44.4 | 4884 | 30 | 15.42 |
| at8025-14s-160-23-22000 | AT8025 160 KV, T-MOTOR AMZ 23x10, 14S 22000 mAh | 51.8 | 1140 | 7 | 17.77 |
| at8025-14s-160-23-22000-1s2p | AT8025 160 KV, T-MOTOR AMZ 23x10, 14S 44000 mAh (2 x 14S 22000 mAh in parallel) | 51.8 | 2279 | 14 | 17.77 |
| at8025-14s-160-23-22000-1s5p | AT8025 160 KV, T-MOTOR AMZ 23x10, 14S 110000 mAh (5 x 14S 22000 mAh in parallel) | 51.8 | 5698 | 35 | 17.77 |

## Petrol engines

For engineId. The weight covers the engine, exhaust and ignition. The makers do not publish fuel consumption, so ask the person for bsfcGKwh.

| engineId | Engine | Rated W | At rpm | Weight kg | Propellers, inch |
| --- | --- | --- | --- | --- | --- |
| dle20ra | DLE20RA | 1839 | 9000 | 0.88 | 14x10, 15x8, 16x6, 17x6 |
| dle30 | DLE30 | 2721 | 8500 | 1.11 | 18x8, 18x10, 19x8, 20x8 |
| dle35ra | DLE35RA | 3016 | 8500 | 1.19 | 18x10, 19x8, 20x8, 20x10 |
| dle40 | DLE40 | 3530 | 8500 | 1.45 | 19x8, 19x10, 20x8, 20x10 |
| dle55ra | DLE55RA | 4045 | 8500 | 1.62 | 22x8, 22x10, 23x8, 23x10 |
| dle61 | DLE61 | 4413 | 7500 | 1.66 | 22x10, 23x8, 23x10, 24x8 |
| dle60 | DLE60 | 5149 | 8500 | 1.95 | 22x10, 23x8, 23x10, 24x8 |
| dle65 | DLE65 | 4781 | 7500 | 1.75 | 23x10, 24x8, 24x9, 24x10 |
| dle85 | DLE85 | 6252 | 9000 | 2.33 | 25x10, 26x9, 27x8 |
| dle111 | DLE111 | 8238 | 7500 | 2.84 | 26x12, 27x10, 28x10, 28x12 |
| dle120 | DLE120 | 8826 | 7500 | 2.89 | 26x10, 26x12, 27x10, 28x10 |
| dle130 | DLE130 | 9562 | 8500 | 3.04 | 27x12, 28x10, 28x11, 29x9 |
| dle170 | DLE170 | 10770 | 7500 | 4.28 | 30x12, 32x10 |
| dle222 | DLE222 | 11760 | 7523 | 5.71 | 32x10, 32x12, 34x10 |

## Batteries

For liftBatteryId, with a petrol engine. The voltage has to match the lift motors.

| liftBatteryId | Battery | V | Wh | Weight kg |
| --- | --- | --- | --- | --- |
| 4s-3700 | Tattu 4S 3700 mAh 45C | 14.8 | 55 | 0.361 |
| 4s-5200 | Tattu 4S 5200 mAh 35C | 14.8 | 77 | 0.4365 |
| 4s-16000 | Tattu 4S 16000 mAh 30C | 14.8 | 237 | 1.59 |
| 4s-16000-1s2p | Tattu 4S 32000 mAh (2 x 4S 16000 mAh in parallel) 30C | 14.8 | 474 | 2.702 |
| 6s-8000 | Tattu 6S 8000 mAh 25C | 22.2 | 178 | 1.16 |
| 6s-16000 | Tattu 6S 16000 mAh 30C | 22.2 | 355 | 1.988 |
| 6s-8000-1s2p | Tattu 6S 16000 mAh (2 x 6S 8000 mAh in parallel) 25C | 22.2 | 355 | 2.32 |
| 6s-30000 | Tattu 6S 30000 mAh 25C | 22.2 | 666 | 3.505 |
| 6s-30000-1s2p | Tattu 6S 60000 mAh (2 x 6S 30000 mAh in parallel) 25C | 22.2 | 1332 | 7.01 |
| 12s-8000-2s1p | Tattu 12S 8000 mAh (2 x 6S 8000 mAh in series) 25C | 44.4 | 355 | 2.32 |
| 12s-16000 | Tattu 12S 16000 mAh 15C | 44.4 | 710 | 4.141 |
| 12s-22000 | Tattu 12S 22000 mAh 25C | 44.4 | 977 | 6 |
| 12s-30000-2s1p | Tattu 12S 30000 mAh (2 x 6S 30000 mAh in series) 25C | 44.4 | 1332 | 7.01 |
| 12s-22000-1s2p | Tattu 12S 44000 mAh (2 x 12S 22000 mAh in parallel) 25C | 44.4 | 1954 | 12 |
| 12s-22000-1s5p | Tattu 12S 110000 mAh (5 x 12S 22000 mAh in parallel) 25C | 44.4 | 4884 | 30 |
| 14s-22000 | Tattu 14S 22000 mAh 25C | 51.8 | 1140 | 7 |
| 14s-22000-1s2p | Tattu 14S 44000 mAh (2 x 14S 22000 mAh in parallel) 25C | 51.8 | 2279 | 14 |
| 14s-22000-1s5p | Tattu 14S 110000 mAh (5 x 14S 22000 mAh in parallel) 25C | 51.8 | 5698 | 35 |

## Lift motors

For liftSystemId. Four are fitted. Together they have to lift more than the takeoff mass.

| liftSystemId | Motor and propeller | Battery V | Thrust of four, kg |
| --- | --- | --- | --- |
| mn3508-580-14-4s | MN3508 580 KV, P14x4.8, 4S | 14.8 | 6.1 |
| mn3508-380-15-6s | MN3508 380 KV, P15x5, 6S | 22.2 | 7.5 |
| mn5008-340-18-6s | MN5008 340 KV, P18x6.1, 6S | 22.2 | 16.9 |
| mn601-170-21-12s | MN601-S 170 KV, P21x6.3, 12S | 44.4 | 26.4 |
| vl5009-275-17-12s | VL5009 275 KV, DZ17x6.2, 12S | 44.4 | 34.5 |
| u10ii-100-28-12s | U10 II 100 KV, G28x9.2, 12S | 44.4 | 34.5 |
| vl6011-180-22-12s | VL6011 180 KV, VZ22x7.4, 12S | 44.4 | 41.2 |
| u10ii-100-30-12s | U10 II 100 KV, G30x10.5, 12S | 44.4 | 42.4 |
| vl6013-210-22-12s | VL6013 210 KV, VZ22x7.4, 12S | 44.4 | 51.6 |
| vl1028-190-29-12s | VL1028 190 KV, VZ29x11, 12S | 44.4 | 101.9 |
| vl1032-180-30-12s | VL1032 180 KV, G30x10.5, 12S | 44.4 | 117.1 |
| vl1035-150-32-14s | VL1035 150 KV, PL32x11, 14S | 51.8 | 132.1 |
| vl1040-150-32-14s | VL1040 150 KV, VZ32x12, 14S | 51.8 | 157.2 |
