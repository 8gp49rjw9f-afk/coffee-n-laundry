import { useEffect } from "react";
import { useMap } from "react-leaflet";

/*
 * Leaflet caches its container size. When a sibling panel opens and
 * changes the map's width, tiles are laid out for the old size until
 * invalidateSize() runs.
 *
 * THE TIMER NEEDS THE GUARD. It fires 250ms after mount, and the
 * component can be gone by then — the pin picker remounts its map on
 * a `key` change, and the modal that holds it closes. Calling
 * invalidateSize() on a map that has been torn down throws, and the
 * error boundary answers, which is what made the picker's crosshair
 * appear and then vanish.
 *
 * A removed map has no container, and asking for one is the cheapest
 * way to know. The same guard sits in the picker's own settle timer.
 *
 * =====================================================================
 * WHY A TIMER WAS NOT ENOUGH — THE BLANK MAP ON AN IPHONE
 * =====================================================================
 *
 * Reported: on an iPhone, the map opened with none of the pins drawn,
 * and they all appeared as soon as the map was moved. On a desktop
 * the same page was fine.
 *
 * The counter under the map said "24 places shown" throughout, which
 * is what ruled out the data, the filters and the bounds: the list
 * was correct and complete. What was missing was the drawing. That is
 * a container Leaflet believes has no size — it renders tiles and
 * markers into a 0px box, so nothing lands on screen, and the first
 * drag triggers its own internal remeasure and everything appears at
 * once.
 *
 * WHY iOS SPECIFICALLY. The phone map is a box of `min(72vh,
 * 640px)`, and Safari on iOS does not resolve `vh` the way a desktop
 * browser does: the address bar slides in and out, so the value
 * changes after the layout that Leaflet measured. On a desktop the
 * same box is settled before this component ever runs, which is why
 * only the phone showed the fault.
 *
 * WHY 250ms COULD NOT FIX IT. One timer, fired once, is a guess about
 * how long the layout takes — and it was the only remeasure this
 * component ever performed, because the trigger that would fire it
 * again (`panelOpen`) is false at mount and only changes when someone
 * opens a place card. If the box settled after those 250ms, nothing
 * ever asked Leaflet to look again, and the map stayed blank until a
 * human gesture forced the issue.
 *
 * So the timer stays — it still covers the panel opening, which is
 * what it was written for — and a ResizeObserver is added beside it.
 * The observer is the part that actually answers the question being
 * asked here: not "how long does it usually take" but "tell me when
 * this box has a size". It fires on the first real measurement and
 * again on every viewport change, including the address bar moving,
 * and it needs no interval guessed in advance. That is how the phone
 * case is closed rather than merely narrowed.
 */

export default function MapResizeFix({ trigger }: { trigger: boolean }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!map.getContainer()) return;

      map.invalidateSize();
    }, 250);

    return () => clearTimeout(timer);
  }, [map, trigger]);

  useEffect(() => {
    const container = map.getContainer();

    /* No container means nothing to watch, which is the same guard as
       above and for the same reason. */
    if (!container) return;

    /*
     * Remeasure whenever the box changes size, and once immediately:
     * the observer's first callback reports the current size, which is
     * the measurement the blank map was missing.
     */
    const observer = new ResizeObserver(() => {
      if (!map.getContainer()) return;

      map.invalidateSize();
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, [map]);

  return null;
}
