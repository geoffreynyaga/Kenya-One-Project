import { z } from "zod";
import type { Draft } from "./study";

export const placeSchema = z.object({
  name: z.string().trim().min(1),
  latitude: z.number().min(-85.0511).max(85.0511),
  longitude: z.number().min(-180).max(180),
  country: z.string().optional(),
  admin1: z.string().optional(),
});
export type Place = z.infer<typeof placeSchema>;

// Map references only. These do not set a mission altitude or station.
export const NAIROBI: Place = {
  name: "Nairobi",
  country: "Kenya",
  latitude: -1.286389,
  longitude: 36.817223,
};
export function mapOrigin({ choices }: Draft): Place {
  if (!choices.mapOrigin) return NAIROBI;
  try {
    return placeSchema.parse(JSON.parse(choices.mapOrigin));
  } catch {
    return NAIROBI;
  }
}

const resultsSchema = z.object({ results: z.array(z.unknown()).default([]) });
export async function findPlaces(query: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    name: query,
    count: "7",
    language: "en",
    format: "json",
  });
  const response = await fetch(
    "https://geocoding-api.open-meteo.com/v1/search?" + params,
    { signal, referrerPolicy: "no-referrer" }
  );
  if (!response.ok) throw new Error("City search unavailable");
  const { results } = resultsSchema.parse(await response.json());
  return results.flatMap((row) => {
    const parsed = placeSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}
