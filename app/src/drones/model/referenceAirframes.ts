import { GRAVITY_MPS2, SEA_LEVEL_DENSITY_KG_M3 } from "../../domain/constants";
import {
  COMMERCIAL_AIRCRAFT,
  type CommercialAircraft,
} from "./commercialAircraft";
import {
  BODY,
  FIN,
  ROOT_CHORD,
  SPAN,
  SWEEP,
  TAILPLANE,
  TIP_CHORD,
} from "./designFields";
import { readChoice, type NumberField } from "./fields";
import { fuselageOf } from "./fuselages";
import { LAYOUT } from "./layoutFields";
import { PAYLOAD_MASS } from "./payloadFields";
import { CRUISE_SPEED } from "./sizingFields";
import type { Draft } from "./study";

// Keane, Sóbester & Scanlan, Small Unmanned Fixed-wing Aircraft Design,
// chapter 11. Metres, with positive spar separation measured aft. `photo` is
// the page the picture in `public/drones/aircraft/<id>.webp` was taken from.
export const AIRFRAMES = [
  {
    id: "decode1",
    name: "Decode-1",
    tables: "11.3, 11.8–9",
    span: 2.9483,
    chord: 0.3276,
    sparDistance: 0.995,
    frontBulkhead: 0.64,
    noseExtension: 0.15,
    width: 0.15,
    height: 0.2,
    tailSpan: 0.7974,
    tailChord: 0.1993,
    finHeight: 0.293,
    finChord: 0.1953,
    photo: "https://www.sotonuav.uk/",
  },
  {
    id: "decode2",
    name: "Decode-2",
    tables: "11.11–13",
    span: 3.9422,
    chord: 0.3942,
    sparDistance: 1.407,
    frontBulkhead: 0.688,
    noseExtension: 0.2,
    width: 0.25,
    height: 0.225,
    tailSpan: 0.7847,
    tailChord: 0.1962,
    finHeight: 0.3039,
    finChord: 0.2026,
  },
  {
    id: "spotter",
    name: "SPOTTER",
    tables: "11.15–17",
    span: 4.1963,
    chord: 0.4663,
    sparDistance: 1.37,
    frontBulkhead: 0.58,
    noseExtension: 0.2,
    width: 0.125,
    height: 0.125,
    tailSpan: 1.1541,
    tailChord: 0.2885,
    finHeight: 0.4241,
    finChord: 0.2827,
    photo: "https://www.sotonuav.uk/",
  },
];

export function referenceOf(draft: Draft) {
  if (readChoice(draft, LAYOUT) !== "conventional") return undefined;
  return AIRFRAMES.find((a) => a.id === draft.choices.referenceAirframe);
}

export const commercialOf = (draft: Draft) =>
  COMMERCIAL_AIRCRAFT.find(
    ({ id, layout }) =>
      id === draft.choices.referenceAirframe &&
      layout === readChoice(draft, LAYOUT)
  );

/** The drawn body of the real aircraft this study starts from. */
export const referenceFuselage = (draft: Draft) => {
  const craft = referenceOf(draft) ?? commercialOf(draft);
  const fuselage = fuselageOf(craft?.id);
  return craft && fuselage && { ...fuselage, name: craft.name };
};

type Dimensions = Map<NumberField, { value: number; basis: string }>;

const KMH_PER_MPS = 3.6;
/** Tip chord over root chord to begin with, from Raymer section 4.3. */
export const startingTaper = (tailless: boolean) => (tailless ? 0.3 : 0.45);
/** Without flaps, from Keane et al. Table 11.2. */
const MAX_LIFT_PLAIN = 1.3;

/** The published wing area, or one that fits the other published figures. */
export function commercialWing(craft: CommercialAircraft) {
  const { spanM, wingAreaM2, stallMps, takeoffKg, layout } = craft;
  if (wingAreaM2) return { areaM2: wingAreaM2, basis: "Published wing area" };
  if (stallMps)
    return {
      areaM2:
        (2 * takeoffKg * GRAVITY_MPS2) /
        (SEA_LEVEL_DENSITY_KG_M3 * stallMps ** 2 * MAX_LIFT_PLAIN),
      basis: `Lifts ${takeoffKg} kg at the published ${stallMps} m/s stall, with a lift coefficient of ${MAX_LIFT_PLAIN} from Keane et al. Table 11.2`,
    };
  return layout === "flying-wing"
    ? {
        areaM2: spanM ** 2 / 6,
        basis: "Aspect ratio 6, low end in Keane et al. section 3.1",
      }
    : {
        areaM2: spanM ** 2 / 9,
        basis: "Aspect ratio 9, Keane et al. Table 11.1",
      };
}

/** Middle payload share of take-off mass among aircraft that publish both. */
const PAYLOAD_SHARE = (() => {
  const shares = COMMERCIAL_AIRCRAFT.flatMap(({ payloadKg, takeoffKg }) =>
    payloadKg ? [payloadKg / takeoffKg] : []
  ).sort((a, b) => a - b);
  return shares[Math.floor(shares.length / 2)];
})();

function commercialDimensions(craft: CommercialAircraft): Dimensions {
  const fuselage = fuselageOf(craft.id);
  const { name, spanM, takeoffKg, cruiseMps, payloadKg, layout } = craft;
  const { areaM2, basis } = commercialWing(craft);
  const taper = startingTaper(layout === "flying-wing");
  const root = (2 * areaM2) / (spanM * (1 + taper));
  const published = `Published for the ${name}`;
  const values: Dimensions = new Map([
    [SPAN, { value: spanM, basis: published }],
    [ROOT_CHORD, { value: Number(root.toPrecision(3)), basis }],
  ]);
  const lengthM = fuselage?.lengthM ?? craft.lengthM;
  if (lengthM && layout === "conventional")
    values.set(BODY.length, {
      value: lengthM,
      basis: fuselage?.lengthM ? `${name}. ${fuselage.note}` : published,
    });
  if (fuselage) {
    const read = `Read from pictures of the ${name}`;
    const { basis: rests, widthM, heightM } = fuselage;
    values.set(BODY.width, {
      value: widthM,
      basis: rests === "published" ? published : read,
    });
    values.set(BODY.height, {
      value: heightM,
      basis: rests === "published" || rests === "height" ? published : read,
    });
  }
  if (cruiseMps)
    values.set(CRUISE_SPEED, {
      value: Number((cruiseMps[0] * KMH_PER_MPS).toFixed(1)),
      basis: `Slowest cruise published for the ${name}`,
    });
  values.set(
    PAYLOAD_MASS,
    payloadKg
      ? {
          value: payloadKg,
          basis: `Heaviest payload published for the ${name}`,
        }
      : {
          value: Number((PAYLOAD_SHARE * takeoffKg).toPrecision(2)),
          basis: `${Math.round(100 * PAYLOAD_SHARE)}% of its ${takeoffKg} kg take-off mass, the middle of the aircraft here that publish a payload`,
        }
  );
  return values;
}

export function referenceDimensions(draft: Draft): Dimensions | undefined {
  const craft = commercialOf(draft);
  if (craft) return commercialDimensions(craft);
  const a = referenceOf(draft);
  if (!a) return undefined;
  const source =
    a.name +
    " · Keane et al., Small Unmanned Fixed-wing Aircraft Design, Tables " +
    a.tables;
  const values: Dimensions = new Map();
  const add = (field: NumberField, value: number, note = "") =>
    values.set(field, { value, basis: note ? note + ". " + source : source });
  add(SPAN, a.span);
  add(ROOT_CHORD, a.chord, "Rectangular wing");
  add(TIP_CHORD, a.chord, "Rectangular wing");
  add(SWEEP, 0, "Modelled as an unswept rectangle");
  add(BODY.width, a.width);
  add(BODY.height, a.height);
  const nose = a.frontBulkhead + a.noseExtension - a.chord / 4;
  add(
    BODY.nose,
    nose,
    "Front bulkhead plus nose extension less a quarter wing chord"
  );
  // Chapter 11 uses the main spar as datum and quarter-chord tail arms.
  const tailSpar = a.chord / 4 + a.sparDistance;
  add(
    BODY.length,
    nose + tailSpar + 0.75 * Math.max(a.tailChord, a.finChord),
    "Single body approximation from nose to aftmost tail edge"
  );
  add(TAILPLANE.span, a.tailSpan, "Projected horizontal span");
  add(
    FIN.span,
    2 * a.finHeight,
    "One fin with the projected area of two fins at the same chord"
  );
  for (const [part, chord] of [
    [TAILPLANE, a.tailChord],
    [FIN, a.finChord],
  ] as const) {
    add(part.root, chord, "Rectangular projection using the mean chord");
    add(part.tip, chord, "Rectangular projection using the mean chord");
    add(part.sweep, 0, "Modelled as an unswept rectangle");
    add(
      part.position,
      tailSpar - chord / 4,
      "Spar separation plus a quarter of the wing and tail chord difference"
    );
  }
  return values;
}
