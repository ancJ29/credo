import type { Language } from '@credo/shared';
import { Box, Group, Stack, Text } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { NoteMark } from '../components/atoms/NoteMark';
import { PageFoot } from '../components/organisms/PageFoot';
import { PageHeader } from '../components/organisms/PageHeader';
import { ICON_SIZES, TYPE, WEIGHTS } from '../design-system/tokens';
import { weekdayDay } from '../day';
import { firstEntry } from '../historyPlace';
import { stepOf } from './orderFormState';
import classes from './OrderStages.module.css';
import { StartSays } from './UnsavedOrders';
import type { TypedHandle } from './useTypedOrder';

/** One step of a new order's form: whether its boxes are valid, and what it draws. */
export type Stage = { key: string; ready: boolean; body: ReactNode };

/** The address's steps of a new order on a phone (`?step=N`, one history entry each) and its preview (`&preview=1`, an
 * entry of its own, so that the phone's back closes it). The preview shows only at the last step with every step
 * ready, and closes by itself where its save was refused or failed, so that the message is in view. */
export function useStages({
  stages,
  typed,
  saving,
  failed,
}: {
  stages: readonly Stage[];
  /** The form's place on the device, named in the address before a step is left. */
  typed: TypedHandle | undefined;
  saving: boolean;
  failed: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const step = stepOf(
    Number(params.get('step')),
    stages.map((one) => one.ready),
  );
  const previewOpen =
    params.get('preview') === '1' && step === stages.length && stages.every(({ ready }) => ready);
  /** The steps this visit went forward through, so that "‹" can take the history back one. */
  const forward = useRef(0);
  /** The preview's entry was pushed by this visit, and is left by going back. */
  const pushed = useRef(false);
  const entry = (to: number) => {
    // named in the entry left and in the one pushed, typed or not: an entry without the name starts another visit
    const next = new URLSearchParams(typed?.name() ?? params);
    next.set('step', String(to));
    next.delete('preview');
    return next;
  };
  const closePreview = () => {
    if (!previewOpen) return;
    if (pushed.current) void navigate(-1);
    else setParams(entry(step), { replace: true });
    pushed.current = false;
  };
  // a step asked for and not reachable yet is named as the step shown, so that nothing moves on by itself once its
  // boxes are filled: the person presses on
  const behind = Number(params.get('step')) > step;
  useEffect(() => {
    if (!behind) return;
    const next = new URLSearchParams(params);
    next.set('step', String(step));
    next.delete('preview');
    setParams(next, { replace: true });
  }, [behind, params, step, setParams]);
  const sent = useRef(false);
  useEffect(() => {
    if (saving) sent.current = true;
    else if (sent.current) {
      sent.current = false;
      if (failed) closePreview();
    }
  });
  return {
    step,
    previewOpen,
    closePreview,
    openPreview: () => {
      const next = entry(step);
      next.set('preview', '1');
      pushed.current = true;
      setParams(next);
    },
    forth: () => {
      forward.current += 1;
      setParams(entry(step + 1));
    },
    back: () => {
      if (forward.current > 0) {
        forward.current -= 1;
        void navigate(-1);
      } else setParams(entry(step - 1), { replace: true });
    },
  };
}

/** The title of a new order on a phone, in its place from the first frame: "‹" where there is somewhere to go back
 * to, the step under the title, "Hủy" at the end; `children` stand under them, in the head that stays in view. */
export function StepsHead({
  line,
  onBack,
  cancel,
  children,
}: {
  line?: ReactNode;
  onBack?: () => void;
  cancel?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Box className={classes.head}>
      <Group gap={0} wrap="nowrap" align="center">
        {onBack && (
          <div className={classes.back}>
            <IconAction
              label={t('dock.back')}
              icon={<IconChevronLeft size={ICON_SIZES.bar} />}
              onClick={onBack}
            />
          </div>
        )}
        <div className={classes.title}>
          <PageHeader title={t('orders.newTitle')} />
          {line && <Text {...TYPE.caption}>{line}</Text>}
        </div>
        {cancel && <div className={classes.end}>{cancel}</div>}
      </Group>
      {children}
    </Box>
  );
}

/** Whom the order is for and for when, said in the head once step 1 is left. */
export type For = { name: string; deliverOn: string; urgent: boolean };

/** A new order on a phone, a step at a time under a head that stays: the step's boxes and, pinned at the foot, the way
 * on where they are valid (`ready`), which at the last step asks for the preview. */
export function OrderStages({
  steps,
  stages,
  who,
  cancel,
  says,
  first,
  start,
  sum,
  onPreview,
}: {
  steps: ReturnType<typeof useStages>;
  stages: readonly Stage[];
  who: For;
  cancel: ReactNode;
  /** What stands under the head at every step: a refusal of the last save. */
  says: ReactNode;
  /** What stands under the head at step 1 alone. */
  first: ReactNode;
  /** Where the form started: the order copied, and what the lists no longer hold. */
  start: {
    from: { number: string } | undefined;
    left: number;
    photosLeft: boolean;
    customerGone: 'typed' | 'copy' | null;
  };
  /** What the order holds, a unit at a time, said on the way to the preview; '' for nothing. */
  sum: string;
  onPreview: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const { key } = useLocation();
  /** The key of the entry the form was opened on, for a history that numbers none. */
  const [entered] = useState(key);
  const { step } = steps;
  const stage = stages[step - 1];
  const last = step === stages.length;
  const head = t('orders.stepHead', { n: step, count: stages.length });
  // the copied order's number is one piece: a line never breaks inside it
  const [copiedBefore, copiedAfter] = t('orders.copiedFrom', { number: '|' }).split('|');
  return (
    <Stack gap="md">
      <StepsHead
        line={
          step === 1 && start.from ? (
            <>
              {`${head} · ${copiedBefore}`}
              <span className={classes.number}>{start.from.number}</span>
              {copiedAfter}
            </>
          ) : (
            head
          )
        }
        onBack={() => {
          if (step > 1) steps.back();
          else void (firstEntry(entered) ? navigate('/orders') : navigate(-1));
        }}
        cancel={cancel}
      >
        {step > 1 && (
          <Stack gap={0} mt="xs">
            <Group gap="xs" wrap="nowrap" align="flex-start">
              <div className={classes.title}>
                <Text fw={WEIGHTS.title} lineClamp={2} className={classes.name}>
                  {who.name}
                </Text>
                <Group gap="xs">
                  <Text {...TYPE.caption}>
                    {who.deliverOn === ''
                      ? t('orders.noDeliverDay')
                      : t('orders.deliversOn', { day: weekdayDay(who.deliverOn, language) })}
                  </Text>
                  {who.urgent && <NoteMark kind="urgent" />}
                </Group>
              </div>
              <div className={classes.end}>
                <ActionButton meaning="quiet" onClick={steps.back}>
                  {t('person.edit')}
                </ActionButton>
              </div>
            </Group>
          </Stack>
        )}
      </StepsHead>
      <Box className={classes.says}>
        <Stack gap="md">
          {says}
          {step === 1 && first}
          <StartSays
            from={undefined}
            left={last ? start.left : 0}
            photosLeft={last && start.photosLeft}
            customerGone={step === 1 ? start.customerGone : null}
          />
        </Stack>
      </Box>
      <Stack gap="md">
        {/* keyed: a step takes none of another's boxes as its own */}
        <Fragment key={stage.key}>{stage.body}</Fragment>
      </Stack>
      <PageFoot
        main={
          <ActionButton
            meaning="main"
            wide
            disabled={!stage.ready}
            onClick={last ? onPreview : steps.forth}
          >
            {!last
              ? t('orders.stepNext')
              : sum === ''
                ? t('orders.toPreview')
                : t('orders.toPreviewSum', { sum })}
          </ActionButton>
        }
      />
    </Stack>
  );
}
