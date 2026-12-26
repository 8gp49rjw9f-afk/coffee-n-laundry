import { useEffect } from "react";
import { useMap } from "react-leaflet";

interface BoundsLike {
  contains: (point: [number, number]) => boolean;
}

/*
 * =====================================================================
 * THE BLANK MAP ON AN IPHONE, AND WHAT IT ACTUALLY WAS
 * =====================================================================
 *
 * Reported: on an iPhone the map opened with no pins at all, and they
 * appeared once the map was dragged and the finger lifted — so the
 * gesture had to move the map, not merely end. On a desktop the same
 * page was correct.
 *
 * The badge on the map read "0 of 24 pins" on arrival and "14 of 24"
 * after the drag, which is what settled it. That badge prints
 * `visible.length` of `places.length`: the first number is the list
 * after the bounds filter. Zero on arrival therefore means the filter
 * rejected every pin — the bounds measured at mount did not describe
 * the view Leaflet was actually showing.
 *
 * WHY THE MOUNT-TIME MEASUREMENT IS WRONG. MapContainer is handed
 * `center` and `zoom`, and Leaflet settles that view as it
 * initialises. A measurement taken from inside a child effect can
 * land before that settling has finished, describing a different
 * frame — and on a phone, where the map is composited differently and
 * the viewport settles later, that is reliably what happened. The
 * box was a valid LatLngBounds, simply the wrong one, which is why
 * the earlier isValid() guard did not catch it.
 *
 * WHY NOTHING HERE MEASURES AT MOUNT ANY MORE. There is no reliable
 * moment inside this component at which the view is known to be
 * final. So this component stops guessing and waits: it only reports
 * bounds when Leaflet itself says the view has moved and settled.
 * `moveend` is that signal, and it fires after the initial view is
 * committed as well as after every gesture.
 *
 * WHAT THE PARENT DOES WITH null. WorldMap treats a null bounds as
 * "do not filter" and draws the whole list. That is the correct
 * opening state — it is also what the map showed on desktop by luck
 * of timing — and it means the page is never blank while waiting.
 *
 * AND THE FIRST REAL moveend STILL ARRIVES. Leaflet fires `moveend`
 * once its initial view is committed, so the bounds become real
 * without anyone touching the screen. If a build of Leaflet ever
 * withheld that event, the worst case is a map that draws all the
 * pins instead of the ones in frame — a far better failure than a
 * blank one, which is exactly why the no-filter default is worth
 * having.
 *
 * THE ZOOM IS REPORTED IMMEDIATELY, and that is not the same
 * question. getZoom() is correct as soon as the map exists, and the
 * pin ceiling in WorldMap keys off it, so withholding it would make
 * the opening frame draw an unfiltered list at the wrong ceiling.
 */

export default function MapState({
  onZoom,
  onBounds,
}: {
  onZoom: (z: number) => void;
  onBounds: (b: BoundsLike) => void;
}) {
  const map = useMap();

  useEffect(() => {
    function reportBounds() {
      onBounds(map.getBounds());
    }

    /* The zoom is known immediately and is safe to send. */
    onZoom(map.getZoom());
    map.on("zoomend", reportBounds);

    /*
     * BOUNDS ONLY ON moveend. Not at mount, and not on zoomend:
     * zoomend can fire while the view is still settling, which is the
     * measurement that was wrong in the first place.
     */
    map.whenReady(() => {
      onZoom(map.getZoom());
    });

    map.on("moveend", reportBounds);

    return () => {
      map.off("zoomend", reportBounds);
      map.off("moveend", reportBounds);
    };
  }, [map, onZoom, onBounds]);

  return null;
}
