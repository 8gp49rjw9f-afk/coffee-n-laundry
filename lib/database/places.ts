import { createClient } from "@/lib/supabase/server";

import type {
  Place,
  PlaceWithFreshness,
  PlacePhoto,
  PlaceType,
  Price,
  CoffeeDetails,
  LaundryDetails,
} from "@/lib/types";

/* ====================================================== */
/* READ QUERIES — all reads use the server client so RLS   */
/* applies, and none of them leak the service key.         */
/* ====================================================== */

const PHOTO_BUCKET = "place-photos";

/*
 * Who did something, named as a person rather than a UUID.
 *
 * `places.created_by` holds an id, which means nothing to somebody
 * reading the page. The username is what they can recognise, search
 * for, and say out loud — and it is public, so this is safe to show.
 *
 * The email is deliberately not the fallback: an address printed
 * under a place name is a leak. An account with no name yet reads as
 * "someone", which is honest and does no harm.
 */
export async function displayNameFor(userId: string): Promise<string> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();

  return data?.username ?? "someone";
}

export interface MapPlaces {
  places: PlaceWithFreshness[];
  bucketUrl: string;
}

export async function getPlacesForMap(): Promise<MapPlaces> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("places_with_freshness")
    .select("*")
    .neq("status", "closed")
    .order("last_verified_at", { ascending: false });

  if (error) throw error;

  const { data: publicUrl } = supabase.storage
    .from(PHOTO_BUCKET)
    .getPublicUrl("");

  return {
    places: (data ?? []) as PlaceWithFreshness[],
    bucketUrl: publicUrl.publicUrl.replace(/\/$/, ""),
  };
}

export interface FieldCheckRow {
  field_key: string;
  verified_at: string;
  value_snapshot: string | null;
  verified_by_name: string;
}

export interface PriceHistoryRow {
  field_key: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export interface CommentRow {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

/*
 * How many comments one page shows.
 *
 * Twenty rather than all of them: a place that collects a hundred is
 * rare, and a page that grows without limit is slow to open on a
 * phone. Nothing says "and more" underneath, deliberately — the
 * header counts what is rendered, so it never claims a total it is
 * not showing. If the list ever needs to go past twenty, this is the
 * one number to change.
 */
const COMMENTS_PER_PAGE = 20;

export async function getPlace(id: string): Promise<
  | (PlaceWithFreshness & {
      prices: Price[];
      coffee: CoffeeDetails | null;
      laundry: LaundryDetails | null;
      photos: PlacePhoto[];
      photo_bucket_url: string;
      comments: CommentRow[];
      field_checks: FieldCheckRow[];
      creator_name: string | null;
    })
  | null
> {
  const supabase = await createClient();

  const { data: place, error } = await supabase
    .from("places_with_freshness")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !place) return null;

  /*
   * Six reads, in parallel. Five of them were already here; the one
   * that changed is the FOURTH — `place_updates` became
   * `place_comments`.
   *
   * `place_updates` is still written by every field change, and
   * getPriceHistory below still reads it for the "was 6$" line. What
   * went away is the panel that listed those rows on the page, so
   * the read that fed it goes with it — five rows fetched on every
   * page load to render nothing would be the worst of both.
   */
  const [coffee, laundry, prices, comments, checks, photos] =
    await Promise.all([
      supabase
        .from("place_coffee_details")
        .select("*")
        .eq("place_id", id)
        .maybeSingle(),

      supabase
        .from("place_laundry_details")
        .select("*")
        .eq("place_id", id)
        .maybeSingle(),

      supabase
        .from("place_prices")
        .select("*")
        .eq("place_id", id)
        .order("kind"),

      /*
       * OLDEST FIRST — and that is a change.
       *
       * The list used to run newest-first, which is the right order
       * for a conversation and the wrong one for this page. The first
       * comment on a place is now written by the person who ADDED it:
       * whatever they typed into "Add some comments" during creation
       * is inserted as the first row, under their own name.
       *
       * With newest-first that opening note sat at the bottom of the
       * list — the one remark that explains the place, buried under
       * every remark that came after. Oldest-first puts the author's
       * own word at the top, where a reader meets it before the rest,
       * and the newer comments stack underneath in the order they
       * arrived.
       *
       * The trade is deliberate: on a heavily commented place, the
       * newest remark is now the lowest one. That is acceptable here
       * because the top of this list is not "what happened last" — it
       * is "what this place is", written by whoever put it on the map.
       */
      supabase
        .from("place_comments")
        .select("id, author_name, body, created_at")
        .eq("place_id", id)
        .order("created_at", { ascending: true })
        .limit(COMMENTS_PER_PAGE),

      /* One row per field: who last verified it, and when. */
      supabase.from("place_latest_checks").select("*").eq("place_id", id),

      supabase
        .from("place_photos")
        .select("*")
        .eq("place_id", id)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

  /*
   * A missing table is not an error worth throwing. 0021 creates
   * `place_comments`, and migrations on this project do NOT apply
   * themselves — they are pasted into the Supabase SQL editor by
   * hand. Until that happens, this read fails with 42P01 and the
   * page would die for a table nobody has used yet.
   *
   * So it is swallowed here and the list comes back empty. The
   * PLACE still renders, which is the important half; and writing
   * a comment answers COMMENT_NOT_READY, which says out loud where
   * to look. Silence about the read, a sentence about the write.
   */
  if (comments.error) {
    console.error(
      "[getPlace] comments",
      comments.error.message,
      comments.error.code
    );
  }

  /* Resolved here, so the page renders a name and never has to know
     where it came from. */
  const owner = (place as { created_by?: string | null }).created_by;

  const creatorName = owner ? await displayNameFor(owner) : null;

  const { data: publicUrl } = supabase.storage
    .from(PHOTO_BUCKET)
    .getPublicUrl("");

  return {
    ...(place as PlaceWithFreshness),
    prices: (prices.data ?? []) as Price[],
    coffee: (coffee.data as CoffeeDetails) ?? null,
    laundry: (laundry.data as LaundryDetails) ?? null,
    photos: (photos.data ?? []) as PlacePhoto[],
    photo_bucket_url: publicUrl.publicUrl.replace(/\/$/, ""),
    comments: (comments.data ?? []) as CommentRow[],
    field_checks: (checks.data ?? []) as FieldCheckRow[],
    creator_name: creatorName,
  };
}

/*
 * The last recorded change per price field, so a table can say
 * "was 3.40" rather than silently showing the new number.
 *
 * Untouched by the move to comments: this is the line that made the
 * timeline unnecessary, because the change appears where the price
 * is instead of five rows lower down.
 */
export async function getPriceHistory(
  placeId: string
): Promise<PriceHistoryRow[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("place_updates")
    .select("field_changed, old_value, new_value, created_at")
    .eq("place_id", placeId)
    .in("field_changed", [
      "wash_price",
      "dryer_price",
      "espresso_price",
      "filter_price",
      "flat_white_price",
    ])
    .order("created_at", { ascending: false })
    .limit(20);

  return (data ?? []).map((row) => ({
    field_key: String(row.field_changed),
    old_value: row.old_value,
    new_value: row.new_value,
    created_at: String(row.created_at),
  }));
}

/* The fields this user already verified this week. */
export async function getMyWeekChecks(
  placeId: string,
  userId: string
): Promise<string[]> {
  const supabase = await createClient();

  const since = new Date();
  since.setDate(since.getDate() - 7);

  const { data } = await supabase
    .from("place_field_checks")
    .select("field_key")
    .eq("place_id", placeId)
    .eq("verified_by", userId)
    .gte("verified_at", since.toISOString());

  return (data ?? []).map((row) => String(row.field_key));
}

export async function getPlacesNearby(
  latitude: number,
  longitude: number,
  radiusKm = 25,
  type?: PlaceType
): Promise<PlaceWithFreshness[]> {
  const supabase = await createClient();

  /* Bounding box first (index-friendly), exact distance after. */
  const latDelta = radiusKm / 111;
  const lngDelta =
    radiusKm / (111 * Math.max(0.1, Math.cos((latitude * Math.PI) / 180)));

  let query = supabase
    .from("places_with_freshness")
    .select("*")
    .gte("latitude", latitude - latDelta)
    .lte("latitude", latitude + latDelta)
    .gte("longitude", longitude - lngDelta)
    .lte("longitude", longitude + lngDelta)
    .neq("status", "closed")
    .limit(200);

  if (type) query = query.eq("place_type", type);

  const { data, error } = await query;

  if (error) throw error;

  return (data ?? []) as PlaceWithFreshness[];
}

export async function searchPlaces(term: string): Promise<PlaceWithFreshness[]> {
  const supabase = await createClient();

  const clean = term.trim().replace(/[%,]/g, "");

  if (!clean) return [];

  const { data, error } = await supabase
    .from("places_with_freshness")
    .select("*")
    .or(`name.ilike.%${clean}%,city.ilike.%${clean}%,country.ilike.%${clean}%`)
    .neq("status", "closed")
    .limit(30);

  if (error) throw error;

  return (data ?? []) as PlaceWithFreshness[];
}

export async function getPlacesByUser(userId: string): Promise<Place[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("places")
    .select("id, name, place_type, city, country, created_at, status")
    .eq("created_by", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []) as unknown as Place[];
}

/*
 * Three numbers under the map: coffee spots, laundromats, and the
 * people who put them there.
 *
 * The first two already filtered on `status`, and the third is a
 * count of `profiles` — the same table the Admin / Users tab reads.
 * That choice is deliberate, and so is what it costs: an account that
 * signed up and never confirmed its address is counted here.
 * `email_confirmed_at` lives in `auth.users`, which no client can
 * select, and reaching it would mean a new Postgres function — a
 * migration to paste by hand, for a number whose only job is to say
 * how many people are here. A count slightly generous is the right
 * trade.
 *
 * head:true asks Postgres for the number alone: it counts the rows
 * without sending them, so this costs one round trip and no payload,
 * on a page that already loads every marker on the map.
 */
export async function getGlobalCounts() {
  const supabase = await createClient();

  const [coffee, laundry, users] = await Promise.all([
    supabase
      .from("places")
      .select("id", { count: "exact", head: true })
      .eq("place_type", "coffee")
      .neq("status", "closed"),

    supabase
      .from("places")
      .select("id", { count: "exact", head: true })
      .eq("place_type", "laundry")
      .neq("status", "closed"),

    supabase.from("profiles").select("id", { count: "exact", head: true }),
  ]);

  return {
    coffee: coffee.count ?? 0,
    laundry: laundry.count ?? 0,
    users: users.count ?? 0,
  };
}

/*
 * THE FIVE MOST RECENT PINS, for the small strip at the foot of the
 * home page.
 *
 * One read, six columns, five rows. It is deliberately not built on
 * `places_with_freshness`: that view carries every price, payment
 * method and photo path a pin has, and none of it is wanted to print
 * a line of three words. The plain `places` table is the right size
 * for this — the same table the counts above already read.
 *
 * `created_at` descending is what makes it "the newest", and it is
 * the column the ordering already relies on everywhere else.
 *
 * THE JOIN IS NOT DONE HERE. `created_by` is an id and the strip has
 * to print a name, which means a second read of `profiles` — but a
 * join on `places` would have to be spelled out in the select and
 * would drop a row whose creator was deleted. The names are fetched
 * by the caller, once, for the handful of ids this returns.
 */
export interface RecentPlaceRow {
  id: string;
  name: string;
  place_type: PlaceType;
  city: string | null;
  country: string | null;
  country_code: string | null;
  created_by: string | null;
  created_at: string;
}

export async function getRecentPlaces(
  limit = 5
): Promise<RecentPlaceRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("places")
    .select(
      "id, name, place_type, city, country, country_code, created_by, created_at"
    )
    .neq("status", "closed")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    /* A quiet read on a page that already draws the map: a failure
       here leaves the strip off rather than taking the page down. */
    console.error("[getRecentPlaces]", error.message);

    return [];
  }

  return (data ?? []) as RecentPlaceRow[];
}

/*
 * Usernames for a handful of ids, in one read.
 *
 * Returns a map rather than rows, because the caller has to look each
 * id up by the place it belongs to. An id with no profile — a deleted
 * account — is simply absent from the map, and the caller prints its
 * fallback. No row is dropped for it.
 */
export async function displayNamesFor(
  userIds: string[]
): Promise<Record<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];

  if (unique.length === 0) return {};

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username")
    .in("id", unique);

  if (error) {
    console.error("[displayNamesFor]", error.message);

    return {};
  }

  const names: Record<string, string> = {};

  for (const row of data ?? []) {
    if (row.username) names[row.id] = row.username;
  }

  return names;
}
