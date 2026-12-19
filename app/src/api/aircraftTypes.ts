export interface AircraftType {
  value: string;
  group: string;
  label: string;
}

export const aircraftTypeKeys = {
  catalog: ["aircraft-types", "catalog"] as const,
};
