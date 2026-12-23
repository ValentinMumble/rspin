/** Scrolled this far, in pixels, a trackpad moves one record. */
const STEP = 48;
/** An event this long after the last one, in milliseconds, is on its own: a trackpad sends one every 8 to 16. */
const ALONE = 50;
/** macOS sends 4 pixels for a slow click of a mouse wheel. A trackpad starts with 1 or 2. */
const CLICK = 3;

/** Tells how many records a wheel event moves: one for each click of a mouse wheel, by distance on a trackpad. */
export function wheelSteps() {
  let travelled = 0;
  let last = -Infinity;
  return (delta: number, at: number) => {
    const alone = at - last > ALONE;
    last = at;
    if (alone && Math.abs(delta) >= CLICK) {
      travelled = 0;
      return Math.sign(delta);
    }
    travelled += delta;
    const steps = Math.trunc(travelled / STEP);
    travelled -= steps * STEP;
    return steps;
  };
}
