import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  scrambleJson,
  TUNNEL_TYPE,
  tunnelAnswerSchema,
  tunnelRequestSchema,
  unscrambleJson,
} from '@credo/shared';
import { Refused } from './root-password';

/** The verb's usage clause, which `ridge.ts`'s `USAGE` builds its own from. */
export const SEAL_CLAUSE =
  'seal <method> <path> <base address> <headers out> <body out> [--call <name>=<value>]... [--outer <name>=<value>]... [--outer-file <file of "Name: value" lines>] (the call\'s JSON on the standard input, none when empty)';
const SEAL_USAGE = `usage: ${SEAL_CLAUSE}`;

/** `name=value` split at the first `=`. */
function pair(text: string | undefined) {
  const line = text ?? '';
  const at = line.indexOf('=');
  if (at < 1) throw new Refused(SEAL_USAGE);
  return [line.slice(0, at).toLowerCase(), line.slice(at + 1)] as const;
}

/**
 * `seal`: one call to the app's address as a page sends it when the body encoding is on, for the
 * check and the key script, which read the app as a browser does: the call (method, path, the three
 * call headers, the JSON on the standard input) sealed by the product's own codec and sent as the
 * one `POST` to `<base>/api/request`, with the outer headers given (the door's key, one by one or
 * from a file of curl's `Name: value` lines). Prints the status the caller reads: the call's own,
 * or the outer answer's where that is not the tunnel's 200 (a 403 from the door, a gateway's 5xx),
 * which is written as it came; `000` where nothing answered or the answer does not open. The
 * outer answer's headers go to `<headers out>` and the call's text to `<body out>`.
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
  const calls: Record<string, string> = {};
  const outer = new Headers({ 'content-type': TUNNEL_TYPE });
  for (let at = 0; at < options.length; at += 2) {
    const [flag, value] = [options[at], options[at + 1]];
    if (flag === '--call') {
      const [name, text] = pair(value);
      calls[name] = text;
    } else if (flag === '--outer') {
      outer.set(...pair(value));
    } else if (flag === '--outer-file' && value) {
      for (const line of (await readFile(value, 'utf8')).split('\n')) {
        const colon = line.indexOf(':');
        if (colon > 0) outer.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
      }
    } else {
      throw new Refused(SEAL_USAGE);
    }
  }
  const text = ((await io.stdin?.()) ?? '').trim();
  let body: unknown;
  if (text !== '') {
    try {
      body = JSON.parse(text);
    } catch {
      throw new Refused('seal: the standard input is not JSON');
    }
  }
  const call = tunnelRequestSchema.safeParse({
    method: method.toUpperCase(),
    path,
    headers: calls,
    ...(body === undefined ? {} : { body }),
  });
  if (!call.success) throw new Refused(`seal: not a call the tunnel takes. ${SEAL_USAGE}`);

  const sealed = await scrambleJson(call.data, randomBytes(16));
  let reply: Response;
  try {
    reply = await (io.fetch ?? fetch)(`${base.replace(/\/+$/, '')}/api/request`, {
      method: 'POST',
      headers: outer,
      body: sealed,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    await Promise.all([writeFile(headersOut, ''), writeFile(bodyOut, '')]);
    io.out('000');
    return 0;
  }
  const headers = [...reply.headers].map(([name, value]) => `${name}: ${value}`).join('\n');
  if (reply.status !== 200) {
    await Promise.all([writeFile(headersOut, headers), writeFile(bodyOut, await reply.text())]);
    io.out(String(reply.status));
    return 0;
  }
  const answer = tunnelAnswerSchema.safeParse(
    await unscrambleJson(new Uint8Array(await reply.arrayBuffer())),
  );
  if (!answer.success) {
    io.err('seal: the answer did not open');
    await Promise.all([writeFile(headersOut, headers), writeFile(bodyOut, '')]);
    io.out('000');
    return 0;
  }
  await Promise.all([writeFile(headersOut, headers), writeFile(bodyOut, answer.data.text)]);
  io.out(String(answer.data.status));
  return 0;
}
