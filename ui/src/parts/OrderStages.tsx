import { Group, Stack, Text, Title } from '@mantine/core';
import { Fragment, type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { NoteMark } from '../components/atoms/NoteMark';
import { DetailField } from '../components/molecules/DetailField';
import { TYPE } from '../design-system/tokens';
import { stepOf } from './orderFormState';
import type { TypedHandle } from './useTypedOrder';

/** One stage of a new order's form: its name, whether its boxes are valid, and what it draws. */
export type Stage = { key: string; name: string; ready: boolean; body: ReactNode };

/** A new order on a phone, one stage at a time (`?step=N`, one history entry each): the stage's name, its boxes, the way
 * on where they are valid (`ready`), the way back and, at the last stage, the form's presses. */
export function OrderStages({
  stages,
  submit,
  cancel,
  typed,
}: {
  stages: readonly Stage[];
  submit: ReactNode;
  cancel: ReactNode;
  /** The form's place on the device, named in the address before a stage is left. */
  typed: TypedHandle | undefined;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const step = stepOf(
    Number(params.get('step')),
    stages.map((one) => one.ready),
  );
  const stage = stages[step - 1];
  /** The stages this visit went forward through, so that "Quay lại" can take the history back one. */
  const forward = useRef(0);
  const navigate = useNavigate();
  const goTo = (next: number) => {
    // named in the entry left and in the one pushed, typed or not: an entry without the name starts another visit
    const to = new URLSearchParams(typed?.name() ?? params);
    to.set('step', String(next));
    setParams(to);
  };
  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Text {...TYPE.caption}>{t('orders.stepHead', { n: step, count: stages.length })}</Text>
        <Title order={2} {...TYPE.rowTitle}>
          {stage.name}
        </Title>
      </Stack>
      <Stack gap="md">
        {/* keyed: a stage takes none of another's boxes as its own */}
        <Fragment key={stage.key}>{stage.body}</Fragment>
      </Stack>
      {step === stages.length ? (
        submit
      ) : (
        <ActionButton
          meaning="main"
          wide
          disabled={!stage.ready}
          onClick={() => {
            forward.current += 1;
            goTo(step + 1);
          }}
        >
          {t('orders.stepNext')}
        </ActionButton>
      )}
      {step > 1 && (
        <ActionButton
          meaning="other"
          wide
          onClick={() => {
            if (forward.current > 0) {
              forward.current -= 1;
              void navigate(-1);
            } else goTo(step - 1);
          }}
        >
          {t('orders.stepBack')}
        </ActionButton>
      )}
      {cancel}
    </Stack>
  );
}

/** The order read back at the last stage, as the save sends it: each value in the words the form worked out. */
export function OrderReadBack({
  customer,
  day,
  deliverOn,
  urgent,
  lines,
  message,
}: {
  customer: string;
  day: string;
  /** '' for no planned day: no row. */
  deliverOn: string;
  urgent: boolean;
  lines: string;
  message: string | undefined;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs">
      <DetailField label={t('orders.customer')} value={customer} />
      <DetailField label={t('orders.day')} value={day} />
      {deliverOn !== '' && <DetailField label={t('orders.deliverOn')} value={deliverOn} />}
      {urgent && (
        <Group>
          <NoteMark kind="urgent" />
        </Group>
      )}
      <DetailField label={t('orders.lines')} value={lines} />
      {message !== undefined && <DetailField label={t('orders.message')} value={message} />}
    </Stack>
  );
}
