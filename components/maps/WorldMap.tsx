"use client";

import { useEffect, useMemo, useState } from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  CircleMarker,
  useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

import MapResizeFix from "@/components/map/MapResizeFix";
import { markerIcon } from "@/components/maps/markerIcon";

import type { PlaceWithFreshness } from "@/lib/types";

interface BoundsLike {
  contains: (point: [number, number]) => boolean;
}

export interface MePoint {
  latitude: number;
  longitude: number;
}

/*
 * The map wraps east and west, and stops at the poles.
 *
 * `worldCopyJump` picks up the world on the other side of the date
 * line, which is what makes a drag west from Tokyo keep going instead
 * of hitting a wall. Nothing bounds longitude now, and nothing needs
 * to — Leaflet repeats the world indefinitely that way.
 *
 * LATITUDE IS SEALED BY A FLOOR AND A CEILING, not by latitude
 * clamping. `maxBounds` was tried and removed: it bounds the view in
 * all four directions, so it killed the wrap-around it sat beside.
 * The pair below does only the vertical half.
 *
 * 76 north and 56 south, rather than the full 90: Leaflet's own
 * vertical clamp allows 90, and at that latitude the Mercator
 * projection stretches the world so far that a single tile fills the
 * screen and there is nothing left to read. 76 puts Svalbard and
 * northern Greenland inside the frame — the northernmost settlement
 * on earth is at 78 — and 56 puts Cape Horn just inside the south,
 * which is where the last inhabited land ends.
 *
 * The cost, stated plainly: five degrees of empty Arctic and
 * Antarctic are now unreachable, and nothing is on them.
 */
const NORTH_LIMIT = 76;
const SOUTH_LIMIT = -56;

/*
 * The one that actually holds the line.
 *
 * `maxBounds` is unset — it would re-break the east-west wrap — so
 * the ceiling is enforced on every move instead: read the centre, and
 * push it back if it has crossed either limit. `move` rather than
 * `moveend`, because a drag has to be corrected while the finger is
 * still moving, or the map visibly jumps at the end of the gesture.
 *
 * The call is guarded by a comparison before it happens. Setting the
 * centre fires `move` again — unguarded, that is what turns a clamp
 * into a loop and a frozen tab.
 */
function ClampLatitude() {
  const map = useMap();

  useEffect(() => {
    function hold() {
      const centre = map.getCenter();

      if (centre.lat > NORTH_LIMIT) {
        map.setView([NORTH_LIMIT, centre.lng], map.getZoom(), {
          animate: false,
        });
        return;
      }

      if (centre.lat < SOUTH_LIMIT) {
        map.setView([SOUTH_LIMIT, centre.lng], map.getZoom(), {
          animate: false,
        });
      }
    }

    hold();

    map.on("move", hold);

    return () => {
      map.off("move", hold);
    };
  }, [map]);

  return null;
}

/*
 * How tall the place card is on a phone, in pixels. The map needs the
 * same number to lift its controls clear of the card — a CSS class
 * cannot be read back from here.
 */
const PHONE_DRAWER_PX = 300;

/*
 * Anything that calls useMap() has to be a CHILD of MapContainer.
 * React-Leaflet provides the map through context, and context only
 * flows downwards — a sibling of the container never sees it.
 *
 * That is not a style note. Rendering a control that calls useMap()
 * anywhere else throws "No context provided", which takes the whole
 * page to the error boundary. ZoomBar is therefore mounted ONCE,
 * inside the map, and nowhere else.
 */

function MapState({
  onZoom,
  onBounds,
}: {
  onZoom: (z: number) => void;
  onBounds: (b: BoundsLike) => void;
}) {
  const map = useMap();

  useEffect(() => {
    function update() {
      onZoom(map.getZoom());
      onBounds(map.getBounds());
    }

    update();

    map.on("zoomend", update);
    map.on("moveend", update);

    return () => {
      map.off("zoomend", update);
      map.off("moveend", update);
    };
  }, [map, onZoom, onBounds]);

  return null;
}

/*
 * The zoom bar: one horizontal rail, minus on the left, plus on the
 * right, bottom-left by absolute positioning.
 *
 * The end stops are disabled rather than silently inert: a button that
 * looks pressable when it is not is a small lie.
 */
function ZoomBar({
  breakpoint,
}: {
  breakpoint: "phone" | "desktop";
}) {
  const map = useMap();

  const visible = breakpoint === "phone" ? "md:hidden" : "hidden md:flex";

  const [zoom, setZoom] = useState(map.getZoom());
  const [min, setMin] = useState(map.getMinZoom());
  const [max, setMax] = useState(map.getMaxZoom());

  useEffect(() => {
    function update() {
      setZoom(map.getZoom());
      setMin(map.getMinZoom());
      setMax(map.getMaxZoom());
    }

    update();

    map.on("zoomend", update);

    return () => {
      map.off("zoomend", update);
    };
  }, [map]);

  return (
    <div
      className={`${visible} absolute bottom-3 left-3 z-[500] flex-row items-center overflow-hidden rounded-xl bg-white/95 shadow-lg backdrop-blur`}
    >
      <button
        type="button"
        onClick={() => map.zoomOut()}
        disabled={zoom <= min}
        aria-label="Zoom out"
        className="flex h-10 w-12 items-center justify-center text-xl font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
      >
        −
      </button>

      {/* A hairline, not a gap: two buttons that touch read as one
          control, which is what they are. */}
      <span className="h-6 w-px bg-slate-200" aria-hidden />

      <button
        type="button"
        onClick={() => map.zoomIn()}
        disabled={zoom >= max}
        aria-label="Zoom in"
        className="flex h-10 w-12 items-center justify-center text-xl font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

/*
 * NOTHING MOVES THE MAP WHEN A PLACE IS PICKED.
 *
 * There used to be two travellers here: FlyToSelected, which panned to
 * the chosen pin, and NudgeForDrawer, which lifted the view by half the
 * drawer's height so the pin was not hidden under the card.
 *
 * Both did more harm than good. panBy moves the whole view, so every
 * other pin left the frame — and worse, the pan fires `moveend`, which
 * makes MapState recompute the bounds, which re-filters the visible
 * list WHILE the animation is still running. On a phone the pins
 * appeared to blink out and come back.
 *
 * A tap on a pin means "tell me about this one", not "take me there".
 * The map stays exactly where it was. Pressing Directions opens the
 * navigation app, which is the place for moving the view.
 */

function FlyToMe({
  target,
  request,
}: {
  target: MePoint | null;
  request: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!target) return;

    map.flyTo([target.latitude, target.longitude], 14, { animate: true });
  }, [map, target, request]);

  return null;
}

/*
 * The map. Two MapContainers, one per breakpoint: React cannot mount
 * the same element in two places, so a shared instance would
 * initialise inside whichever one was hidden — Leaflet renders into a
 * 0px box and the visible map stays grey.
 *
 * `breakpoint` decides which controls belong to this instance. Without
 * it both copies render their own button and badge, and both are in
 * the DOM at once — which is why "Where am I?" appeared twice.
 */

function TheMap({
  places,
  visible,
  me,
  request,
  locating,
  breakpoint,
  onSelect,
  onWhereAmI,
  panelOpen,
  drawerPx,
  onZoom,
  onBounds,
}: {
  places: PlaceWithFreshness[];
  visible: PlaceWithFreshness[];
  me: MePoint | null;
  request: number;
  locating: boolean;
  breakpoint: "phone" | "desktop";
  onSelect: (id: string) => void;
  onWhereAmI: () => void;
  panelOpen: boolean;
  drawerPx: number;
  onZoom: (z: number) => void;
  onBounds: (b: BoundsLike) => void;
}) {
  /* Each copy hides its controls at the breakpoint where its twin is
     shown, so only one set is ever on screen. */
  const ownBreakpoint = breakpoint === "phone" ? "md:hidden" : "hidden md:flex";

  /* The controls lift clear of the card while it is open, so the
     button is never buried under it. */
  const lift = drawerPx > 0 ? { bottom: drawerPx + 12 } : undefined;

  return (
    /* The wrapper is relative so the overlays can sit over the map
       without being invalid children of MapContainer. */
    <div className="relative h-full w-full">
      {/*
       * ZOOM 17, AND WHY IT IS NOT 18 ANY MORE.
       *
       * The map used to stop at 18, which OpenStreetMap does not
       * serve everywhere — past its deepest level for the area, the
       * server answers empty tiles, Leaflet paints nothing, and what
       * is left on screen is the container's own grey. The pin tool
       * was reported for the same grey at 19.
       *
       * 17 is the level OSM carries essentially worldwide, so the
       * floor is real at every coordinate instead of depending on
       * which city is in view.
       *
       * BEFORE RAISING IT BACK: the number here and the number on the
       * TileLayer have to agree with what the source actually serves,
       * or the grey returns. Raising both past OSM's floor is a
       * change of provider, not a change of number.
       */}
      <MapContainer
        center={[20, 0]}
        zoom={2}
        minZoom={2}
        maxZoom={17}
        /* Leaflet's own control is a tall rounded bar down the left
           edge. Replaced by the horizontal bar below. */
        zoomControl={false}
        worldCopyJump
        style={{ height: "100%", width: "100%" }}
      >
        <ClampLatitude />
        <MapState onZoom={onZoom} onBounds={onBounds} />
        <MapResizeFix trigger={panelOpen} />

        {/*
         * Only the viewer's own position moves the map, and only when
         * they press "Where am I?" — never a place selection.
         */}
        <FlyToMe target={me} request={request} />

        {/* The zoom bar calls into the map, so it lives HERE and only
            here. A copy outside MapContainer has no Leaflet context
            and throws. */}
        <ZoomBar breakpoint={breakpoint} />

        {/*
         * maxZoom on the layer as well as the container. Without it
         * Leaflet keeps requesting tiles at the container's ceiling
         * even if the source stops lower, which is the same grey by a
         * different route.
         */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={17}
        />

        {visible.map((place) => (
          <Marker
            key={place.id}
            position={[place.latitude, place.longitude]}
            icon={markerIcon(place)}
            eventHandlers={{ click: () => onSelect(place.id) }}
          />
        ))}

        {/* Where you are, exactly: a dot with a soft ring around it, the
            way every map app draws it. */}
        {me && (
          <>
            <CircleMarker
              center={[me.latitude, me.longitude]}
              radius={22}
              pathOptions={{
                color: "#0ea5e9",
                weight: 1,
                opacity: 0.35,
                fillColor: "#0ea5e9",
                fillOpacity: 0.15,
              }}
            />

            <CircleMarker
              center={[me.latitude, me.longitude]}
              radius={7}
              pathOptions={{
                color: "#ffffff",
                weight: 3,
                fillColor: "#0ea5e9",
                fillOpacity: 1,
              }}
            />
          </>
        )}
      </MapContainer>

      {/*
        The map's own controls, lifted clear of the card.

        z-[500] is deliberate: globals.css pins Leaflet's panes at
        400 with !important, so anything below that is drawn under
        the tiles and disappears.
      */}
      <button
        type="button"
        onClick={onWhereAmI}
        disabled={locating}
        aria-label="Zoom to where I am"
        style={ownBreakpoint === "md:hidden" ? lift : undefined}
        className={`${ownBreakpoint} absolute right-3 z-[500] min-h-10 items-center gap-2 rounded-xl bg-white/95 px-3 text-sm font-semibold text-slate-700 shadow-lg backdrop-blur transition-all hover:bg-white disabled:opacity-70 ${
          drawerPx > 0 ? "" : "bottom-3"
        }`}
      >
        <span className="text-base">{locating ? "⏳" : "📍"}</span>
        <span className="hidden sm:inline">
          {locating ? "Locating…" : "Where am I?"}
        </span>
      </button>

      {/* How many pins are drawn — only when something is hidden. */}
      {visible.length < places.length && (
        <div
          style={ownBreakpoint === "md:hidden" ? lift : undefined}
          className={`${ownBreakpoint} pointer-events-none absolute right-3 z-[500] rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-600 shadow ${
            drawerPx > 0 ? "" : "bottom-16"
          }`}
        >
          {visible.length} of {places.length} pins · zoom in
        </div>
      )}

      {me && (
        <div
          className={`${ownBreakpoint} pointer-events-none absolute right-3 top-3 z-[500] rounded-lg bg-sky-600/95 px-3 py-1.5 text-xs font-semibold text-white shadow`}
        >
          📍 you are here
        </div>
      )}
    </div>
  );
}

export default function WorldMap({
  places,
  selectedId,
  me,
  request = 0,
  locating = false,
  onWhereAmI,
  onSelect,
  panel,
}: {
  places: PlaceWithFreshness[];
  selectedId: string | null;
  me?: MePoint | null;
  request?: number;
  locating?: boolean;
  onWhereAmI?: () => void;
  onSelect: (id: string | null) => void;
  panel?: React.ReactNode;
}) {
  const [zoom, setZoom] = useState(2);
  const [bounds, setBounds] = useState<BoundsLike | null>(null);

  const panelOpen = Boolean(panel);

  const visible = useMemo(() => {
    const max = zoom <= 2 ? 200 : zoom === 3 ? 400 : zoom === 4 ? 800 : Infinity;

    const inBounds = bounds
      ? places.filter((p) => bounds.contains([p.latitude, p.longitude]))
      : places;

    return inBounds.slice(0, max);
  }, [places, zoom, bounds]);

  /* Without a handler the button would do nothing, which is worse than
     not being there. */
  const whereAmI = onWhereAmI ?? (() => {});

  return (
    <>
      {/*
       * ---------- phone: the map, with the card as a short drawer ----------
       *
       * The card first sat ABOVE the map in normal flow, 60vh of it,
       * with the map capped at 58vh — 118% of the screen, so opening a
       * place pushed the map off the bottom and every other pin seemed
       * to vanish. It is an overlay of a third of the screen now, over
       * a map that keeps its full height.
       */}

      <div className="md:hidden">
        <div
          className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          style={{ height: "min(72vh, 640px)" }}
        >
          <TheMap
            places={places}
            visible={visible}
            me={me ?? null}
            request={request}
            locating={locating}
            breakpoint="phone"
            onSelect={onSelect}
            onWhereAmI={whereAmI}
            panelOpen={panelOpen}
            drawerPx={panelOpen ? PHONE_DRAWER_PX : 0}
            onZoom={setZoom}
            onBounds={setBounds}
          />

          {/*
           * The card. z-[600] puts it above the map's own controls
           * (z-[500]) and above Leaflet's panes (400).
           */}
          {panelOpen && (
            <div
              className="absolute inset-x-0 bottom-0 z-[600] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-slate-200 bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.12)]"
              style={{ height: PHONE_DRAWER_PX }}
            >
              {panel}
            </div>
          )}
        </div>
      </div>

      {/* ---------- desktop: panel beside the map ---------- */}

      <div
        className="relative hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:flex"
        style={{ height: "min(68vh, 620px)" }}
      >
        {panelOpen && (
          <aside className="relative z-10 h-full w-[360px] shrink-0 overflow-y-auto border-r border-slate-200 bg-white">
            {panel}
          </aside>
        )}

        <div className="relative h-full flex-1">
          <TheMap
            places={places}
            visible={visible}
            me={me ?? null}
            request={request}
            locating={locating}
            breakpoint="desktop"
            onSelect={onSelect}
            onWhereAmI={whereAmI}
            panelOpen={panelOpen}
            drawerPx={0}
            onZoom={setZoom}
            onBounds={setBounds}
          />
        </div>
      </div>
    </>
  );
}
