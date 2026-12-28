// The docs site's client module: the boxes that fill a page's commands (`fill.ts`), started once the
// page is drawn and again on each move to another page. Docusaurus calls this in a browser alone.
import { start } from './fill';

export function onRouteDidUpdate(): void {
  start(document);
}
