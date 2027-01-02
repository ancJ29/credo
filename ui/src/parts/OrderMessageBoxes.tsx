import { MESSAGE_MAX, MESSAGE_PHOTOS_MAX } from '@credo/shared';
import { Grid, Stack, Text, Textarea } from '@mantine/core';
import { IconCamera, IconClipboard, IconPhoto } from '@tabler/icons-react';
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { BROWSER } from '../browser';
import { Caption } from '../components/atoms/Caption';
import { QuickActs, type QuickAct } from '../components/atoms/QuickActs';
import { FormMessage } from '../components/molecules/FormMessage';
import { CAMERA_QUERY, ICON_SIZES, PRESS, TYPE } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { hasWords, picturesOf, wordsWin } from './clipboard';
import { HoldForm, isClosed } from './HoldForm';
import { MessagePhotos, UnsentPhotos } from './MessagePhotos';
import { MessageContent } from './OrderMessage';
import { PhotoSquares } from './PhotoSquares';
import { SpokenArea } from './SpokenInput';
import spoken from './SpokenInput.module.css';
import type { MessageState } from './useOrderMessage';

/** What a message holds, as the grey line of its fold says it: its lines and its photos; none for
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

/** Where the browser's own paste puts words: a box that takes text, not a switch or a press. */
const inTextBox = (target: EventTarget | null) =>
  target instanceof Element &&
  target.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="file"])');

/** The box the customer's words are typed or pasted into and their photos, with the presses that read the clipboard
 * (where the browser has one to read, a secure page alone), take a picture (a phone) and choose some. A picture pasted
 * anywhere on the page, or dropped on the block, is added while the block is open and the form is not closed. Words
 * pasted, with a picture or without, go by the browser into the text box in hand, and with none in hand to the end of
 * this box, on a line of their own; those that come with a picture are taken in its place (`clipboard.ts`). Where the
 * company ticked it, a phone's box has a microphone at its end, which opens the window the words are said in. */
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
  /** What the last press of "Dán" came to, until something gets in. */
  const [said, setSaid] = useState<
    | 'orders.pasteDenied'
    | 'orders.pasteDeniedOrHold'
    | 'orders.pasteDeniedHold'
    | 'orders.pasteDeniedKeys'
    | 'orders.pasteNothing'
    | 'orders.pasteFailed'
    | null
  >(null);
  /** The words were longer than a message holds, whichever way they came: the end was left out, and is said so. */
  const [cut, setCut] = useState(false);
  /** A read of the clipboard shows the browser's own small "Paste": said before the press, while nothing is in. */
  const twice = BROWSER.asksToPaste && message.trim() === '' && state.squares.length === 0 && !said;
  const full = state.photos.length + state.making >= MESSAGE_PHOTOS_MAX;
  const type = (text: string) => {
    setSaid(null);
    setCut(text.length > MESSAGE_MAX);
    setMessage(text.slice(0, MESSAGE_MAX));
  };
  const addPictures = (files: File[]) => {
    setSaid(null);
    void add(files);
  };
  /** A text goes into the box at the cursor, over what is chosen in it. */
  const insert = (text: string) => {
    const node = box!;
    type(node.value.slice(0, node.selectionStart) + text + node.value.slice(node.selectionEnd));
  };
  /** A text goes to the end of the box, on a new line where it holds something. */
  const append = (text: string) => {
    const gap = message === '' || message.endsWith('\n') ? '' : '\n';
    type(message + gap + text);
  };
  // listening anew at each draw, so that a paste is counted against the box as it stands
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      // the files are taken at once: the event's data is gone after a wait
      const files = picturesOf(event.clipboardData);
      // a closed fold takes nothing, and a window over the form pastes into itself
      const fold = root.current!.closest('[data-fold-item]');
      const elsewhere = (event.target as Element | null)?.closest?.('[role="dialog"]');
      if ((fold && !fold.hasAttribute('data-active')) || elsewhere || isClosed(root.current!))
        return;
      // an event can come with no data at all
      const words = !!event.clipboardData && wordsWin(event.clipboardData, files);
      if (files.length === 0 && !words) return;
      if (words && inTextBox(event.target)) return;
      event.preventDefault();
      if (words) append(event.clipboardData.getData('text/plain'));
      else addPictures(files);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  });
  const drop = (event: DragEvent) => {
    const files = picturesOf(event.dataTransfer);
    if (files.length === 0) return;
    // taken over even where nothing is added: the browser would open the file in the page's place
    event.preventDefault();
    if (!isClosed(root.current!)) addPictures(files);
  };
  /** "Dán": words go into the box; a picture with no words is added. Refused by the browser, the box takes the cursor
   * where it stood, for the browser's own paste, and the sentence names the way by what the browser does. */
  const paste = () => {
    setSaid(null);
    // the read is asked at once in the press: a browser gives the clipboard to a press alone
    navigator.clipboard
      .read()
      .then(async (items) => {
        const files: File[] = [];
        let text = '';
        for (const item of items) {
          if (item.types.includes('text/plain')) {
            text += await (await item.getType('text/plain')).text();
          }
          const image = item.types.find((one) => one.startsWith('image/'));
          if (image) {
            const blob = await item.getType(image);
            files.push(new File([blob], 'pasted', { type: image }));
          }
        }
        if (files.length === 0 && text === '') return setSaid('orders.pasteNothing');
        if (files.length === 0 || hasWords(text)) insert(text);
        else await add(files);
      })
      .catch((error: unknown) => {
        if ((error as Error).name !== 'NotAllowedError') return setSaid('orders.pasteFailed');
        box!.focus({ preventScroll: true });
        const touch = !BROWSER.computer;
        if (BROWSER.asksToPaste)
          return setSaid(touch ? 'orders.pasteDeniedOrHold' : 'orders.pasteDenied');
        setSaid(touch ? 'orders.pasteDeniedHold' : 'orders.pasteDeniedKeys');
      });
  };
  const picked = (input: HTMLInputElement) => {
    addPictures([...input.files!]);
    // the same file chosen again is a change again
    input.value = '';
  };
  const reads = typeof navigator.clipboard?.read === 'function';
  const acts: QuickAct[] = [
    ...(reads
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
  /** The box and its presses, `microphone` at the box's end where there is one. */
  const words = (microphone: ReactNode) => (
    <Stack gap="xs">
      <Textarea
        ref={setBox}
        label={labelled ? t('orders.message') : undefined}
        aria-label={labelled ? undefined : t('orders.message')}
        placeholder={t('orders.messageBox')}
        autosize
        minRows={3}
        maxRows={12}
        value={message}
        error={cut ? t('orders.messageCut', { max: MESSAGE_MAX }) : undefined}
        onChange={(event) => type(event.currentTarget.value)}
        {...(microphone
          ? {
              rightSection: microphone,
              rightSectionWidth: PRESS,
              classNames: { section: spoken.end },
            }
          : {})}
      />
      {acts.length > 0 && <QuickActs label={t('orders.message')} acts={acts} />}
      {reads && twice && <Caption>{t('orders.pasteTwice')}</Caption>}
      {said && <FormMessage kind="warning">{t(said)}</FormMessage>}
    </Stack>
  );
  const pictures = (
    <Stack gap="xs">
      <PhotoSquares
        api={state.page.api}
        across={phone ? 3 : 4}
        photos={state.squares}
        onRemove={state.remove}
        onRetry={state.again}
        failed={state.failed}
        gone={state.gone}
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
    // outside the width's own layout, so that the window stays through a turn of the phone
    <SpokenArea
      name={t('orders.message')}
      value={message}
      onChange={type}
      maxLength={MESSAGE_MAX}
      spoken={state.page.speaksMessage}
    >
      {(microphone) => (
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
              {words(microphone)}
              {pictures}
            </Stack>
          ) : (
            <Grid>
              <Grid.Col span={{ base: 12, md: 7 }}>{words(microphone)}</Grid.Col>
              <Grid.Col span={{ base: 12, md: 5 }}>{pictures}</Grid.Col>
            </Grid>
          )}
        </div>
      )}
    </SpokenArea>
  );
}

/** The order's whole form, closed from the press until the save ends (`saving`), where it has photos to send. */
export const messageHold = (state: MessageState, saving: boolean, form: ReactNode) => (
  <HoldForm page={state.page} closed={saving && state.sends}>
    {form}
  </HoldForm>
);

/** The products' part of the order form: what the customer sent, open over the products (`children`); where the
 * company takes no such orders, what the order holds, to read. */
export function OrderMessageBoxes({
  state,
  children,
}: {
  state: MessageState;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { offered, held, page, orderId } = state;
  if (!offered) return children;
  return (
    <Stack gap="md">
      {page.byMessage === true ? (
        <MessageBox state={state} labelled />
      ) : (
        held && (
          <Stack gap="xs">
            <Text {...TYPE.rowTitle}>{t('orders.message')}</Text>
            <MessageContent
              message={held}
              photos={
                <MessagePhotos
                  page={page}
                  of={{ order: state.id! }}
                  ids={held.photos}
                  send={orderId}
                />
              }
            />
          </Stack>
        )
      )}
      {children}
    </Stack>
  );
}
