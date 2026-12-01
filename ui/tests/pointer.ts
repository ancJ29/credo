import { fireEvent } from '@testing-library/react';

/** A pointer event at a position: jsdom’s own pointer events carry none, so the event is made plain and given its coordinates. */
export function pointer(target: Element, type: string, at: { x?: number; y?: number } = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clientX', { value: at.x ?? 0 });
  Object.defineProperty(event, 'clientY', { value: at.y ?? 0 });
  fireEvent(target, event);
}
