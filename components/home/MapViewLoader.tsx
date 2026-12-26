"use client";

import dynamic from "next/dynamic";

import type { PlaceWithFreshness } from "@/lib/types";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

/*
 * Three more props than before: where the map opens. They come from
 * `site_settings` and are threaded through to WorldMap, which is the
 * only place that can hand them to Leaflet.
 *
 * `ssr: false` is what makes this safe. The map is created in the
 * browser, so the centre is never computed twice and there is no
 * server/client disagreement to hydrate around.
 */
export default function MapViewLoader({
  places,
  bucketUrl,
  today,
  defaultLat,
  defaultLng,
  defaultZoom,
  showFilters = true,
}: {
  places: PlaceWithFreshness[];
  bucketUrl: string;
  today: number;
  defaultLat: number;
  defaultLng: number;
  defaultZoom: number;
  showFilters?: boolean;
}) {
  return (
    <MapView
      places={places}
      bucketUrl={bucketUrl}
      today={today}
      defaultLat={defaultLat}
      defaultLng={defaultLng}
      defaultZoom={defaultZoom}
      showFilters={showFilters}
    />
  );
}
