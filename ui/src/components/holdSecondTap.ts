/** How long after a foot's press a second tap where that press was takes nothing, and how near counts as the same place:
 * the press under the thumb may be another by then (the next step's, or the last press of a window that just opened). */
const HOLD_MS = 500;
const HOLD_PX = 48;

/** Holds off the second tap of a double tap on a foot's press (a page's foot, the bottom bar, the camera's). It listens on the window, ahead of the app, since the
 * press that would take it may stand outside the foot, and the foot may be gone. A tap elsewhere ends it: what comes
 * after is no second tap of a double tap ("Sửa", a switch, "Lưu" where "Sửa" was). A press made with no pointer (a key,
 * the code's own) has no `detail`: it is neither held nor holds, and ends nothing. */
export function holdSecondTap(first: MouseEvent) {
  if (first.detail === 0 || !(first.target as Element).closest('button, a')) return;
  const { clientX, clientY } = first;
  const from = first.timeStamp;
  const off = () => window.removeEventListener('click', hold, true);
  const hold = (event: MouseEvent) => {
    const since = event.timeStamp - from;
    // a clock that went back is no later tap of this press
    if (since < 0 || since >= HOLD_MS) return off();
    if (event.detail === 0) return;
    if (Math.hypot(event.clientX - clientX, event.clientY - clientY) > HOLD_PX) return off();
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', hold, true);
  setTimeout(off, HOLD_MS);
}
