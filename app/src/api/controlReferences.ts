/**
 * Book-backed control-surface reference data contracts.
 *
 * These records are comparable-aircraft context for choosing unresolved
 * inputs; no sheet writes them into an entry automatically.
 */

export interface RudderReferenceSource {
  title: string;
  edition: string;
  chapter: string;
  table: string;
  figure: string;
  table_page: number;
  figure_page: number;
  context: string;
}

export interface RudderReferenceRow {
  value: string;
  aircraft: string;
  aircraft_type: string;
  mtow_kg: number;
  rudder_area_ratio: number;
  rudder_chord_ratio: number;
  max_deflection_label: string | null;
  crosswind_knot: number | null;
  note: string;
}

export interface OmittedRudderReferenceRow {
  aircraft: string;
  reason: string;
}

export interface RudderReferenceCatalog {
  source: RudderReferenceSource;
  rows: RudderReferenceRow[];
  omitted_rows: OmittedRudderReferenceRow[];
}

export const controlReferenceKeys = {
  rudder: ["control-references", "rudder"] as const,
};
