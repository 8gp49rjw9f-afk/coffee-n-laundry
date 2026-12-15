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

      <section className="mt-4">
        <Card>
          <h2 className="text-base font-bold text-slate-900">
            Everything here comes from people who were actually there.
          </h2>

          <p className="mt-2 text-sm text-slate-600">
            Real prices with a currency. Which payments are accepted. Whether
            the detergent is included. When someone last checked.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/new"
              className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-5 font-semibold text-white hover:bg-slate-800"
            >
              + Add a place
            </Link>

            <Link
              href="/about"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 font-semibold text-slate-800 hover:bg-slate-50"
            >
              How it works
            </Link>
          </div>
        </Card>
      </section>

      {/*
       * JUST ADDED — five lines, at the very foot of the page.
       *
       * Deliberately the quietest thing here. No card, no heading, no
       * border: it is a list of who put what where, and dressing it in
       * a panel would make it look like a feature. It is not one — it
       * is evidence that other people are using the map.
       *
       * ONE LINE PER PIN, in the shape the site already uses for
       * place-of-origin: country, then the name, then who added it.
       * The country comes from `country`, with `country_code` beside
       * it — the strip is read in a glance, and "Singapore" takes
       * more room than the fact deserves.
       *
       * THE GLYPH IS THE TYPE, not decoration: it is the same ☕ and 🧺
       * as the map's pins, so the line can be read without reading the
       * words. The name links to the place, which is the whole point
       * of the strip — it is a way in, not a scoreboard.
       *
       * A DELETED ACCOUNT PRINTS `added` WITH NO NAME, and the row
       * stays. Dropping the line would quietly rewrite history: the
       * place is still on the map, and whoever added it is not the
       * part that matters here.
       *
       * WHEN THERE IS NOTHING TO SHOW the block does not render at all
       * — no "nothing yet" sentence. An empty state here would be a
       * heading over an absence, on a page that already says what it
       * is.
       */}
      {recent.length > 0 && (
        <section className="mt-8 pb-4">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-400">
            Just added
          </h2>

          <ul className="mt-2 space-y-1">
            {recent.map((row) => {
              const where = row.country ?? row.city ?? "—";
              const who = names[row.created_by ?? ""] ?? null;

              return (
                <li key={row.id} className="text-sm text-slate-500">
                  <span className="text-slate-400">{where}</span>
                  {" · "}
                  <Link
                    href={`/place/${row.id}`}
                    className="font-semibold text-slate-700 underline-offset-2 hover:text-slate-900 hover:underline"
                  >
                    {row.place_type === "coffee" ? "☕" : "🧺"} {row.name}
                  </Link>
                  {" · "}
                  <span className="text-slate-400">
                    {who ? `by ${who}` : "added"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
