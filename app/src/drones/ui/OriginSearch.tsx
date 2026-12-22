import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { writeChoices } from "../model/fields";
import { findPlaces, mapOrigin, NAIROBI, type Place } from "../model/mapOrigin";
import { useStudy } from "../state/StudyProvider";

export function OriginSearch() {
  const { study, update } = useStudy();
  const origin = mapOrigin(study.draft);
  const [text, setText] = useState("");
  const [query, search] = useState("");
  const { data, isFetching, isError, refetch, fetchStatus } = useQuery({
    queryKey: ["drone-map-city", query],
    queryFn: ({ signal }) => findPlaces(query, signal),
    enabled: query.length >= 2,
    staleTime: 86400000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const submit = () => {
    if (text.trim().length < 2) return;
    if (text.trim() === query) void refetch();
    else search(text.trim());
  };
  const choose = (place: Place) => {
    update((current) => ({
      ...current,
      draft: writeChoices(current.draft, { mapOrigin: JSON.stringify(place) }),
    }));
    setText("");
    search("");
  };
  return (
    <div className="px-[18px] py-2">
      <label htmlFor="origin-city" className="text-copy">
        Map start point
      </label>
      <div className="my-2 flex gap-2">
        <input
          id="origin-city"
          type="search"
          autoComplete="off"
          placeholder={[origin.name, origin.country].filter(Boolean).join(", ")}
          value={text}
          className="min-w-0 flex-1 rounded-md bg-studio-fill px-2.5 py-1.5 text-ink outline-none placeholder:text-ink focus:ring-2 focus:ring-ink"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape") {
              setText("");
              search("");
            }
          }}
          onChange={(e) => {
            setText(e.target.value);
            search("");
          }}
        />
        <button
          type="button"
          className="rounded-md bg-ink px-3 py-1.5 font-medium text-white disabled:opacity-50"
          disabled={text.trim().length < 2 || isFetching}
          onClick={submit}
        >
          Search
        </button>
      </div>
      <div aria-live="polite">
        {query && isFetching && "Searching…"}
        {query &&
          (isError || fetchStatus === "paused") &&
          "City search is offline. Your current start point is unchanged."}
        {query &&
          !isFetching &&
          data?.length === 0 &&
          "No matches. Try a different spelling."}
        {query &&
          data?.map((place) => (
            <button
              type="button"
              className="block w-full border-t border-rule-soft py-2 text-left hover:text-accent-dark"
              key={place.latitude + "," + place.longitude + place.name}
              onClick={() => choose(place)}
            >
              <strong>{place.name}</strong> ·{" "}
              {[place.admin1, place.country].filter(Boolean).join(", ")}
            </button>
          ))}
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-small text-ink-muted">
        <a
          href="https://open-meteo.com/en/docs/geocoding-api"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          GeoNames via Open-Meteo
        </a>
        {origin.name !== NAIROBI.name && (
          <button
            type="button"
            className="underline"
            onClick={() => choose(NAIROBI)}
          >
            Reset to Nairobi
          </button>
        )}
      </div>
    </div>
  );
}
