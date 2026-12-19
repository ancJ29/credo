import {
  FLOW_KINDS,
  type FlowConfig,
  type FlowKinds,
  type Language,
  statusActColour,
  statusColour,
  statusIcon,
  statusTurn,
  statusWord,
} from '@credo/shared';
import { Text, ThemeIcon } from '@mantine/core';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { SectionCard } from '../components/organisms/SectionCard';
import { deptColour, flowInk, PHONE_QUERY, TONES, TOKENS, TYPE } from '../design-system/tokens';
import { useStateWord } from '../flow';
import { flowPath, type FlowStep, stageOf, type TurnDepartment } from '../flowView';
import { useIconSizes } from '../iconSizes';
import { flowKindIcon } from '../nav';
import { useMatches } from '../useMatches';
import classes from './FlowPath.module.css';

/** What the editor puts into the places the path leaves open: under the card's head, the end of a step's line (the pencil), the panel that opens under it, and what stands between it and the next step (the "+"). The path draws no more or less for it. */
export type PathFill = {
  /** Under the card's head, over the steps (the goods tick). */
  head?: ReactNode;
  aside: (step: FlowStep) => ReactNode;
  panel: (step: FlowStep) => ReactNode;
  after: (step: FlowStep) => ReactNode;
};

/** A kind's icon in the menu, drawn small beside a word; none for a kind the menu has no page for. */
function KindIcon({ kind }: { kind: string }) {
  const icons = useIconSizes();
  return flowKindIcon(kind, icons.inline);
}

/**
 * A kind drawn as a path, the same while it is read and while it is edited: the kind's icon and name, its steps
 * numbered from 1 with, at each, how a record gets there, what reaching it does to the other kind and where the
 * goods are, its exits under a dashed line, and at the foot the stage whose steps may be pressed to each other.
 * The editor fills the places this leaves open (`fill`). It knows no kind, status or company by name: it reads
 * the kinds the engine is told of and the config it is given; `name` is a status's word where the caller holds
 * a draft's (a step not named yet), and `keys` shows each key beside its word, for the one who writes the file.
 */
export function FlowPath({
  kind,
  config,
  kinds = FLOW_KINDS,
  keys,
  name,
  fill,
  departments = [],
}: {
  kind: string;
  config: FlowConfig;
  /** The kinds the engine is told of: the app's own, a test's toy ones. */
  kinds?: FlowKinds;
  keys?: boolean;
  name?: (kind: string, key: string) => string;
  fill?: PathFill;
  /** The company's departments: a status that names one draws "whose turn" in its colour; none where the page knows none. */
  departments?: readonly TurnDepartment[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const phone = useMatches(null, PHONE_QUERY);
  const icons = useIconSizes();
  const { steps, exits, free } = flowPath(kinds, config, kind);
  const nameIn = (of: string, key: string) =>
    name?.(of, key) ?? statusWord(config, of, key, language) ?? stateWord(key);
  const ofWord = (of: string) => t(`flow.of.${of}`, { defaultValue: of });
  const finish = kinds[kind].ends[0] as string | undefined;
  // a free stage holds two steps or more
  const list = (items: string[]) =>
    `${items.slice(0, -1).join(', ')} ${t('flow.path.and')} ${items.at(-1)}`;

  // the act the company named for a step's button, in this language or else the other's
  const actOf = (step: FlowStep) =>
    [step.act?.[language], step.act?.vi, step.act?.en].find((one) => one?.trim())?.trim();
  // credo's words for its press, which the company that confirms first never sees as “Giao đơn này”
  const credoWord = (button: string) =>
    button === 'confirm' && config.kinds[kind]?.confirmFirst === true
      ? t('orders.confirmAlone')
      : t(`flow.button.${kind}.${button}`, { defaultValue: button });

  // a press's line with the button's name drawn in the colour the company gave that button, where it gave one
  const SPLIT = '\u0000';
  const press = (step: FlowStep, key: 'flow.path.press' | 'flow.path.pressAny', name: string) => {
    const colour = statusActColour(config, kind, step.key);
    const line = t(key, { button: SPLIT });
    if (colour === undefined) return t(key, { button: name });
    const [before, after] = line.split(SPLIT);
    return (
      <>
        {before}
        <Text span {...TYPE.caption} c={flowInk(colour)} data-colour={colour}>
          {name}
        </Text>
        {after}
      </>
    );
  };

  const how = (step: FlowStep) => (
    <>
      {step.how.buttons.map(({ button, anywhere }) => (
        <Text key={button} {...TYPE.caption}>
          {press(
            step,
            anywhere ? 'flow.path.pressAny' : 'flow.path.press',
            actOf(step) ?? credoWord(button),
          )}
        </Text>
      ))}
      {step.how.buttons.length === 0 && step.led && actOf(step) !== undefined && (
        <Text {...TYPE.caption}>{press(step, 'flow.path.press', actOf(step)!)}</Text>
      )}
      {step.how.rules.length > 0 && (
        <Text {...TYPE.caption}>
          {t('flow.path.auto')}{' '}
          {step.how.rules.map(({ kind: cause, status }, at) => (
            <Fragment key={`${cause}/${status}`}>
              {at > 0 && ` ${t('flow.path.or')} `}
              <span className={classes.inline}>
                <KindIcon kind={cause} />
                {t('flow.path.cause', { kind: ofWord(cause), status: nameIn(cause, status) })}
              </span>
            </Fragment>
          ))}
        </Text>
      )}
    </>
  );

  const turn = (step: FlowStep) => {
    const department = departments.find(({ id }) => id === statusTurn(config, kind, step.key));
    return department === undefined ? null : (
      <Text {...TYPE.caption}>
        {t('flow.turn')}:{' '}
        <Text span {...TYPE.caption} c={deptColour(department.colourSlot)}>
          {department.name}
        </Text>
      </Text>
    );
  };

  const does = (step: FlowStep) => (
    <>
      {step.then.map(({ kind: other, status }) => (
        <Text key={`${other}/${status}`} component="div" className={classes.line}>
          <span className={classes.inline}>
            → <KindIcon kind={other} />
            {t('flow.path.then', { kind: ofWord(other) })}
          </span>
          <StatusBadge
            status={stageOf(kinds, config, other, status) as Status}
            word={nameIn(other, status)}
            stepColour={statusColour(config, other, status)}
            stepIcon={statusIcon(config, other, status)}
          />
        </Text>
      ))}
      {step.always !== null && (
        <Text {...TYPE.caption}>
          {t(`flow.always.${kind}.${step.always}`, {
            defaultValue: t('flow.alwaysOther', {
              kind: ofWord(kind),
              stage: stateWord(step.always),
            }),
          })}
        </Text>
      )}
    </>
  );

  const goes = (step: FlowStep) =>
    fill !== undefined || step.goes === null ? null : (
      <Text {...TYPE.caption}>
        {step.goes.length === 0
          ? t('flow.path.goesNone')
          : t('flow.path.goes', { names: step.goes.map((to) => nameIn(kind, to)).join(', ') })}
      </Text>
    );

  const one = (step: FlowStep, last: boolean, apart = false) => {
    const panel = fill?.panel(step) ?? null;
    const after = fill?.after(step) ?? null;
    const exit = step.number === null;
    return (
      <Fragment key={step.key}>
        <li
          className={apart ? `${classes.item} ${classes.exits}` : classes.item}
          data-last={last && after === null ? 'true' : undefined}
        >
          <span className={classes.dot}>
            <ThemeIcon
              variant="light"
              radius="xl"
              size={28}
              color={exit ? TONES.danger : step.stage === finish ? TONES.success : undefined}
              aria-hidden
            >
              <Text span {...TYPE.bodyStrong} size="sm">
                {exit ? '×' : step.number}
              </Text>
            </ThemeIcon>
          </span>
          <div className={classes.step}>
            <div className={panel === null ? undefined : classes.open}>
              <div className={classes.line}>
                <StatusBadge
                  status={stageOf(kinds, config, kind, step.key) as Status}
                  word={nameIn(kind, step.key)}
                  stepColour={statusColour(config, kind, step.key)}
                  stepIcon={statusIcon(config, kind, step.key)}
                />
                {keys && (
                  <Text span {...TYPE.caption} style={TOKENS.codeFace}>
                    {step.key}
                  </Text>
                )}
                {step.goods !== null && (
                  <Text span {...TYPE.caption} className={classes.goods}>
                    {t(`flow.goods.${step.goods}`, { defaultValue: step.goods })}
                  </Text>
                )}
                {fill && <span className={classes.aside}>{fill.aside(step)}</span>}
              </div>
              {turn(step)}
              {how(step)}
              {does(step)}
              {goes(step)}
              {panel}
            </div>
          </div>
        </li>
        {after !== null && (
          <li className={classes.item} data-add="true">
            <span className={classes.dot}>{after}</span>
          </li>
        )}
      </Fragment>
    );
  };

  return (
    <SectionCard
      title={t(`flow.kind.${kind}`, { defaultValue: kind })}
      icon={flowKindIcon(kind, icons.field)}
      record={phone}
    >
      {fill?.head}
      <ol className={classes.path} aria-label={t(`flow.kind.${kind}`, { defaultValue: kind })}>
        {steps.map((step, at) => one(step, at === steps.length - 1))}
        {exits.map((step, at) => one(step, true, at === 0))}
      </ol>
      {fill === undefined && config.kinds[kind]?.confirmFirst === true && (
        <Text {...TYPE.caption} className={classes.foot}>
          {t('flow.confirmFirst')}
        </Text>
      )}
      {fill === undefined &&
        free.map((numbers) => (
          <Text key={numbers.join()} {...TYPE.caption} className={classes.foot}>
            {t('flow.path.free', { steps: list(numbers.map(String)) })}
          </Text>
        ))}
    </SectionCard>
  );
}
