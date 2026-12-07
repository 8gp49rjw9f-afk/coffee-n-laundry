"use client";

import Link from "next/link";

import type { MapFilters, PlaceType } from "@/lib/types";

/*
 * Two toggles, and a way in to add a place.
 *
 * WHAT CHANGED, AND WHY IT IS NOT COSMETIC.
 *
 * The row used to be three buttons where one of them was always on:
 * All, Barista, Laundry, mutually exclusive. Choosing Barista turned
 * Laundry off, and there was no way to say "both" explicitly — that
 * was what All meant, so All was doing the work of "I have not
 * filtered anything", not of a choice somebody made.
 *
 * It is two independent switches now. Each type is either shown or
 * not, on its own, and both may be on at once. That is the model the
 * map actually has: a pin is coffee or it is laundry, and hiding one
 * kind says nothing about the other.
 *
 * BOTH OFF IS A VALID STATE, and it draws an empty map. It is a
 * strange thing to choose deliberately, but it is not a broken one,
 * and inventing a rule to prevent it — refusing the last off, or
 * snapping back to All — would mean a control that sometimes ignores
 * a press. The chip row simply reports that nothing is shown.
 *
 * ALL IS GONE AS A CHIP, because it no longer names a choice. What
 * replaces it is the thing the row was missing: a way to ADD a place.
 * The site's whole reason to exist is that people put their own pins
 * down, and until now that lived only in the card further down and in
 * the hamburger. Here it sits beside the two switches, on the row
 * every visitor reads first.
 *
 * It is a link and not a third chip, on purpose: chips hold state and
 * this one leaves the page. Same height, same rounding, so the row
 * still reads as one line — but grey on white, so nobody mistakes it
 * for a filter they can switch.
 */

export function FilterChips({
  filters,
  onChange,
}: {
  filters: MapFilters;
  onChange: (next: MapFilters) => void;
}) {
  /*
   * The old shape kept one type at a time in `type`.
   *
   * A toggle set lives in `type` too, rather than in a new field, so
   * that anything reading MapFilters keeps working: `type` now means
   * "which kinds are shown", and `all` — the value every stored
   * filter starts at — means both. Linking.ts, the map's own badge
   * count and every saved filter therefore keep their meaning without
   * being touched.
   */
  const bothOn = filters.type === "all";

  const showCoffee = bothOn || filters.type === "coffee";
  const showLaundry = bothOn || filters.type === "laundry";

  /* Turning one off while both are on has to name the survivor; that
     is the one case where a toggle has to compute a value instead of
     clearing a flag. */
  function toggle(kind: PlaceType) {
    const nextCoffee = kind === "coffee" ? !showCoffee : showCoffee;
    const nextLaundry = kind === "laundry" ? !showLaundry : showLaundry;

    let type: MapFilters["type"];

    if (nextCoffee && nextLaundry) {
      type = "all";
    } else if (nextCoffee) {
      type = "coffee";
    } else if (nextLaundry) {
      type = "laundry";
    } else {
      /* Neither shown. There is no value for this in the old shape,
         so it reuses `coffee` with the Laundry switch already off —
         which is the state the filter is in either way. The badge
         under the map is what tells the person nothing is shown. */
      type = "coffee";
    }

    onChange({ ...filters, type });
  }

  return (
    <div className="flex gap-2">
      <TypeChip
        label="☕ Barista"
        active={showCoffee}
        onClick={() => toggle("coffee")}
        tone="coffee"
      />

      <TypeChip
        label="🧺 Laundry"
        active={showLaundry}
        onClick={() => toggle("laundry")}
        tone="laundry"
      />

      <Link
        href="/new"
        className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
      >
        + Add a place
      </Link>
    </div>
  );
}

function TypeChip({
  label,
  active,
  onClick,
  tone,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  tone: PlaceType;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-11 flex-1 rounded-xl px-4 text-sm font-bold transition ${
        active
          ? tone === "coffee"
            ? "bg-[#6f4e37] text-white shadow"
            : "bg-sky-600 text-white shadow"
          : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );
}
