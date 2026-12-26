import { isHexColour, logoIsValid, type PictureKind, pictureIsValid } from '@credo/shared';
import { ColorInput, Stack, Text, TextInput } from '@mantine/core';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Caption } from '../components/atoms/Caption';
import { Dialog } from '../components/organisms/Dialog';
import { WIDTHS } from '../design-system/tokens';
import { logoLetter, logoSet, svgUrl } from '../logoSet';
import type { SetEnd, SetPicture } from '../groupPage';
import { markLetter } from '../markLetter';
import { BrandPreview } from './BrandPreview';
import { ColourButtons } from './ColourButtons';
import { IconPreview } from './IconPreview';
import classes from './settings.module.css';

/** The words that name each picture of the set, and of a save that stopped. */
const NAMES = {
  logo: 'settings.logo',
  'logo-on-colour': 'settings.logoOnColour',
  'tab-icon': 'settings.tabIcon',
  'app-icon': 'settings.appIcon',
} as const satisfies Record<PictureKind, string>;
const STOPPED = {
  failed: 'settings.saveFailed',
  refused: 'settings.saveRefused',
  conflict: 'settings.conflict',
} as const;

/** The window that makes a company's set of logos from one letter and one colour: both start from the company's (the first of its mark's letters or of its name, its brand colour) and change the set alone, never the brand colour; the set is shown as the header, the sign-in card, the tab and the phone's home screen will wear it, and one act saves the four pictures one after another. A save that stops says which picture was not saved and keeps the window, and the next press sends only those not yet saved. */
export function LogoMaker({
  opened,
  onClose,
  name,
  letters,
  brand,
  whiteHeader,
  replaces,
  save,
  draw,
}: {
  opened: boolean;
  onClose: () => void;
  name: string;
  /** The letters the company typed for its mark, where it did: the set starts from the first. */
  letters?: string;
  /** The page's brand colour: the colour the set starts from, and the header's in the preview. */
  brand: string;
  whiteHeader: boolean;
  /** Whether the company has pictures that the set will replace. */
  replaces: boolean;
  save: (set: SetPicture[]) => Promise<SetEnd>;
  draw: (drawing: string, side: number) => Promise<string>;
}) {
  const { t } = useTranslation();
  const codeId = useId();
  const [typed, setTyped] = useState([...markLetter(name, letters)][0] ?? '');
  const [colour, setColour] = useState(brand);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  /** The pictures of this letter and colour already saved: a change of either starts the set again. */
  const [done, setDone] = useState<PictureKind[]>([]);
  const letter = logoLetter(typed);
  const shade = isHexColour(colour) ? colour : brand;
  const set = logoSet(letter ?? 'A', shade);

  const change = (apply: () => void) => {
    apply();
    setDone([]);
    setProblem(undefined);
  };

  async function makeSet() {
    if (letter === null) return;
    setBusy(true);
    setProblem(undefined);
    const drawn = logoSet(letter, shade);
    let set: SetPicture[];
    try {
      set = [
        { kind: 'logo', picture: svgUrl(drawn.logo) },
        { kind: 'logo-on-colour', picture: svgUrl(drawn.onColour) },
        { kind: 'tab-icon', picture: await draw(drawn.tab, 64) },
        {
          kind: 'app-icon',
          picture: await draw(drawn.app, 512),
          small: await draw(drawn.app, 192),
        },
      ];
    } catch {
      setBusy(false);
      return setProblem(t('settings.logoMaker.drawFailed'));
    }
    const whole = set.every(
      ({ kind, picture, small }) =>
        logoIsValid(picture) &&
        (small === undefined || logoIsValid(small)) &&
        pictureIsValid(kind, picture, small),
    );
    if (!whole) {
      setBusy(false);
      return setProblem(t('settings.logoMaker.tooLarge'));
    }
    const end = await save(set.filter(({ kind }) => !done.includes(kind)));
    setDone((was) => [...was, ...end.saved]);
    setBusy(false);
    if (end.stopped)
      setProblem(
        `${t('settings.logoMaker.notSaved', { picture: t(NAMES[end.stopped.kind]) })} ${t(STOPPED[end.stopped.outcome])}`,
      );
    else onClose();
  }

  return (
    <Dialog
      opened={opened}
      onClose={onClose}
      title={t('settings.logoMaker.title')}
      problem={problem}
      hold={busy}
      wide
      acts={{
        others: [{ label: t('parts.cancel'), onClick: onClose, disabled: busy }],
        main: {
          label: t('settings.logoMaker.use'),
          onClick: () => void makeSet(),
          busy,
          disabled: letter === null,
        },
      }}
    >
      <div className={classes.logoWindow}>
        <Stack gap="md">
          <TextInput
            label={t('settings.markLetters')}
            value={typed}
            error={letter === null ? t('settings.logoMaker.letterNone') : undefined}
            w={WIDTHS.colour}
            disabled={busy}
            onChange={(event) =>
              change(() => setTyped([...event.currentTarget.value].slice(-1).join('')))
            }
          />
          <ColourButtons
            narrow
            disabled={busy}
            colour={shade}
            onPick={(next) => change(() => setColour(next))}
          />
          <div>
            <Text component="label" htmlFor={codeId} size="sm">
              {t('settings.colour')}
            </Text>
            <ColorInput
              id={codeId}
              w={WIDTHS.colour}
              format="hex"
              withEyeDropper={false}
              value={colour}
              disabled={busy}
              onChange={(next) => change(() => setColour(next))}
            />
          </div>
          {replaces && <Caption>{t('settings.logoMaker.replaces')}</Caption>}
        </Stack>
        <Stack gap="md" className={classes.sample}>
          <BrandPreview
            name={name}
            logo={svgUrl(set.logo)}
            headerLogo={svgUrl(set.logo)}
            headerLogoOnColour={svgUrl(set.onColour)}
            brand={brand}
            whiteHeader={whiteHeader}
          />
          <IconPreview name={name} tabIcon={svgUrl(set.tab)} appIcon={svgUrl(set.app)} />
        </Stack>
      </div>
    </Dialog>
  );
}
