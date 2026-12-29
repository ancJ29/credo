import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/400-italic.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@mantine/core/styles.css';
import { createStore, del, get, keys, set } from 'idb-keyval';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { createApi } from './api';
import { browserPasskeys } from './browserPasskeys';
import { type KeyValue, scrambledStore } from './copies';
import { createDeviceStore } from './device';
import { withLocalPasskey } from './localPasskeys';
import { siteServesAnother } from './newVersion';
import { outsideAddresses } from './outsideLinks';
import { encodingOf, keptPlainKey, serverOf, tunnelFetch } from './tunnel';
import { startTextSize } from './textScale';

/** On a production page every call to the BFF is one sealed `POST`, and the copies kept in the
 * browser are sealed too. The page learns it from its own `index.html`, so one build serves every
 * environment; the fake and every test have no such meta. The fetch is always the tunnel's, started
 * in that mode: a page served plain heals when the setting is switched on under it. */
const encoded = encodingOf(document) === 'on';

/** `?fake` serves the app over invented data, and only in the fake build (`vite build --mode
 * fake`): the test is a constant there and false in every other build, which drops the fake and its
 * data from the bundle, as the scripts' fake.test.ts reads. The fake answers null when neither the
 * address nor the tab asks for it. */
const fake =
  import.meta.env.MODE === 'fake'
    ? (await import('./fake')).fakeParts(location.search, sessionStorage)
    : null;
const { api, device, passkeys, build, today } = fake ?? realParts();

/** The walks page and the docs site, from the served page's metas, else from the build's environment:
 * the console links to the ones given. */
const outside = outsideAddresses(document, {
  walks: import.meta.env.VITE_CREDO_WALKS_URL as string,
  docs: import.meta.env.VITE_CREDO_DOCS_URL as string,
});

function realParts() {
  const device = createDeviceStore(localStorage, sessionStorage);
  const api = createApi({
    deviceId: device.deviceId,
    clientCode: device.clientCode,
    authId: device.authId,
    operatorAuthId: device.operatorAuthId,
    fetch: tunnelFetch(
      fetch,
      encoded ? 'on' : 'off',
      location.origin,
      keptPlainKey(localStorage),
      serverOf(document),
    ),
  });
  return {
    api,
    device,
    passkeys: withLocalPasskey(document, location, browserPasskeys),
    build: import.meta.env.VITE_CREDO_BUILD as string,
    today: undefined,
  };
}

/** The staff copy is kept in IndexedDB, in a store of its own, on the real build alone: the fake
 * build keeps it in memory, as its data changes with every visit. */
const kept = (database: string, name: string): KeyValue | undefined => {
  if (fake) return undefined;
  const store = createStore(database, name);
  const indexedDb = {
    get: (key: string) => get<string>(key, store),
    set: (key: string, value: string) => set(key, value, store),
    del: (key: string) => del(key, store),
    keys: async () => (await keys(store)).filter((key) => typeof key === 'string'),
  };
  return encoded ? scrambledStore(indexedDb) : indexedDb;
};
const copyStore = kept('credo', 'copies');
/** A driver's photos not sent yet, and the orders typed and not saved: apart from the copies, which a new session empties. */
const heldStore = kept('credo-held', 'photos');

/** The address names a company only on the real build: the fake build is served at names of its own. */
const address = fake ? undefined : location.hostname;

// The kept text size is on the page's root before React's first render, so no screen draws at 100 % first.
startTextSize();

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App
      api={api}
      device={device}
      passkeys={passkeys}
      build={build}
      outside={outside}
      today={today}
      address={address}
      copyStore={copyStore}
      heldStore={heldStore}
      pageIsOld={
        fake
          ? undefined
          : () => siteServesAnother(document, (address, init) => fetch(address, init))
      }
    />
  </BrowserRouter>,
);
