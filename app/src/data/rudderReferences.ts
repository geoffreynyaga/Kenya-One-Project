import type { RudderReferenceCatalog } from "../api/controlReferences";

/**
 * Selected Sadraey Table 12.20 comparable-aircraft rudder geometry records.
 *
 * Decision support only — never copied into entries as defaults.
 */
export const RUDDER_REFERENCE_CATALOG: RudderReferenceCatalog = {
  source: {
    title: "Aircraft Design: A Systems Engineering Approach",
    edition: "Wiley, 2012",
    chapter: "Chapter 12, Design of Control Surfaces",
    table: "Table 12.20",
    figure: "Figure 12.25",
    table_page: 687,
    figure_page: 686,
    context:
      "Rudder area, chord, span, maximum deflection and inboard-edge " +
      "location are the preliminary rudder parameters. Table rows are " +
      "comparable-aircraft context, not input recommendations.",
  },
  rows: [
    {
      value: "cessna_182",
      aircraft: "Cessna 182",
      aircraft_type: "Light GA",
      mtow_kg: 1406,
      rudder_area_ratio: 0.38,
      rudder_chord_ratio: 0.42,
      max_deflection_label: "±24°",
      crosswind_knot: null,
      note: "Light general-aviation example, closest in class to a small propeller aircraft.",
    },
    {
      value: "cessna_650",
      aircraft: "Cessna 650",
      aircraft_type: "Business jet",
      mtow_kg: 9979,
      rudder_area_ratio: 0.26,
      rudder_chord_ratio: 0.27,
      max_deflection_label: "±25°",
      crosswind_knot: null,
      note: "Business-jet comparison row.",
    },
    {
      value: "gulfstream_200",
      aircraft: "Gulfstream 200",
      aircraft_type: "Business jet",
      mtow_kg: 16080,
      rudder_area_ratio: 0.3,
      rudder_chord_ratio: 0.32,
      max_deflection_label: "±20°",
      crosswind_knot: null,
      note: "Business-jet comparison row.",
    },
    {
      value: "lockheed_c_130e_hercules",
      aircraft: "Lockheed C-130E Hercules",
      aircraft_type: "Military cargo",
      mtow_kg: 70305,
      rudder_area_ratio: 0.239,
      rudder_chord_ratio: 0.25,
      max_deflection_label: "±35°",
      crosswind_knot: null,
      note: "Large military-cargo example; useful only for scale context.",
    },
    {
      value: "boeing_737_100",
      aircraft: "Boeing 737-100",
      aircraft_type: "Transport",
      mtow_kg: 50300,
      rudder_area_ratio: 0.25,
      rudder_chord_ratio: 0.26,
      max_deflection_label: null,
      crosswind_knot: null,
      note: "Transport comparison row; the printed table gives no maximum deflection.",
    },
    {
      value: "boeing_777_200",
      aircraft: "Boeing 777-200",
      aircraft_type: "Transport",
      mtow_kg: 247200,
      rudder_area_ratio: 0.26,
      rudder_chord_ratio: 0.28,
      max_deflection_label: "±27.3°",
      crosswind_knot: null,
      note: "Transport comparison row.",
    },
    {
      value: "boeing_747_200",
      aircraft: "Boeing 747-200",
      aircraft_type: "Transport",
      mtow_kg: 377842,
      rudder_area_ratio: 0.173,
      rudder_chord_ratio: 0.22,
      max_deflection_label: "±25°",
      crosswind_knot: 30,
      note: "Transport comparison row with a printed cross-wind value.",
    },
    {
      value: "lockheed_c_5a",
      aircraft: "Lockheed C-5A",
      aircraft_type: "Cargo",
      mtow_kg: 381000,
      rudder_area_ratio: 0.191,
      rudder_chord_ratio: 0.2,
      max_deflection_label: null,
      crosswind_knot: 43,
      note: "Cargo comparison row; the printed table gives no maximum deflection.",
    },
    {
      value: "fokker_100a",
      aircraft: "Fokker 100A",
      aircraft_type: "Airliner",
      mtow_kg: 44450,
      rudder_area_ratio: 0.23,
      rudder_chord_ratio: 0.28,
      max_deflection_label: "±20°",
      crosswind_knot: 30,
      note: "Airliner comparison row with a printed cross-wind value.",
    },
    {
      value: "embraer_erj145",
      aircraft: "Embraer ERJ145",
      aircraft_type: "Regional jet",
      mtow_kg: 22000,
      rudder_area_ratio: 0.29,
      rudder_chord_ratio: 0.31,
      max_deflection_label: "±15°",
      crosswind_knot: null,
      note: "Regional-jet comparison row.",
    },
    {
      value: "airbus_a340_600",
      aircraft: "Airbus A340-600",
      aircraft_type: "Airliner",
      mtow_kg: 368000,
      rudder_area_ratio: 0.31,
      rudder_chord_ratio: 0.32,
      max_deflection_label: "±31.6°",
      crosswind_knot: null,
      note: "Airliner comparison row.",
    },
  ],
  omitted_rows: [
    {
      aircraft: "Air Tractor AT-802",
      reason:
        "Omitted because the printed row classifies the aircraft as a " +
        "regional airliner and gives an 18,600 kg mass; both conflict " +
        "with the aircraft name.",
    },
    {
      aircraft: "DC-8",
      reason:
        "Omitted because the printed rudder chord ratio is 35, which " +
        "is not dimensionally plausible for C_R/C_V.",
    },
    {
      aircraft: "DC-10",
      reason:
        "Omitted because the printed rudder chord ratio is 38, which " +
        "is not dimensionally plausible for C_R/C_V.",
    },
  ],
};
