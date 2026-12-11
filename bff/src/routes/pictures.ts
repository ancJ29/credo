import { deflateSync } from 'node:zlib';
import {
  CLIENT_HEADER,
  clientCodeSchema,
  type ConfigDoc,
  drawIcon,
  ICON_SIDES,
  imageDataUrl,
  isIconKind,
  pictureKindSchema,
  pngOf,
  ROUTES,
  SMALL_SIDE,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, personOf } from '../audit';
import { HttpError } from '../errors';
import { readPicture, savePicture, storedPictureOf } from '../records/pictures';
import type { TenantStorage } from '../records/records';
import { groupIsShown } from '../records/settings-shown';
import { type Deps, paramsOf } from './staff';

/** What the picture routes need of the app besides the checks every route has: the settings' doc
 * as it stands (the reply of a save, and a conflict's current), and a company by its code. */
type PictureDeps = Deps & {
  readConfig: (storage: TenantStorage, code: string) => Promise<ConfigDoc | null>;
  tenantOfCode: (code: string, request: FastifyRequest) => Promise<{ storage: TenantStorage }>;
};

/** What a picture's answer may do at the app's own address: nothing a script could, since an SVG
 * opened there would otherwise run in the app's origin. */
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

/** A year, at the tag the picture is at: a new picture is a new address. */
const FOR_A_YEAR = 'public, max-age=31536000, immutable';

/** The company's pictures: the bytes at an address that names the company and needs no sign-in (the
 * card shows the logo before one, and an `img` sends no header), and the save, by whoever holds
 * the settings right, at the person's choice. */
export function registerPictureRoutes(app: FastifyInstance, deps: PictureDeps) {
  const { forClient, signedIn, mustCan, readConfig, tenantOfCode } = deps;

  app.get(`${ROUTES.pictures}/:code/:kind`, async (request, reply) => {
    const code = clientCodeSchema.safeParse(paramsOf(request).code);
    const kind = pictureKindSchema.safeParse(paramsOf(request).kind);
    // A code or kind that is no code or kind names nothing, as an unknown one does.
    if (!code.success || !kind.success) throw new HttpError(404, 'Not found');
    const { storage } = await tenantOfCode(code.data, request);
    const found = await readPicture(storage, kind.data);
    const small = (request.query as { size?: unknown }).size === String(SMALL_SIDE);
    if (!found) {
      // An icon none is stored for is drawn from the company's colour and name, never cached.
      const doc = isIconKind(kind.data) ? await readConfig(storage, code.data) : null;
      if (!doc || !isIconKind(kind.data)) throw new HttpError(404, 'Not found');
      const side = small && kind.data === 'app-icon' ? SMALL_SIDE : ICON_SIDES[kind.data];
      const drawn = pngOf(
        drawIcon({ name: doc.config.name, code: code.data, colour: doc.config.colour }, side),
        (raw) => deflateSync(raw),
      );
      return reply
        .header('content-type', 'image/png')
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', POLICY)
        .header('cache-control', 'no-cache')
        .send(Buffer.from(drawn));
    }
    const stored = { data: storedPictureOf(found.data) };
    // The phone-app icon's 192-pixel size is asked by `size`; any other kind has the one picture.
    const shown = small && stored.data.small ? stored.data.small : stored.data.picture;
    const image = imageDataUrl(shown)!;
    const asked = (request.query as { v?: unknown }).v;
    return reply
      .header('content-type', `image/${image.type}`)
      .header('x-content-type-options', 'nosniff')
      .header('content-security-policy', POLICY)
      .header('cache-control', asked === found.tag ? FOR_A_YEAR : 'no-cache')
      .send(Buffer.from(shown.slice(shown.indexOf(',') + 1), 'base64'));
  });

  app.put(
    `${ROUTES.pictures}/:kind`,
    { ...forClient, config: { audit: 'config.picture' } },
    async (request) => {
      const who = await signedIn(request);
      // The act alone: a picture's bytes are never in the memo.
      const entry = declare(request, personOf(who), paramsOf(request).kind);
      mustCan(who, 'settings.canEdit');
      // The pictures are Branding's: refused while credo does not show the company that group.
      if (!(await groupIsShown(request.storage, request.tenantId, 'branding')))
        throw new HttpError(403, 'Forbidden');
      const code = request.headers[CLIENT_HEADER] as string;
      await savePicture(request.storage, code, paramsOf(request).kind, request.body, readConfig);
      entry.saved(null, null);
      const doc = await readConfig(request.storage, code);
      if (!doc) throw new HttpError(404, 'Not set up');
      return doc;
    },
  );
}
