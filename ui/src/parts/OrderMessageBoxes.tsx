import { MESSAGE_MAX, MESSAGE_PHOTOS_MAX, type OrderDoc } from '@credo/shared';
import { Grid, Stack, Text, Textarea } from '@mantine/core';
import { IconCamera, IconClipboard, IconPhoto } from '@tabler/icons-react';
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Fold } from '../components/atoms/Fold';
import { QuickActs, type QuickAct } from '../components/atoms/QuickActs';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { FormMessage } from '../components/molecules/FormMessage';
import { CAMERA_QUERY, ICON_SIZES, TYPE } from '../design-system/tokens';
import { newId } from '../ids';
import { photoStoreOf, shrinkOf } from '../orderPhotos';
import type { PageProps } from '../page';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { MessagePhotos, UnsentPhotos } from './MessagePhotos';
import { MessageContent } from './OrderMessage';
import { PhotoSquares } from './PhotoSquares';
import { useMessagePhotos } from './useMessagePhotos';

/** The switch "no products" and what the customer sent, their words and their photos, as the order form holds them.
 * Offered where the company takes such orders, or the order already is one or holds a message: everyone else's form is
 * as it was. */
export function useOrderMessage(
  page: PageProps,
  doc: OrderDoc | null,
  start: { noLines: boolean; message: string; photos: readonly string[] },
) {
  /** A company that takes no orders by message reads what the order holds, so what was typed on the device while it
   * did is left. */
  const given = page.byMessage === true;
  const [noLines, setNoLines] = useState(start.noLines);
  const [message, setMessage] = useState(given ? start.message : (doc?.record.message?.text ?? ''));
  const [photos, setPhotos] = useState<readonly string[]>(
    given ? start.photos : (doc?.record.message?.photos ?? []),
  );
  /** How many photos the box holds or is making: what the next one is counted against. */
  const count = useRef(photos.length);
  /** The photos being made small. */
  const [making, setMaking] = useState(0);
  const [unusable, setUnusable] = useState(false);
  const saved = doc?.record.message?.photos ?? [];
  const sent = useMessagePhotos(
    page,
    doc && saved.length > 0 ? { order: doc.record.id } : null,
    photos,
  );
  const offered =
    given || doc?.record.lines.length === 0 || doc?.record.message !== undefined || start.noLines;

  /** Pictures taken, chosen, pasted or dropped: each made small and kept on the device, up to the limit. */
  const add = async (files: readonly File[]) => {
    const taken = files.slice(0, MESSAGE_PHOTOS_MAX - count.current);
    if (taken.length === 0) return;
    setUnusable(false);
    count.current += taken.length;
    setMaking((n) => n + taken.length);
    // one after another, so that they stay in the order they were chosen
    for (const file of taken) {
      try {
        const picture = await shrinkOf(page)(file);
        const id = newId();
        await photoStoreOf(page).put(id, picture);
        setPhotos((held) => [...held, id]);
      } catch {
        count.current -= 1;
        setUnusable(true);
      }
      setMaking((n) => n - 1);
    }
  };
  const remove = (id: string) => {
    count.current -= 1;
    setPhotos((held) => held.filter((one) => one !== id));
    // one the saved order names stays on the device: the edit may still be let go
    if (!saved.includes(id)) void photoStoreOf(page).remove(id);
  };
  /** The photos of a newer version of the order, taken into the box. */
  const follow = (next: readonly string[]) => {
    count.current = next.length;
    setUnusable(false);
    setPhotos(next);
  };

  return {
    noLines,
    setNoLines,
    message,
    setMessage,
    photos,
    follow,
    add,
    remove,
    making,
    unusable,
    squares: [
      ...photos.map((id) => ({
        id,
        src: sent.local[id] ?? sent.urls[id],
        busy: sent.reading && !sent.local[id],
      })),
      ...Array.from({ length: making }, (_, n) => ({ id: `making-${n}`, busy: true })),
    ],
    again: sent.again,
    page,
    /** The saved draft these are of, and how many of its photos did not go from this device: a confirmed order names
     * none that did not. */
    orderId: doc?.record.state === 'draft' ? doc.record.id : undefined,
    /** What the order itself holds. */
    held: doc?.record.message,
    id: doc?.record.id,
    saved,
    unsent: sent.reading
      ? 0
      : saved.filter((id) => photos.includes(id) && sent.local[id] && !sent.urls[id]).length,
    offered,
  };
}
type MessageState = ReturnType<typeof useOrderMessage>;

/** What a message holds, as the grey line of its fold and the last stage say it: its lines and its photos; none for
 * none. */
export function heldMessage(t: TFunction, message: string, photos: number) {
  const lines = message.trim() === '' ? 0 : message.trim().split('\n').length;
  const said = [
    lines === 0
      ? ''
      : t(lines === 1 ? 'orders.messageLinesOne' : 'orders.messageLines', { count: lines }),
    photos === 0
      ? ''
      : t(photos === 1 ? 'orders.photosCountOne' : 'orders.photosCount', { count: photos }),
  ].filter(Boolean);
  return said.length === 0 ? undefined : said.join(', ');
}

/** The image files a paste or a drop carries: its files, else the items that are files. */
function picturesOf(data: DataTransfer | null) {
  if (!data) return [];
  const files = data.files.length
    ? [...data.files]
    : [...data.items].flatMap((item) => (item.kind === 'file' ? [item.getAsFile()!] : []));
  return files.filter((file) => file.type.startsWith('image/'));
}

/** The box the customer's words are typed or pasted into and their photos, with the presses that read the clipboard
 * (where the browser has one to read, a secure page alone), take a picture (a phone) and choose some. A picture pasted
 * anywhere on the page, or dropped on the block, is added while the block is open. */
export function MessageBox({
  state,
  labelled,
}: {
  state: MessageState;
  /** The box says its own name; in a fold the fold's title does. */
  labelled: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const camera = useMatches(null, CAMERA_QUERY);
  const { message, setMessage, add } = state;
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<HTMLTextAreaElement | null>(null);
  const [take, setTake] = useState<HTMLInputElement | null>(null);
  const [choose, setChoose] = useState<HTMLInputElement | null>(null);
  const [said, setSaid] = useState<'orders.pasteDenied' | 'orders.pasteNothing' | null>(null);
  /** The words were longer than a message holds, whichever way they came: the end was left out, and is said so. */
  const [cut, setCut] = useState(false);
  const full = state.photos.length + state.making >= MESSAGE_PHOTOS_MAX;
  const type = (text: string) => {
    setCut(text.length > MESSAGE_MAX);
    setMessage(text.slice(0, MESSAGE_MAX));
  };
  // listening anew at each draw, so that a paste is counted against the box as it stands
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      // the files are taken at once: the event's data is gone after a wait
      const files = picturesOf(event.clipboardData);
      // a closed fold takes nothing, and a window over the form pastes into itself
      const fold = root.current!.closest('[data-fold-item]');
      const elsewhere = (event.target as Element | null)?.closest?.('[role="dialog"]');
      if (files.length === 0 || (fold && !fold.hasAttribute('data-active')) || elsewhere) return;
      event.preventDefault();
      void add(files);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  });
  const drop = (event: DragEvent) => {
    const files = picturesOf(event.dataTransfer);
    if (files.length === 0) return;
    event.preventDefault();
    void add(files);
  };
  /** A picture is added; a text goes into the box at the cursor, over what is chosen in it. */
  const paste = () => {
    setSaid(null);
    // the read is asked at once in the press: a browser gives the clipboard to a press alone
    navigator.clipboard
      .read()
      .then(async (items) => {
        const files: File[] = [];
        let text = '';
        for (const item of items) {
          const image = item.types.find((one) => one.startsWith('image/'));
          if (image) {
            const blob = await item.getType(image);
            files.push(new File([blob], 'pasted', { type: image }));
          } else if (item.types.includes('text/plain')) {
            text += await (await item.getType('text/plain')).text();
          }
        }
        if (files.length === 0 && text === '') return setSaid('orders.pasteNothing');
        if (text !== '') {
          const node = box!;
          type(
            node.value.slice(0, node.selectionStart) + text + node.value.slice(node.selectionEnd),
          );
        }
        await add(files);
      })
      .catch((error: unknown) =>
        setSaid(
          (error as Error).name === 'NotAllowedError'
            ? 'orders.pasteDenied'
            : 'orders.pasteNothing',
        ),
      );
  };
  const picked = (input: HTMLInputElement) => {
    void add([...input.files!]);
    // the same file chosen again is a change again
    input.value = '';
  };
  const acts: QuickAct[] = [
    ...(typeof navigator.clipboard?.read === 'function'
      ? [
          {
            key: 'paste',
            label: t('orders.paste'),
            icon: <IconClipboard size={ICON_SIZES.button} />,
            onClick: paste,
          },
        ]
      : []),
    ...(!full && camera
      ? [
          {
            key: 'take',
            label: t('orders.photoTake'),
            icon: <IconCamera size={ICON_SIZES.button} />,
            onClick: () => take!.click(),
          },
        ]
      : []),
    ...(!full
      ? [
          {
            key: 'choose',
            label: t('orders.photoChoose'),
            icon: <IconPhoto size={ICON_SIZES.button} />,
            onClick: () => choose!.click(),
          },
        ]
      : []),
  ];
  const words = (
    <Stack gap="xs">
      <Textarea
        ref={setBox}
        label={labelled ? t('orders.message') : undefined}
        aria-label={labelled ? undefined : t('orders.message')}
        placeholder={t('orders.messageBox')}
        autosize
        minRows={6}
        maxRows={12}
        value={message}
        error={cut ? t('orders.messageCut', { max: MESSAGE_MAX }) : undefined}
        onChange={(event) => type(event.currentTarget.value)}
      />
      {acts.length > 0 && <QuickActs label={t('orders.message')} acts={acts} />}
      {said && <FormMessage kind="warning">{t(said)}</FormMessage>}
    </Stack>
  );
  const pictures = (
    <Stack gap="xs">
      <PhotoSquares
        across={phone ? 3 : 4}
        photos={state.squares}
        onRemove={state.remove}
        onRetry={state.again}
      />
      {state.orderId !== undefined && (
        <UnsentPhotos
          page={state.page}
          orderId={state.orderId}
          ids={state.saved}
          unsent={state.unsent}
          onSent={state.again}
        />
      )}
      {full && <Text {...TYPE.caption}>{t('orders.photosFull', { max: MESSAGE_PHOTOS_MAX })}</Text>}
      {state.unusable && <FormMessage kind="warning">{t('orders.photoUnreadable')}</FormMessage>}
    </Stack>
  );
  return (
    <div ref={root} onDrop={drop} onDragOver={(event) => event.preventDefault()}>
      <input
        ref={setTake}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        data-take
        onChange={(event) => picked(event.currentTarget)}
      />
      <input
        ref={setChoose}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-choose
        onChange={(event) => picked(event.currentTarget)}
      />
      {phone ? (
        <Stack gap="xs">
          {words}
          {pictures}
        </Stack>
      ) : (
        <Grid>
          <Grid.Col span={{ base: 12, md: 7 }}>{words}</Grid.Col>
          <Grid.Col span={{ base: 12, md: 5 }}>{pictures}</Grid.Col>
        </Grid>
      )}
    </div>
  );
}

/** The products' part of the order form: the switch at its top and, on, the message in the place of the boxes
 * (`children`), which keep what was typed; off, the boxes and the message in a closed fold under them. */
export function OrderMessageBoxes({
  state,
  ruledAbove,
  children,
}: {
  state: MessageState;
  /** The products above end with a line at the width drawn, so the closed fold draws none of its own. */
  ruledAbove: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { noLines, setNoLines, message, photos, offered, held, page, orderId } = state;
  if (!offered) return children;
  /** The box, or where the company takes no such orders what the order holds, to read; none for neither. */
  const block = (labelled: boolean) => {
    if (page.byMessage === true) return <MessageBox state={state} labelled={labelled} />;
    return (
      held && (
        <MessageContent
          message={held}
          photos={
            <MessagePhotos page={page} of={{ order: state.id! }} ids={held.photos} send={orderId} />
          }
        />
      )
    );
  };
  return (
    <Stack gap="md">
      <SettingSwitch
        label={t('orders.noProducts')}
        start={phone}
        checked={noLines}
        onChange={setNoLines}
      />
      {noLines ? (
        block(true)
      ) : (
        <>
          {children}
          {(page.byMessage === true || held) && (
            <Fold
              title={t('orders.message')}
              titleProps={TYPE.rowTitle}
              line={heldMessage(t, message, photos.length)}
              first={ruledAbove}
            >
              {block(false)}
            </Fold>
          )}
        </>
      )}
    </Stack>
  );
}
