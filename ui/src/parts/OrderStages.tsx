import { Stack, Text, Title } from '@mantine/core';
import { type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { TYPE } from '../design-system/tokens';
import { STAGES, stepOf } from './orderFormState';
import type { TypedHandle } from './useTypedOrder';

/** A new order on a phone, one stage at a time (`?step=N`, one history entry each): the stage's name, its boxes, the way
 * on where they are valid (`ready`), the way back and, at the last stage, the form's presses. */
export function OrderStages({
  ready,
  body,
  submit,
  cancel,
  typed,
}: {
  ready: boolean[];
  body: ReactNode[];
  submit: ReactNode;
  cancel: ReactNode;
  /** The form's place on the device, named in the address before a stage is left. */
  typed: TypedHandle | undefined;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const step = stepOf(Number(params.get('step')), ready);
  /** The stages this visit went forward through, so that "Quay lại" can take the history back one. */
  const forward = useRef(0);
  const navigate = useNavigate();
  const goTo = (next: number) => {
    // named in the entry left and in the one pushed, typed or not: an entry without the name starts another visit
    const to = new URLSearchParams(typed?.name() ?? params);
    to.set('step', String(next));
    setParams(to);
  };
  const stageName = [
    t('orders.stage1'),
    t('orders.stage2'),
    t('orders.stage3'),
    t('orders.stage4'),
  ];
  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Text {...TYPE.caption}>{t('orders.stepHead', { n: step, count: STAGES })}</Text>
        <Title order={2} {...TYPE.rowTitle}>
          {stageName[step - 1]}
        </Title>
      </Stack>
      <Stack gap="md">{body[step - 1]}</Stack>
      {step === STAGES ? (
        submit
      ) : (
        <ActionButton
          meaning="main"
          wide
          disabled={!ready[step - 1]}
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
