import Link from "next/link";

import MapViewLoader from "@/components/home/MapViewLoader";
import { Card } from "@/components/ui";

import {
  getPlacesForMap,
  getGlobalCounts,
  getRecentPlaces,
  displayNamesFor,
} from "@/lib/database/places";
import { getSettings } from "@/lib/services/settings";

/*
 * The map is the heart of the app, so it is the first thing on the
 * page. Stats and the explanation sit under it.
 *
 * `today` is read on the server and handed to the map, so the
 * "verified N days ago" line is identical on the server and in the
 * browser — computing it with Date.now() on both sides is what breaks
 * hydration.
 *
 * THE PITCH CARD IS GONE. It carried a heading — "Everything here
 * comes from people who were actually there" — a paragraph about real
 * prices and payment methods, and the two buttons. The heading said
 * what the map already shows by existing, on a page whose first
 * screen is the map itself.
 *
 * THE BUTTONS ARE GONE TOO, and that is the final shape of this page:
 * nothing below the map asks for anything. The way in to adding a
 * place is the dark `+ ADD` at the head of the chip row, which sits
 * against the map where somebody has just seen that a pin is missing
 * — not a pair of buttons at the foot of the page, after the reader
 * has scrolled past everything. "How it works" is unchanged in the
 * hamburger for anyone who goes looking.
 *
 * THE THREE MAP SETTINGS TRAVEL FROM HERE — see the note in
 * components/maps/WorldMap.tsx. `settings` was already read on this
 * page for the tagline, so they cost no extra query.
 */

export default async function HomePage() {
  const [{ places, bucketUrl }, counts, settings, recent] = await Promise.all([
    getPlacesForMap(),
    getGlobalCounts(),
    getSettings(),
    getRecentPlaces(5),
  ]);

  /*
   * The names, in one read rather than five. The strip needs a
   * username per pin, and `getRecentPlaces` deliberately returns the
   * creator as an id — a join on `places` would drop a row whose
   * account was deleted, and this keeps every pin in the list.
   */
  const names = await displayNamesFor(
    recent.map((row) => row.created_by ?? "")
  );

  const today = Date.now();

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-8">
      <section className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          Where&apos;s the good coffee? Where do I do laundry?
        </h1>

        <p className="mt-1 text-sm text-slate-600 sm:text-base">
          {settings.tagline}
        </p>
      </section>

      <MapViewLoader
        places={places}
        bucketUrl={bucketUrl}
        today={today}
        defaultLat={settings.map_default_lat}
        defaultLng={settings.map_default_lng}
        defaultZoom={settings.map_default_zoom}
        showFilters
      />

      {/*
       * Three figures, in one row on a phone as well as a laptop.
       *
       * The grid was two columns because there were two numbers. The
       * row now carries three, and it stays `grid-cols-3` at every
       * width rather than wrapping to a second line: the three are
       * read as one sentence — what is on the map, and who put it
       * there — and a number alone on its own row would read as a
       * footnote to the other two.
       *
       * `padding="sm"` and the smaller rounding keep each card
       * narrow enough that three fit side by side on the smallest
       * phone width without the label wrapping under its own number.
       */}
      <section className="mt-6 grid grid-cols-3 gap-3">
        <Card padding="sm" className="text-center">
          <p className="text-3xl font-bold text-slate-900">{counts.coffee}</p>
          <p className="mt-1 text-sm text-slate-500">☕ coffee spots</p>
        </Card>

        <Card padding="sm" className="text-center">
          <p className="text-3xl font-bold text-slate-900">{counts.laundry}</p>
          <p className="mt-1 text-sm text-slate-500">🧺 laundromats</p>
        </Card>

        {/* The person glyph matches the one on a place page, where
            the line above the address reads “👤 @name”. Same glyph,
            same meaning: a person, counted. */}
        <Card padding="sm" className="text-center">
          <p className="text-3xl font-bold text-slate-900">{counts.users}</p>
          <p className="mt-1 text-sm text-slate-500">👤 users</p>
        </Card>
      </section>

      {/*
       * JUST ADDED — the last block on the page, and now the only
       * thing below the map besides the counts.
       *
       * TWO COLUMNS, read across: the place on the left, the person on
       * the right. An earlier pass ran everything into one line with
       * separators and a city tucked in beside the name; the name and
       * the place it sits in were competing for the same glance.
       *
       * The city is in brackets, right after the name, because that is
       * what it is — a qualifier on the place, not a separate fact.
       * "Narrative (Singapore)" reads as one thing; the two-column
       * version that put it on the far right did not.
       *
       * AND IT IS THE CITY, not the country, in the brackets: Bangkok
       * says more to somebody than Thailand does. `country` is the
       * fallback for a pin that was dropped without a city.
       *
       * The whole row is the link, so the target is the line and not
       * the name alone — the card exists to be a way into a place.
       *
       * A DELETED ACCOUNT PRINTS `added by —` and the row stays: the
       * place is still on the map, and dropping the line would quietly
       * rewrite what happened.
       *
       * WHEN THERE IS NOTHING TO SHOW the card does not render at all
       * — no "nothing yet" sentence, and no empty container.
       */}
      {recent.length > 0 && (
        <section className="mt-4 pb-8">
          <Card>
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Just added
            </h2>

            <ul className="mt-3 divide-y divide-slate-100">
              {recent.map((row) => {
                const where = row.city ?? row.country ?? null;
                const who = names[row.created_by ?? ""] ?? null;

                return (
                  <li key={row.id}>
                    <Link
                      href={`/place/${row.id}`}
                      className="flex items-center gap-3 py-2.5 transition hover:text-slate-900"
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">
                        {row.name}
                        {where && (
                          <span className="font-normal text-slate-500">
                            {" ("}
                            {where}
                            {")"}
                          </span>
                        )}
                      </span>

                      <span className="shrink-0 text-xs text-slate-400">
                        added by {who ?? "—"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}
    </main>
  );
}
