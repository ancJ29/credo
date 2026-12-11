import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  PLAIN_ROUTES,
  scrambleJson,
  TUNNEL_TYPE,
  tunnelAnswerSchema,
  type TunnelAnswer,
  tunnelRequestSchema,
  unscrambleJson,
} from '@credo/shared';
import { Refused } from './root-password';

/** The verb's usage clause, which `ridge.ts`'s `USAGE` builds its own from. */
export const SEAL_CLAUSE =
  'seal <method> <path> <base address> <headers out> <body out> [--header <name>=<value>]... [--header-file <file of "Name: value" lines>] (a sealed call\'s JSON on the standard input, none when empty; a plain call never reads it)';
const SEAL_USAGE = `usage: ${SEAL_CLAUSE}`;

/** The headers a sealed call carries inside the seal: the ones the tunnel's own schema names. */
const CALL_HEADERS = new Set<string>(Object.keys(tunnelRequestSchema.shape.headers.shape));

/** `name=value` split at the first `=`. */
function pair(text: string | undefined) {
  const line = text ?? '';
  const at = line.indexOf('=');
  if (at < 1) throw new Refused(SEAL_USAGE);
  return [line.slice(0, at).toLowerCase(), line.slice(at + 1)] as [string, string];
}

/** Whether shared names the call as one that stays plain whatever the setting (`PLAIN_ROUTES`). */
function isPlainRoute(method: string, path: string) {
  const got = path.replace(/[?#].*$/, '').split('/');
  return PLAIN_ROUTES.some((route) => {
    const want = route.url.split('/');
    return (
      route.method === method &&
      want.length === got.length &&
      want.every((part, at) => (part.startsWith(':') ? got[at] !== '' : part === got[at]))
    );
  });
}

/**
 * `seal`: one call to the app's address as a page sends it, for the check and the key script, which
 * read the app as a browser does. A call shared names plain (`PLAIN_ROUTES`: a picture, the
 * manifest) is sent as it is (its standard input is never read), every header given plain. Any other is sealed by the product's own
 * codec (the method, the path, the call headers shared's schema names and the JSON on the standard
 * input) and sent as the one `POST` to `<base>/api/request`, the other headers given (the door's
 * key, one by one or from a file of `Name: value` lines, curl's own form) outside. Prints the status the
 * caller reads: the call's own, or the outer answer's where that is not the tunnel's 200 (a 403
 * from the door, a gateway's 5xx), which is written as it came; `000` where nothing answered or the
 * answer does not open. The answer's headers go to `<headers out>` and the call's text to
 * `<body out>`.
 */
export async function sealedCall(
  argv: string[],
  io: {
    out: (line: string) => void;
    err: (line: string) => void;
    fetch?: typeof fetch;
    stdin?: () => Promise<string>;
  },
): Promise<number> {
  const [method, path, base, headersOut, bodyOut, ...options] = argv;
  if (!method || !path || !base || !headersOut || !bodyOut) throw new Refused(SEAL_USAGE);
  const given: [string, string][] = [];
  for (let at = 0; at < options.length; at += 2) {
    const [flag, value] = [options[at], options[at + 1]];
    if (flag === '--header') {
      given.push(pair(value));
    } else if (flag === '--header-file' && value) {
      for (const line of (await readFile(value, 'utf8')).split('\n')) {
        const colon = line.indexOf(':');
        if (colon > 0)
          given.push([line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]);
      }
    } else {
      throw new Refused(SEAL_USAGE);
    }
  }
  const address = base.replace(/\/+$/, '');
  const verb = method.toUpperCase();
  const signal = AbortSignal.timeout(30_000);
  const sealed = !isPlainRoute(verb, path);
  const text = sealed ? ((await io.stdin?.()) ?? '').trim() : '';
  const [url, init] = sealed
    ? [`${address}/api/request`, await sealedRequest(verb, path, text, given, signal)]
    : [
        `${address}${path}`,
        {
          method: verb,
          headers: new Headers(given),
          signal,
        },
      ];

  let reply: Response;
  try {
    reply = await (io.fetch ?? fetch)(url, init);
  } catch {
    await Promise.all([writeFile(headersOut, ''), writeFile(bodyOut, '')]);
    io.out('000');
    return 0;
  }
  const headers = [...reply.headers].map(([name, value]) => `${name}: ${value}`).join('\n');
  if (!sealed || reply.status !== 200) {
    await Promise.all([writeFile(headersOut, headers), writeFile(bodyOut, await reply.text())]);
    io.out(String(reply.status));
    return 0;
  }
  const opened = await openAnswer(reply);
  if (opened === null) {
    io.err('seal: the answer did not open');
    await Promise.all([writeFile(headersOut, headers), writeFile(bodyOut, '')]);
    io.out('000');
    return 0;
  }
  await Promise.all([writeFile(headersOut, headers), writeFile(bodyOut, opened.text)]);
  io.out(String(opened.status));
  return 0;
}

/** The tunnel's answer inside a sealed reply, opened; null where it does not open. */
async function openAnswer(reply: Response): Promise<TunnelAnswer | null> {
  const opened = tunnelAnswerSchema.safeParse(
    await unscrambleJson(new Uint8Array(await reply.arrayBuffer())),
  );
  return opened.success ? opened.data : null;
}

/**
 * One call sent sealed through the `send` given, as a page sends it: the call headers inside the
 * seal, the others outside, the JSON `text` as its body (none when empty). The call's own status
 * and text; an outer answer that is not the tunnel's 200 (a door's 403, a gateway's 5xx) as it came;
 * null where the answer does not open. A call that cannot be sent rejects as `send` does.
 */
export async function sealedFetch(
  send: typeof fetch,
  address: string,
  method: string,
  path: string,
  text: string,
  given: [string, string][],
  signal: AbortSignal,
): Promise<{ status: number; text: string } | null> {
  const reply = await send(
    `${address}/api/request`,
    await sealedRequest(method, path, text, given, signal),
  );
  if (reply.status !== 200) return { status: reply.status, text: await reply.text() };
  return openAnswer(reply);
}

/** The one `POST` that carries a call sealed: the call headers inside, the others outside. */
async function sealedRequest(
  method: string,
  path: string,
  text: string,
  given: [string, string][],
  signal: AbortSignal,
): Promise<RequestInit> {
  const calls: Record<string, string> = {};
  const outer = new Headers({ 'content-type': TUNNEL_TYPE });
  for (const [name, value] of given) {
    if (CALL_HEADERS.has(name)) calls[name] = value;
    else if (name !== 'content-type') outer.set(name, value); // the call's own JSON type is inside the seal
  }
  let body: unknown;
  if (text !== '') {
    try {
      body = JSON.parse(text);
    } catch {
      throw new Refused('seal: the standard input is not JSON');
    }
  }
  const call = tunnelRequestSchema.safeParse({
    method,
    path,
    headers: calls,
    ...(body === undefined ? {} : { body }),
  });
  if (!call.success) throw new Refused(`seal: not a call the tunnel takes. ${SEAL_USAGE}`);
  return {
    method: 'POST',
    headers: outer,
    body: await scrambleJson(call.data, randomBytes(16)),
    signal,
  };
}
