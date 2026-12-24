import {
  FLOW_KINDS,
  type FlowColour,
  type FlowConfig,
  type FlowKinds,
  type Language,
  statusColour,
  statusIcon,
  statusTurn,
  statusWord,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Fold } from '../components/atoms/Fold';
import { Swatch } from '../components/atoms/Swatch';
import { StatusButton } from '../components/atoms/ActionButton';
import { STATUS_COLOUR, StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { SectionCard } from '../components/organisms/SectionCard';
import { deptColour, flowTone, PHONE_QUERY, TOKENS, TYPE } from '../design-system/tokens';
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
  /** The colour picker, drawn beside the button's preview at the end of a step's line. */
  picker?: (step: FlowStep) => ReactNode;
  panel: (step: FlowStep) => ReactNode;
  after: (step: FlowStep) => ReactNode;
};

/** The colour a step is drawn in: the status's own, else its stage's own name, else the slate of a status the records have no stage colour for. */
export const stepColour = (
  kinds: FlowKinds,
  config: FlowConfig,
  kind: string,
  key: string,
): FlowColour => {
  const stage = stageOf(kinds, config, kind, key);
  return (
    statusColour(config, kind, key) ??
    (Object.hasOwn(STATUS_COLOUR, stage) ? STATUS_COLOUR[stage as Status] : 'hue-1')
  );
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
  tabbed = false,
  under,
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
  /** On a phone under the tab that already names the kind: the card draws no heading of its own. */
  tabbed?: boolean;
  /** A line of the page's own under what a step says (who may press it); none draws the step as without it. */
  under?: (kind: string, step: FlowStep) => ReactNode;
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

  // a press's line: the button's name between its quotes
  const press = (_step: FlowStep, key: 'flow.path.press' | 'flow.path.pressAny', name: string) =>
    t(key, { button: name });

  const how = (step: FlowStep) => {
    const lines = howLines(step);
    const count =
      step.how.buttons.length +
      (step.how.buttons.length === 0 && step.led && actOf(step) !== undefined ? 1 : 0) +
      (step.how.rules.length > 0 ? 1 : 0);
    // on a phone two ways or more sit behind a fold of their own, its line their count; one way is drawn itself
    return phone && count > 1 ? (
      <Fold ruled title={t('flow.path.how')} line={t('flow.path.howCount', { count })}>
        <Stack gap="xs" pb="xs">
          {lines}
        </Stack>
      </Fold>
    ) : (
      lines
    );
  };

  const howLines = (step: FlowStep) => (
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

  const does = (step: FlowStep) => {
    // a stage with no sentence of its own says nothing
    const sentence =
      step.always === null ? '' : t(`flow.always.${kind}.${step.always}`, { defaultValue: '' });
    return (
      <>
        {step.then
          .filter(({ kind: other }) => Object.hasOwn(kinds, other))
          .map(({ kind: other, status }) => (
            <Text
              key={`${other}/${status}`}
              component="div"
              {...TYPE.caption}
              className={classes.line}
            >
              <span className={classes.inline}>
                → <KindIcon kind={other} />
                {t('flow.path.then', { kind: ofWord(other) })}
              </span>
              <StatusBadge
                status={stageOf(kinds, config, other, status) as Status}
                word={nameIn(other, status)}
                stepColour={stepColour(kinds, config, other, status)}
                stepIcon={statusIcon(config, other, status)}
              />
            </Text>
          ))}
        {sentence !== '' && <Text {...TYPE.caption}>{sentence}</Text>}
      </>
    );
  };

  // the steps a step leads to: the company's ways from it, and the forward steps its stage's buttons land on; never an exit
  const everyStep = [...steps, ...exits];
  const targets = (step: FlowStep) => {
    const ways = (config.kinds[kind]?.moves ?? [])
      .filter(([from]) => from === step.key)
      .map(([, to]) => to);
    const lands =
      step.key === step.stage
        ? Object.values(kinds[kind].buttons)
            .filter((one) => !one.rule && one.from.includes(step.stage) && one.to !== step.stage)
            .map((one) => one.to)
        : [];
    return [...new Set([...ways, ...lands])].filter((to) => {
      const found = everyStep.find((other) => other.key === to);
      return (
        found !== undefined &&
        found.key !== step.key &&
        found.number !== null &&
        (ways.includes(to) || found.number > (step.number ?? 0))
      );
    });
  };

  // the button that leads to a step, drawn as it will look on the order's page (filled; the way back to the first step and the exits outlined), never pressed here
  const preview = (step: FlowStep) => {
    const pressed = step.how.buttons[0]?.button;
    const name =
      actOf(step) ??
      (pressed !== undefined
        ? credoWord(pressed)
        : step.led
          ? t('orders.nextTo', { status: nameIn(kind, step.key) })
          : undefined);
    if (name === undefined || (pressed === undefined && !step.led)) return null;
    const icon = statusIcon(config, kind, step.key);
    return (
      <span className={classes.preview} inert aria-hidden>
        <StatusButton
          variant={step.number === null || step.number === 1 ? 'outline' : 'filled'}
          colour={stepColour(kinds, config, kind, step.key)}
          icon={icon}
        >
          {name}
        </StatusButton>
      </span>
    );
  };

  const to = (step: FlowStep) => {
    const list = targets(step);
    return list.length === 0 ? null : (
      <div className={classes.line}>
        <Text span {...TYPE.caption}>
          {t('flow.path.goesTo')}
        </Text>
        {list.map((target) => (
          <StatusBadge
            key={target}
            size="xs"
            status={stageOf(kinds, config, kind, target) as Status}
            word={nameIn(kind, target)}
            stepColour={stepColour(kinds, config, kind, target)}
            stepIcon={statusIcon(config, kind, target)}
          />
        ))}
      </div>
    );
  };

  // said where a stage has a way missing and the step leads nowhere; where it leads somewhere, `to`'s marks say it
  const nowhere = (step: FlowStep) =>
    fill !== undefined || step.goes === null || targets(step).length > 0 ? null : (
      <Text {...TYPE.caption}>{t('flow.path.goesNone')}</Text>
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
            <Swatch
              hue={flowTone(stepColour(kinds, config, kind, step.key))?.tint}
              ink={flowTone(stepColour(kinds, config, kind, step.key))?.text}
              place="step"
            >
              <Text span {...TYPE.bodyStrong} size="sm" c="inherit">
                {exit ? '×' : step.number}
              </Text>
            </Swatch>
          </span>
          <div className={classes.step}>
            <div className={panel === null ? undefined : classes.open}>
              <div className={classes.line}>
                <StatusBadge
                  status={stageOf(kinds, config, kind, step.key) as Status}
                  word={nameIn(kind, step.key)}
                  stepColour={stepColour(kinds, config, kind, step.key)}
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
                <span className={classes.aside}>
                  {preview(step)}
                  {fill?.picker?.(step)}
                  {fill?.aside(step)}
                </span>
              </div>
              {turn(step)}
              {how(step)}
              {to(step)}
              {does(step)}
              {nowhere(step)}
              {under?.(kind, step)}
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
      fold={tabbed || undefined}
      bare={tabbed}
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
