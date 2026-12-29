import { z } from 'zod';
import { AUTH_HEADER, CLIENT_HEADER, DEVICE_HEADER, PAGE_FORMS_HEADER, ROUTES } from './wire';

/** Where the page learns the back end's body encoding: `<meta name=… content="on">` in
 * `index.html`, written by whoever serves the page, so one build serves every environment. */
export const BODY_ENCODING_META = 'credo-body-encoding';

/** Where a page served apart from its server learns that server's address: `<meta name=…
 * content="https://…">`, written like `BODY_ENCODING_META`. None is the page's own address. */
export const SERVER_META = 'credo-server';

/** The console's two links out, each written as a meta by whoever serves the page. */
export const WALKS_META = 'credo-walks';
export const DOCS_META = 'credo-docs';

/** A server's address: an `https://` origin and nothing more (no path, no slash at the end, no
 * name or password, lower case). */
export const serverOriginSchema = z
  .string()
  .refine(
    (text) => URL.canParse(text) && new URL(text).origin === text && text.startsWith('https://'),
    'an https:// origin',
  );

/** The browser's local-storage name a person puts the plain key under (read by the page and named by
 * the command that shows the key). */
export const PLAIN_KEY_NAME = 'credo.plainKey';

/** The plain key's shape: 64 lower-case hex characters. */
export const plainKeySchema = z.string().regex(/^[0-9a-f]{64}$/);

/** `on`: every call is one sealed `POST` to the tunnel. `off`: every call names its own path. */
export const bodyEncodingSchema = z.enum(['on', 'off']);
export type BodyEncoding = z.infer<typeof bodyEncodingSchema>;

/** The seed of the scramble. It ships in the page, so the scramble keeps a body out of a glance at
 * devtools and a log, and keeps nothing from anyone who reads the bundle. */
const SEED = 'credo/body-encoding/1:7c1e4d0a9b52';
/** The random bytes that open a sealed body, and its check's length. */
const NONCE_BYTES = 16;
const CHECK_BYTES = 8;

const bytesOf = (text: string) => new TextEncoder().encode(text);

async function digestOf(...parts: Uint8Array[]) {
  const joined = new Uint8Array(parts.reduce((all, part) => all + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return new Uint8Array(await crypto.subtle.digest('SHA-256', joined));
}

/** Seals bytes: the nonce, then the bytes and their check XORed with a key of this call, which is
 * the SHA-256 of the seed and the nonce. The nonce is a parameter, since this package holds no
 * randomness (SH4): the caller draws 16 random bytes, so one body sealed twice differs. There is
 * no clock in the key, so no call fails over an edge and a wrong clock locks nobody out. */
export async function scramble(
  plain: Uint8Array,
  nonce: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  if (nonce.length !== NONCE_BYTES) throw new RangeError('the nonce is 16 bytes');
  const key = await digestOf(bytesOf(SEED), nonce);
  const check = (await digestOf(plain)).slice(0, CHECK_BYTES);
  const sealed = new Uint8Array(NONCE_BYTES + plain.length + CHECK_BYTES);
  sealed.set(nonce);
  sealed.set(plain, NONCE_BYTES);
  sealed.set(check, NONCE_BYTES + plain.length);
  for (let at = NONCE_BYTES; at < sealed.length; at += 1) {
    sealed[at] = sealed[at] ^ key[(at - NONCE_BYTES) % key.length];
  }
  return sealed;
}

/** What `scramble` sealed, or null where the bytes do not open: too short, or changed. */
export async function unscramble(sealed: Uint8Array): Promise<Uint8Array<ArrayBuffer> | null> {
  if (sealed.length < NONCE_BYTES + CHECK_BYTES) return null;
  // Copies, never views: a Buffer's `slice` shares its memory, and the XOR below must not rewrite the
  // bytes it was handed.
  const nonce = Uint8Array.from(sealed.subarray(0, NONCE_BYTES));
  const key = await digestOf(bytesOf(SEED), nonce);
  const opened = Uint8Array.from(sealed.subarray(NONCE_BYTES));
  for (let at = 0; at < opened.length; at += 1) opened[at] = opened[at] ^ key[at % key.length];
  const plain = opened.slice(0, opened.length - CHECK_BYTES);
  const check = opened.slice(opened.length - CHECK_BYTES);
  const expected = (await digestOf(plain)).slice(0, CHECK_BYTES);
  return check.every((byte, at) => byte === expected[at]) ? plain : null;
}

/** A value sealed as its JSON text. */
export const scrambleJson = (value: unknown, nonce: Uint8Array) =>
  scramble(bytesOf(JSON.stringify(value)), nonce);

/** The value bytes hold as JSON text; `undefined` where they are no JSON. */
function jsonOf(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return undefined;
  }
}

/** The value `scrambleJson` sealed; `undefined` where the bytes do not open or are no JSON. A gzipped
 * body is no JSON here: the BFF opens calls with this, and unpacks nothing a caller sent. */
export async function unscrambleJson(sealed: Uint8Array): Promise<unknown> {
  const plain = await unscramble(sealed);
  return plain ? jsonOf(plain) : undefined;
}

/** Bytes as base64 text, for a store that keeps text. */
export function toBase64(bytes: Uint8Array) {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(text);
}

/** The bytes of base64 text, or null where it is not base64. */
export function fromBase64(text: string) {
  try {
    return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** The methods a tunnelled call may name. */
export const TUNNEL_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** A path under `/api/` that is neither the tunnel's own nor absolute, and holds no empty, `.` or
 * `..` segment: the inner call must land on a route of the BFF, never on the tunnel again. */
const tunnelledPath = z.string().refine((path) => {
  if (!path.startsWith('/api/') || /[\s\\]/.test(path)) return false;
  const [pathname = ''] = path.split(/[?#]/);
  if (pathname === ROUTES.request || pathname.startsWith(`${ROUTES.request}/`)) return false;
  return pathname
    .slice(1)
    .split('/')
    .every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}, 'a path under /api/');

/** The call inside a sealed body: its method, its path, the three call headers and the page's forms header, nothing else,
 * and its JSON body if it has one. */
export const tunnelRequestSchema = z.strictObject({
  method: z.enum(TUNNEL_METHODS),
  path: tunnelledPath,
  headers: z.strictObject({
    [DEVICE_HEADER]: z.string().optional(),
    [CLIENT_HEADER]: z.string().optional(),
    [AUTH_HEADER]: z.string().optional(),
    [PAGE_FORMS_HEADER]: z.string().optional(),
  }),
  body: z.unknown().optional(),
});
export type TunnelRequest = z.infer<typeof tunnelRequestSchema>;

/** The answer inside a sealed reply: the call's own status, its content type and its text. */
export const tunnelAnswerSchema = z.strictObject({
  status: z.number().int().min(200).max(599),
  type: z.string().nullable(),
  text: z.string(),
});
export type TunnelAnswer = z.infer<typeof tunnelAnswerSchema>;

/** Whether bytes are gzip's, by the two that open it, which no JSON text begins with. */
const isGzip = (bytes: Uint8Array) => bytes[0] === 0x1f && bytes[1] === 0x8b;

/** The bytes a gzip body holds, or null where it is damaged or cut short. */
async function gunzip(bytes: Uint8Array<ArrayBuffer>) {
  try {
    const packed = new Response(bytes).body as ReadableStream<Uint8Array<ArrayBuffer>>;
    const opened = packed.pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(opened).arrayBuffer());
  } catch {
    return null;
  }
}

/** The answer inside a sealed reply, whose JSON text the BFF gzips where it is long; null where it
 * does not open, whole, as an answer. */
export async function openAnswer(sealed: Uint8Array): Promise<TunnelAnswer | null> {
  const held = await unscramble(sealed);
  const plain = held && isGzip(held) ? await gunzip(held) : held;
  const answer = tunnelAnswerSchema.safeParse(plain && jsonOf(plain));
  return answer.success ? answer.data : null;
}

/** What a sealed call may hold beyond the plain call's own body: its headers, its path and its
 * framing, so a call that fits plain fits tunnelled. The BFF's and the front's body limits add it. */
export const TUNNEL_ROOM_BYTES = 16_384;

/** The type of a sealed body, both ways. */
export const TUNNEL_TYPE = 'application/octet-stream';

/** The calls that stay plain whatever the setting, each by method and the route's own pattern: the
 * company's pictures are drawn by an `img` tag, which cannot seal, and the phone-app manifest is
 * fetched by the browser itself. */
export const PLAIN_ROUTES = [
  { method: 'GET', url: `${ROUTES.pictures}/:code/:kind` },
  { method: 'GET', url: `${ROUTES.manifest}/:code` },
] as const;
