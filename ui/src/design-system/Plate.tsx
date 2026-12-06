import { WIDTHS, type Language } from '@credo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, type To } from 'react-router';
import { slugOf } from './entries';
import { Viewport, type Width } from '../mock/Frame';
import classes from './Gallery.module.css';

/** A picture's state as the plate reads it: its name and the node it draws, and the frame it stands in, if any. */
type PlateState = {
  name: string;
  node: ReactNode;
  phone?: true;
  tablet?: true;
  pc?: true;
  /** A frame that opens a sheet or a full-screen dialog stands as tall as a page, not as the part. */
  tall?: true;
};

/** The frame a state stands in: what the gallery calls it, how its title says it, and its width; none for a picture drawn at the gallery's own width. */
function frameOf(state: PlateState): { name: string; of: string; width: Width } | undefined {
  if (state.phone) return { name: 'phone', of: 'phone’s', width: WIDTHS.phone };
  if (state.tablet) return { name: 'tablet', of: 'tablet’s', width: WIDTHS.tablet };
  if (state.pc) return { name: 'computer', of: 'PC’s', width: WIDTHS.pc };
  return undefined;
}

/** The frame's own border, on each side, beside the width it is drawn at. */
const BORDER = 2;

/** The plate's padding on each side, and the width its box leaves for a frame beyond it. */
const PADDING = 28;

/**
 * One picture of a part, in its own plate: the state drawn at the gallery's width, or in a frame as wide as the screen it
 * stands for, with its width named under it. A tablet's or a computer's frame is drawn whole, scaled down to the stage's
 * width where it is wider, and a press shows it at its full size; a phone's stays at its own size. Whatever sits fixed in
 * the sample (a dialog, a sheet, a bar) stays inside the plate.
 */
export function Plate({
  state,
  to,
  marked,
  colour,
  language,
  test,
  floor,
}: {
  state: PlateState;
  /** The picture's own address: its part's, with the picture named after the `#`; its name links there. */
  to: To;
  /** Whether the address names this picture. */
  marked: boolean;
  colour: string;
  language: Language;
  test?: boolean;
  /** The least a frame stands: left out for a page's states and a state marked `tall`, 0 for a part's. */
  floor?: number;
}) {
  const frame = frameOf(state);
  const scales = frame !== undefined && frame.width > WIDTHS.phone;
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setRoom(element.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  const needed = (frame?.width ?? 0) + BORDER;
  // Before the plate has a width (nothing measured yet) the frame is drawn as it is.
  const squeezed = scales && room > 0 && room < needed;
  return (
    <figure
      aria-label={state.name}
      data-picture={slugOf(state.name)}
      data-marked={marked}
      className={scales ? `${classes.plate} ${classes.plateWide}` : classes.plate}
      style={scales ? { maxWidth: needed + 2 * PADDING } : undefined}
    >
      <div className={classes.sample}>
        {frame ? (
          <div ref={box} className={classes.fit}>
            <div
              style={
                squeezed && !full ? { zoom: Math.floor((room / needed) * 1000) / 1000 } : undefined
              }
            >
              <Viewport
                title={`${state.name}, at the ${frame.of} width`}
                colour={colour}
                language={language}
                scheme="light"
                width={frame.width}
                test={test}
                floor={state.tall ? undefined : floor}
                apart
              >
                {state.node}
              </Viewport>
            </div>
          </div>
        ) : (
          state.node
        )}
      </div>
      <figcaption className={classes.plateName}>
        <Link className={classes.plateLink} to={to}>
          {state.name}
        </Link>{' '}
        <span className={classes.plateWidth}>
          {frame ? `${frame.name}, ${frame.width}` : 'the gallery’s width'}
        </span>
        {squeezed && (
          <button
            type="button"
            className={classes.fitPress}
            aria-pressed={full}
            onClick={() => setFull(!full)}
          >
            {full ? 'Fit to the stage' : 'See at full size'}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
