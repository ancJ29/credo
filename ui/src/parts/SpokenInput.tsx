import {
  FocusTrap,
  Group,
  Input,
  InputBase,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { IconMicrophone, IconPlayerStopFilled, IconX } from '@tabler/icons-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, WEIGHTS } from '../design-system/tokens';
import {
  isApple,
  type Listener,
  listenerWith,
  type Listening,
  NO_WORDS_MS,
  recognizerIn,
  timerWait,
  type Trying,
  type Why,
} from '../listen';
import { usePhone } from '../usePhone';
import { ActionButton } from '../components/atoms/ActionButton';
import { CardFrame } from '../components/atoms/CardFrame';
import { IconAction } from '../components/atoms/IconAction';
import classes from './SpokenInput.module.css';

/** Below this height of what is in sight the keyboard is open, and the page's own microphone steps aside. */
const LOW = 480;

/** The words of each reason to ask the person what to do. */
const ASKS = {
  permission: 'speak.ask.permission',
  quiet: 'speak.ask.quiet',
  nothing: 'speak.ask.nothing',
  'not-allowed': 'speak.ask.notAllowed',
  'service-not-allowed': 'speak.ask.serviceNotAllowed',
  'audio-capture': 'speak.ask.audioCapture',
  network: 'speak.ask.network',
  'language-not-supported': 'speak.ask.language',
  opening: 'speak.ask.opening',
} as const satisfies Record<Why, string>;

/** The reasons another try cannot help with: the keyboard's press leads at the first such failure. */
const NO_RETRY: readonly Why[] = [
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'language-not-supported',
];

/** The part of the screen in sight, which an iPhone's keyboard shrinks without resizing the page; none where the browser does not say. */
function useInSight(view: Window) {
  const [box, setBox] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const viewport = view.visualViewport;
    if (!viewport) return undefined;
    const read = () => setBox({ height: viewport.height, top: viewport.offsetTop });
    read();
    viewport.addEventListener('resize', read);
    viewport.addEventListener('scroll', read);
    return () => {
      viewport.removeEventListener('resize', read);
      viewport.removeEventListener('scroll', read);
    };
  }, [view]);
  return box;
}

/** The full screen in which the words are said or typed, read back and confirmed. */
function SpokenWindow({
  view,
  title,
  value,
  maxLength,
  listener,
  micRef,
  wordsRef,
  onUse,
  onLeave,
  onBack,
}: {
  view: Window;
  title: string;
  value: string;
  maxLength: number | undefined;
  /** None where the page may not listen: the keyboard's microphone is the way. */
  listener: Listener | null;
  micRef: RefObject<HTMLButtonElement | null>;
  wordsRef: RefObject<HTMLTextAreaElement | null>;
  onUse: (words: string) => void;
  /** Shut by the window's own press: the box as it was. */
  onLeave: () => void;
  /** Shut by the phone's back, which has taken the window's entry of the history already. */
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [trying, setTrying] = useState<Trying | null>(null);
  const [failed, setFailed] = useState<{ why: Why; fails: number } | null>(null);
  /** What the box held as the keyboard was turned to; none before that. */
  const [since, setSince] = useState<string | null>(listener || value ? null : '');
  const [missing, setMissing] = useState(false);
  const run = useRef<Listening | null>(null);
  const inSight = useInSight(view);
  const low = inSight !== null && inSight.height < LOW;
  const apple = isApple(view.navigator);

  const silent = since !== null && draft === since && !trying;
  useEffect(() => {
    if (!silent) return undefined;
    const id = setTimeout(() => setMissing(true), NO_WORDS_MS);
    return () => clearTimeout(id);
  }, [silent]);

  useEffect(() => {
    // the phone locks or another app comes up: the words heard stay, the microphone goes
    const hidden = () => {
      if (view.document.hidden) run.current?.end();
    };
    view.document.addEventListener('visibilitychange', hidden);
    // the phone's back shuts the window, the box as it was
    view.addEventListener('popstate', onBack);
    return () => {
      view.document.removeEventListener('visibilitychange', hidden);
      view.removeEventListener('popstate', onBack);
    };
  }, [view, onBack]);
  useEffect(() => () => run.current?.end(), []);

  /** The microphone is let go and the question taken away: the person has turned to something else. */
  const letGo = () => {
    run.current?.end();
    setFailed(null);
  };
  const listen = () => {
    setFailed(null);
    setSince(null);
    run.current = listener!({
      lang: i18n.language === 'en' ? 'en-US' : 'vi-VN',
      before: draft,
      max: maxLength,
      change: setTrying,
      words: setDraft,
      end: (why, fails) => {
        setTrying(null);
        setFailed(why && { why, fails });
      },
    });
  };
  /** The microphone is let go first: an iPhone's keyboard cannot listen while the page does. */
  const type = () => {
    letGo();
    setSince(draft);
    setMissing(false);
    wordsRef.current?.focus();
  };

  const ask = trying ? trying.ask : (failed?.why ?? null);
  const keyboardFirst = !!failed && (failed.fails > 1 || NO_RETRY.includes(failed.why));
  const board = t(apple ? 'speak.boardIphone' : 'speak.board');
  const status = () => {
    // the question takes the line's place
    if (ask && !low) return '';
    if (trying) return t(`speak.step.${trying.step}`);
    if (silent) return missing ? t(apple ? 'speak.noMicIphone' : 'speak.noMic') : board;
    if (draft.trim()) return t('speak.review');
    return listener && !low ? t('speak.press') : board;
  };
  const micLabel = trying ? t('speak.stop') : draft.trim() ? t('speak.more') : t('speak.mic');

  return createPortal(
    <FocusTrap active>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={classes.window}
        style={inSight ? { height: inSight.height, top: inSight.top } : undefined}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onLeave();
        }}
      >
        <div className={classes.top}>
          <Title order={2} fz="lg" className={classes.title}>
            {title}
          </Title>
          <IconAction
            label={t('speak.close')}
            icon={<IconX size={ICON_SIZES.button} aria-hidden />}
            onClick={onLeave}
          />
        </div>
        <div className={classes.room}>
          <Textarea
            ref={wordsRef}
            aria-label={title}
            data-autofocus={listener ? undefined : true}
            classNames={{
              root: classes.field,
              wrapper: classes.wrapper,
              input: `${classes.words} ${trying ? classes.listening : ''}`,
            }}
            autoComplete="off"
            maxLength={maxLength}
            value={draft}
            onPointerDown={() => {
              if (trying) letGo();
            }}
            onChange={(event) => {
              const typed = event.currentTarget.value;
              letGo();
              setMissing(false);
              setDraft(typed);
            }}
          />
          <Text role="status" ta="center" className={classes.status}>
            {status()}
          </Text>
          {ask && !low && (
            <div role="alert">
              <CardFrame label={t(ASKS[ask])}>
                <Stack gap="xs" p="sm">
                  <Text fw={WEIGHTS.emphasis}>{t(ASKS[ask])}</Text>
                  <Group grow gap="xs">
                    <ActionButton meaning={keyboardFirst ? 'other' : 'main'} wide onClick={listen}>
                      {t('speak.again')}
                    </ActionButton>
                    <ActionButton meaning={keyboardFirst ? 'main' : 'other'} wide onClick={type}>
                      {t('speak.keyboard')}
                    </ActionButton>
                  </Group>
                </Stack>
              </CardFrame>
            </div>
          )}
          {listener && !low && (
            <>
              <UnstyledButton
                ref={micRef}
                data-autofocus
                className={`${classes.mic} ${trying ? classes.on : ''}`}
                aria-label={micLabel}
                onClick={() => (trying ? run.current?.press() : listen())}
              >
                {trying ? (
                  <IconPlayerStopFilled size={ICON_SIZES.mark} aria-hidden />
                ) : (
                  <IconMicrophone size={ICON_SIZES.mark} aria-hidden />
                )}
              </UnstyledButton>
              {!ask && (
                <ActionButton meaning="quiet" wide onClick={type}>
                  {t('speak.keyboard')}
                </ActionButton>
              )}
            </>
          )}
        </div>
        <div className={classes.foot}>
          <ActionButton
            meaning="other"
            wide
            disabled={!draft}
            onClick={() => {
              letGo();
              setDraft('');
            }}
          >
            {t('speak.clear')}
          </ActionButton>
          <ActionButton
            meaning="main"
            wide
            // an emptied box may be confirmed, where it held something
            disabled={!draft.trim() && !value}
            onClick={() => {
              run.current?.end();
              onUse(draft.replace(/\s*\n\s*/g, ' ').trim());
            }}
          >
            {t('speak.use')}
          </ActionButton>
        </div>
      </div>
    </FocusTrap>,
    view.document.body,
  );
}

/** A one-line text box whose words may be said on a phone. Not `spoken`, or wider than a phone, it is Mantine's own box.
 * Else it looks the same with a microphone at its end, and a press opens a full screen titled with its label: the words
 * said or typed, read back and confirmed. Nothing here says what the words are of. */
export function SpokenInput({
  value,
  onChange,
  label,
  'aria-label': ariaLabel,
  placeholder,
  maxLength,
  spoken,
}: {
  value: string;
  onChange: (words: string) => void;
  label?: string;
  'aria-label'?: string;
  placeholder?: string;
  maxLength?: number;
  spoken?: boolean | undefined;
}) {
  const phone = usePhone();
  const boxRef = useRef<HTMLButtonElement>(null);
  const micRef = useRef<HTMLButtonElement>(null);
  const wordsRef = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState<{ view: Window; listener: Listener | null } | null>(null);
  // one function for as long as the input is drawn: the window listens for the phone's back by it
  const [close] = useState(() => () => {
    flushSync(() => setOpen(null));
    boxRef.current?.focus();
  });

  // the window stays through a turn of the phone, so that no word is lost
  if (!spoken || (!phone && !open)) {
    return (
      <TextInput
        label={label}
        aria-label={ariaLabel}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    );
  }

  const name = label ?? ariaLabel ?? '';
  const show = () => {
    const view = boxRef.current!.ownerDocument.defaultView!;
    const make = recognizerIn(view);
    // an entry of its own, so that the phone's back shuts the window and not the page
    view.history.pushState({ ...view.history.state, spoken: true }, '');
    // drawn at once and focused in this same press, or an iPhone's keyboard stays shut
    flushSync(() => setOpen({ view, listener: make && listenerWith({ make, wait: timerWait }) }));
    if (make) micRef.current?.focus();
    else {
      const words = wordsRef.current!;
      words.focus();
      words.setSelectionRange(words.value.length, words.value.length);
    }
  };
  const leave = () => {
    const view = open!.view;
    close();
    view.history.back();
  };

  return (
    <>
      <InputBase
        component="button"
        type="button"
        multiline
        ref={boxRef}
        label={label}
        aria-label={value ? `${name}: ${value}` : name}
        aria-haspopup="dialog"
        classNames={{ input: classes.box }}
        rightSection={<IconMicrophone size={ICON_SIZES.field} aria-hidden />}
        rightSectionPointerEvents="none"
        onClick={show}
      >
        {value || <Input.Placeholder>{placeholder}</Input.Placeholder>}
      </InputBase>
      {open && (
        <SpokenWindow
          view={open.view}
          title={name}
          value={value}
          maxLength={maxLength}
          listener={open.listener}
          micRef={micRef}
          wordsRef={wordsRef}
          onUse={(words) => {
            onChange(words);
            leave();
          }}
          onLeave={leave}
          onBack={close}
        />
      )}
    </>
  );
}
