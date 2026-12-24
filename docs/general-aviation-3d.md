# General aviation 3D design plan

The aircraft layout will be a project sheet alongside Component weights and Structure. A designer can inspect a partial aircraft, position equipment and occupants, see where parts intersect, and go back to the source of a dimension. The first version covers conventional single and twin propeller layouts.

## How dimensions reach the scene

| Part | Source of dimensions | Placement |
| --- | --- | --- |
| Fuselage | Explicit length or the existing Raymer Table 6.3 estimate from resolved takeoff weight and type. Width and structural depth come from Component weights. | The nose is the longitudinal origin. The loft reaches the full width and depth through the cabin. |
| Wing and ribs | Wing area, aspect ratio, taper, thickness and quarter chord sweep come from the shared design. Structure supplies its rib count rule. | Use the leading edge datum and a chosen mounting height. Distribute ribs on each half wing and show them through the skin. |
| Tail | Use confirmed horizontal and vertical areas, aspect ratios, taper and sweep. | Locate the tail with respect to the wing or a chosen root station. |
| Occupants | Use pilot and passenger counts from sizing. Model articulated seated figures with user specified size. | Place seats in rows. Allow individual offsets and show occupants through a cutaway. |
| Propulsion | Match the selected engine to documented dimensions, or ask for the missing envelope. Use the confirmed propeller diameter. Keep historical combinations identifiable by model and source. | Place a centreline engine or a mirrored pair. Show the swept disc for clearance checks. |
| Fuel | Use tank count from Component weights and user chosen dimensions. Compare usable design demand with the geometric envelope only where both are resolved. | Place mirrored wing tanks that follow wing sweep and dihedral from the root station and height, or place an odd tank on the centreline. |
| Landing gear | Drag owns tyre width and diameter. Component weights owns strut lengths. | Place a nose leg and two main legs with chosen track and longitudinal stations. |

1. Share confirmed choices through the domain layer. Keep legacy fallback entries and seeded moment arms out of the assembly. Validate text and physical constraints with Zod. Leave missing parts out and link to the source of each missing input.
2. Build the model in metres. Use positive X aft, Y up and Z across the span. Store layout choices only. Derive meshes and bounds on demand. A placement is a geometric reference point, so moving a part does not overwrite a mass moment arm.
3. Use the drone workspace's camera, floor and lighting conventions. Give the user orbit, orthogonal viewing directions, framing, skin visibility, part selection and precise placement. Limit airframe finishes to aluminium and carbon fibre. A finish has no effect on structural properties.
4. Distinguish calculated dimensions from illustrative contours, seat poses and hardware. Identify interference using the displayed geometry and explain the limits of each check. The preview cannot establish airworthiness, material strength, usable tank volume or a manufacturing fit.
5. Verify missing inputs, project changes, different sizes, symmetric placement, rib counts and material changes. Check the real route on port 3000 with a blank project and a populated test case. Keep examples in tests and preserve existing work in the checkout.

## Reference checks

Check the local Raymer and Gudmundsson chapters on layout, propulsion, landing gear and fuel systems. Verify model dimensions against manufacturer or historical records before offering them. Record exact applicability and source beside the choices. Unknown dimensions remain blank. CAD solids, structural reanalysis and automatic changes to balance calculations are separate work.

## Cabin section

Add an orthographic front section for each seated row. Show measured internal width and floor to roof height separately from the external loft. Gudmundsson, General Aviation Aircraft Design (2013), chapter 12, p. 533, Figures 12-14 and 12-15, shows upright occupants, recommends 20 inches per seat and illustrates 40 inches by 44 inches for two abreast. Show this as advice only. Never infer the clear dimensions from the outer skin.

## Wing fuel tanks

Wing tanks (`z !== 0`) are positioned from the user-entered root station and height along the wing's quarter-chord sweep (`|z| × tan(sweep)`) and dihedral (`|z| × tan(dihedral)`), while an odd centre tank (`z = 0`) stays on the fuselage centreline. When multiple wing tank pairs are configured, each pair shifts aft and vertically along the wing with its spanwise offset.

Each wing tank envelope is sheared in `X` and `Y` along the span to match the wing's quarter-chord sweep and dihedral. Its inboard and outboard end faces remain streamwise (parallel to the wing ribs), and the shear preserves the nominal box volume (`length × depth × width`). Clearance checks evaluate all eight corners of each sheared wing tank against the local tapered, twisted symmetric NACA thickness envelope at the tank's inboard and outboard spanwise stations, in addition to checking spanwise overlap between tanks and fuselage containment for a centre tank.
