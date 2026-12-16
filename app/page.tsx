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
 * prices and payment methods, and the two buttons. The heading and the
 * paragraph were saying what the map already shows by existing, on a
 * page whose first screen is the map itself. Removed whole rather than
 * trimmed, because half a pitch is still a pitch.
 *
 * The two buttons moved down to the Just added card, which is now the
 * last thing on the page and the natural place for them: somebody who
 * has just read five places other people added is the person most
 * likely to press Add.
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
       * JUST ADDED — a white card now, like the two above it, and the
       * last block on the page.
       *
       * It spent one commit as bare text at the foot of the page, kept
       * deliberately plain so it would not read as a feature. It is in
       * a `Card` now because the page has a shape — white blocks on a
       * grey field — and a lone paragraph of loose lines at the bottom
       * broke it. Consistency won: this is the same container as
       * everything around it.
       *
       * The rows are laid out with space between the two halves rather
       * than run together in one sentence. Left is the place — glyph,
       * name — and right is where that pin is. The eye scans the left
       * column for names and the right for places, which is what a
       * list of five is for; a single middot chain makes both read
       * slower.
       *
       * Each row is a full-width link with a hover, so the target is
       * the whole line and not just the name — the strip exists to be
       * a way into a place, and a small target works against that.
       *
       * THE COUNTRY IS THE CITY IF THERE IS ONE. `city` is more
       * specific and more useful — "Bangkok" tells somebody more than
       * "Thailand" — and `country` is the fallback for a place that
       * was pinned without one.
       *
       * A DELETED ACCOUNT PRINTS NO NAME and the row stays: the place
       * is still on the map, and removing the line would quietly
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
                const where = row.city ?? row.country ?? "—";
                const who = names[row.created_by ?? ""] ?? null;

                return (
                  <li key={row.id}>
                    <Link
                      href={`/place/${row.id}`}
                      className="flex items-center gap-3 py-2.5 transition hover:text-slate-900"
                    >
                      <span className="text-xl">
                        {row.place_type === "coffee" ? "☕" : "🧺"}
                      </span>

                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">
                        {row.name}
                      </span>

                      <span className="shrink-0 text-xs text-slate-500">
                        {where}
                        {who && (
                          <span className="text-slate-400"> · {who}</span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* The two ways forward, at the end of the card. */}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/new"
                className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-5 font-semibold text-white transition hover:bg-slate-800"
              >
                + Add a place
              </Link>

              <Link
                href="/about"
                className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                How it works
              </Link>
            </div>
          </Card>
        </section>
      )}
    </main>
  );
}
