import type { DeliveryRequest, RoundDay } from '@credo/shared';
import type { PageProps } from '../page';

export type RoundWindowProps = {
  page: PageProps;
  driver: { id: string; name: string };
  day: string;
  /** Every note of that driver and day, whatever its state; never a tab's or a filter's. */
  notes: readonly DeliveryRequest[];
  /** The stored order it opens on, none where nobody arranged the day. */
  order: RoundDay | undefined;
  onClose: () => void;
};

/** A driver's day put in an order by hand. Draws nothing yet. */
export function RoundWindow(_props: RoundWindowProps) {
  return null;
}
