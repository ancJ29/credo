import {
  clientCodeSchema,
  type ConfigDoc,
  type Language,
  normaliseClientCode,
  normalisePhone,
  picksTable,
  type TrackedOrder,
  type TrackedReply,
  trackingHandle,
} from '@credo/shared';
import { Box, Group, Stack, Text, Title } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { type Api, ApiError } from '../api';
import { BEFORE_CONFIG } from '../brand';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { type LineRow, LineRows } from '../components/atoms/LineRows';
import { PicksTable } from '../components/molecules/PicksTable';
import { BrandBand } from '../components/molecules/BrandBand';
import { PageFoot } from '../components/organisms/PageFoot';
import { PageHeader } from '../components/organisms/PageHeader';
import { PageState } from '../components/organisms/PageState';
import { shortDay, weekdayShort } from '../day';
import { ICON_SIZES, SPACING, TOKENS, TYPE, WIDTHS } from '../design-system/tokens';
import { type Look, Providers } from '../frame/Providers';
import { lineParts } from '../lineParts';
import { drawnLogos } from '../logoSet';
import { numberOf } from '../number';
import { useLoad } from '../page';
import { DotParts } from '../parts/DotParts';
import { makeQueryClient } from '../queries';
import { usePullMark } from '../usePull';

/** The lines of an order drawn before "Xem thêm". */
const LINES_FIRST = 5;

type Props = { api: Api; test?: boolean | undefined; look?: Look | undefined };

/** What the address holds: the company its `client-code` names, and what follows `#`, the link's own handle. Each
 * is null where the address holds none that reads. */
function useLinkAddress() {
  const { search, hash } = useLocation();
  const code = clientCodeSchema.safeParse(
    normaliseClientCode(new URLSearchParams(search).get('client-code') ?? ''),
  );
  const handle = hash.slice(1);
  return {
    code: code.success ? code.data : null,
    handle: trackingHandle(handle) ? handle : null,
  };
}

/**
 * A customer's own orders, by the private link they were sent: the company's name, where each unfinished order
 * stands and what is in it, and one press that calls the shop. It only reads, needs no sign-in and touches nothing
 * the device keeps, so a phone signed in as staff stays signed in. It reads again as it comes back into view and on a
 * pull. A link that opens nothing says so, whatever the reason.
 */
export function TrackPage(props: Props) {
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <Linked {...props} />
    </QueryClientProvider>
  );
}

/** The company the link names, which the page is drawn as. */
function Linked({ api, test, look }: Props) {
  const { code, handle } = useLinkAddress();
  const shop = useLoad(
    ['track-shop', code],
    () => api.getTrackedShop(code!).then((doc) => ({ doc }), unknownAsNone),
    NOBODY,
    { enabled: code !== null },
  );
  const doc = shop.data?.doc ?? null;
  const colour = doc?.config.colour ?? BEFORE_CONFIG.colour;
  const language = doc?.config.defaultLanguage ?? BEFORE_CONFIG.language;
  const name = doc?.config.name;
  useEffect(() => {
    if (name !== undefined) document.title = name;
  }, [name]);
  return (
    <Providers colour={colour} language={language} test={test} {...look}>
      {code === null || (shop.data && !doc) ? (
        <Stack p="md" align="center">
          <Refused />
        </Stack>
      ) : doc ? (
        <Orders
          key={`${code}#${handle ?? ''}`}
          api={api}
          code={code}
          handle={handle}
          doc={doc}
          language={language}
        />
      ) : shop.status === 'failed' ? (
        <Stack p="md" align="center">
          <Failed onRetry={shop.reload} />
        </Stack>
      ) : (
        <PageState state="loading" />
      )}
    </Providers>
  );
}

/** The company's settings are public: nobody is signed in to be signed out. */
const NOBODY = { onSignedOut: () => undefined };

/** A code that names no company is an answer, not a failure to read one. */
function unknownAsNone(error: unknown): { doc: null } {
  if (error instanceof ApiError && error.status === 404) return { doc: null };
  throw error;
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <PageState state="failed" onRetry={onRetry}>
      {t('track.loadFailed')}
    </PageState>
  );
}

function Refused() {
  const { t } = useTranslation();
  return (
    <PageState state="nothing" title={t('track.refused')}>
      {t('track.askAgain')}
    </PageState>
  );
}

function Orders({
  api,
  code,
  handle,
  doc,
  language,
}: {
  api: Api;
  code: string;
  handle: string | null;
  doc: ConfigDoc;
  language: Language;
}) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState(handle === null);
  const orders = useLoad<TrackedReply>(
    ['track', code, handle],
    () => api.getTracked(code, handle!),
    // turned off or run out: what was read is not shown any more
    { onSignedOut: () => setRefused(true) },
    { again: true, enabled: !refused },
  );
  const pulling = usePullMark(orders.check, !refused, t('common.copyRefresh'));
  const { config, pictures } = doc;
  const phone = config.customerTracking?.phone;
  const data = refused ? null : orders.data;
  return (
    <Box>
      <BrandBand
        name={config.name}
        formatted={config.formattedName}
        logo={pictures.logo?.address}
        drawn={drawnLogos(config.name, config.colour, code, config.markLetters).logo}
      />
      {pulling}
      {/* a carrier's code is one long word: it breaks rather than widening the phone's page */}
      <Stack gap="md" p="md" maw={WIDTHS.column} mx="auto" style={{ overflowWrap: 'anywhere' }}>
        {refused ? (
          <Refused />
        ) : data === null ? (
          orders.status === 'failed' ? (
            <Failed onRetry={orders.reload} />
          ) : (
            <PageState state="loading" />
          )
        ) : (
          <>
            {/* what is drawn is from before: it never stands unmarked */}
            {orders.checkFailed && <Failed onRetry={() => void orders.check()} />}
            <Title order={1} size="lg">
              {t('track.ofName', { name: data.customer })}
            </Title>
            {data.orders.length === 0 ? (
              <PageState state="nothing" title={t('track.none')} />
            ) : (
              <Stack gap={0}>
                {data.orders.map((order, at) => (
                  <Order
                    key={order.number}
                    order={order}
                    language={language}
                    open={at === 0}
                    last={at === data.orders.length - 1}
                  />
                ))}
              </Stack>
            )}
          </>
        )}
      </Stack>
      {phone && (
        // from 768 under the page's column and no wider; a phone's foot is pinned across the screen
        <Box maw={WIDTHS.column} mx="auto" px="md">
          <PageFoot
            main={
              <ActionButton
                meaning="main"
                tall
                wide
                icon={<IconPhone size={ICON_SIZES.button} />}
                href={`tel:${normalisePhone(phone)}`}
              >
                {t('track.callShop')}
              </ActionButton>
            }
          />
        </Box>
      )}
    </Box>
  );
}

/** A phrase that a line never breaks inside. */
const whole = (phrase: string) => phrase.replaceAll(' ', '\u00a0');

/** Where an order stands, in the words of the customer's page: its two parts, the place and, where one is, the day to
 * come or where the rest of an order given in part is. */
function useStanding({ stage, rest, on, carrier }: TrackedOrder, language: Language): string[] {
  const { t } = useTranslation();
  if (stage === 'delivered') return [t('track.delivered', { day: shortDay(on!) })];
  const said = {
    received: () => t('track.received'),
    waiting: () => t('track.waiting'),
    waitingPart: () => t('track.waitingPart'),
    onTheWay: () => t('track.onTheWay'),
    onTheWayPart: () => t('track.onTheWayPart'),
    carrier: () => t('track.carrier', { carrier }),
    part: () => t('track.part'),
  }[stage]();
  // the day never parts from its weekday
  const day = on === undefined ? undefined : whole(weekdayShort(on, language));
  if (rest) {
    const some = rest === 'someWaiting' || rest === 'someOnTheWay';
    if (rest === 'onTheWay' || rest === 'someOnTheWay') {
      return [said, t(some ? 'track.someOnTheWay' : 'track.restOnTheWay')];
    }
    if (day === undefined) return [said, t(some ? 'track.someWaiting' : 'track.restWaiting')];
    // the rest's line is too long for one: it breaks before "dự kiến", which stays with its day
    const due = whole(t('track.dueAfter', { day }));
    return [said, t(some ? 'track.someDue' : 'track.restDue', { due })];
  }
  return day === undefined ? [said] : [said, t('track.due', { day })];
}

/** One order: the first drawn open under where it stands, the others folded to that and their number and day. */
function Order({
  order,
  language,
  open,
  last,
}: {
  order: TrackedOrder;
  language: Language;
  open: boolean;
  last: boolean;
}) {
  const { t } = useTranslation();
  const standing = useStanding(order, language);
  const ordered = t('track.ordered', { day: shortDay(order.day) });
  const heading = standing.length > 1 ? <DotParts parts={standing} /> : undefined;
  // its parts read apart where the dot is not heard
  const name = standing.join(', ');
  if (open) {
    return (
      <Stack gap={SPACING.xs} pb="md">
        <PageHeader title={name} heading={heading} />
        <Group justify="space-between" gap="xs">
          <Text span style={TOKENS.codeFace}>
            {order.number}
          </Text>
          <Text span {...TYPE.caption}>
            {ordered}
          </Text>
        </Group>
        <Goods order={order} language={language} />
      </Stack>
    );
  }
  return (
    <Fold title={name} heading={heading} line={`${order.number} · ${ordered}`} last={last}>
      <Stack gap={SPACING.xs}>
        <Text {...TYPE.caption}>{lineParts([order.number, ordered])}</Text>
        <Goods order={order} language={language} />
      </Stack>
    </Fold>
  );
}

/** What is in an order: the carrier's code, the lines (the first five until asked), else the customer's own words. */
function Goods({ order, language }: { order: TrackedOrder; language: Language }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const figure = (quantity: number) => numberOf(quantity, language);
  const rows: LineRow[] = order.lines.slice(0, all ? undefined : LINES_FIRST).map((line, at) => ({
    key: String(at),
    name: line.name,
    figure: `${figure(line.quantity)} ${line.unit}`,
    line:
      line.delivered === undefined
        ? undefined
        : t('track.came', { came: figure(line.delivered), all: figure(line.quantity) }),
    picks: line.picks && <PicksTable table={picksTable(line.picks, language)} />,
  }));
  const rest = order.lines.length - rows.length;
  return (
    <>
      {order.stage === 'part' && order.carrier && (
        <Text>{t('track.carrier', { carrier: order.carrier })}</Text>
      )}
      {order.code && <Text>{t('track.code', { code: order.code })}</Text>}
      {rows.length > 0 && <LineRows rows={rows} />}
      {rest > 0 && (
        <Group>
          <ActionButton meaning="other" onClick={() => setAll(true)}>
            {t('track.more', { count: rest })}
          </ActionButton>
        </Group>
      )}
      {order.message !== undefined && (
        <Text style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{order.message}</Text>
      )}
    </>
  );
}
