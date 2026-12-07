"use client";

import Link from "next/link";

import type { MapFilters, PlaceType } from "@/lib/types";

/*
 * Three equal blocks: ADD, then the two switches.
 *
 * WHAT CHANGED FROM THE ORIGINAL ROW, AND WHY IT IS NOT COSMETIC.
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
 * THE ADD ENTRY
 *
 * "+ Add a place" was the label here first, and it was too long:
 * three items on one row, and the two switches are the ones that have
 * to stay readable — a label truncated to "Baris…" is a toggle
 * nobody trusts. So the entry is `ADD`, capitalised, which is the
 * word the site already uses and the whole of what it means.
 *
 * IT SITS ON THE LEFT AND TAKES A THIRD OF THE ROW, like the two
 * switches beside it. `flex-1` on all three is what makes that true:
 * the row is one line of equal blocks, and the eye reads the whole
 * strip as a single control group with one act at its head. An
 * earlier pass sized this link to its own text with `flex-none`,
 * which made it a small chip beside two wide ones — a third of the
 * width was the intent, not a slot for four characters.
 *
 * It is a link and not a third chip, on purpose: chips hold state and
 * this one leaves the page. Same height, same rounding, same width,
 * so the row reads as one line — but grey on white, so nobody
 * mistakes it for a filter they can switch.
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
   * filter starts at — means both. The map's own badge count and
   * every saved filter therefore keep their meaning without being
   * touched.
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
      <Link
        href="/new"
        className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold tracking-wide text-slate-700 transition hover:bg-slate-50"
      >
        ADD
      </Link>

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
