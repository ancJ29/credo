import { Box, Group, Paper, Stack, Title } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES, SPACING, TYPE } from '../design-system/tokens';
import { usePhone } from '../usePhone';
import classes from './AddLineBox.module.css';
import { QuantityBox } from './QuantityBox';

/** The box that adds a product to an order, told apart from the lines the order holds by its ground and its title: the
 * product's box (`product`), then the quantity and the press that adds them. */
export function AddLineBox({
  product,
  disabled,
  onAdd,
  unpicked,
  quantityHidden,
  ...quantity
}: Pick<
  ComponentProps<typeof QuantityBox>,
  'text' | 'onText' | 'onEnter' | 'onLeave' | 'bad' | 'inputRef' | 'picks'
> & {
  product: ReactNode;
  disabled: boolean;
  onAdd: () => void;
  /** The chosen product has something to choose and nothing picked: said with its press, under the product's box. */
  unpicked?: ReactNode;
  /** The box holds the product alone (and what it lacks): no quantity, no ready numbers, no press that adds. */
  quantityHidden?: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const title = useId();
  const before = (
    <>
      <Box className={classes.product}>{product}</Box>
      {unpicked && (
        <Box className={classes.unpicked} data-under-says={quantity.bad || undefined}>
          {unpicked}
        </Box>
      )}
    </>
  );
  return (
    <Paper
      component="section"
      aria-labelledby={title}
      radius="md"
      p={SPACING.md}
      className={classes.box}
    >
      <Stack gap="sm">
        <Group gap="xs" wrap="nowrap">
          <IconPlus size={ICON_SIZES.button} aria-hidden />
          <Title id={title} order={4} {...TYPE.rowTitle}>
            {t('lists.products.newButton')}
          </Title>
        </Group>
        {quantityHidden ? (
          before
        ) : (
          <QuantityBox
            {...quantity}
            before={before}
            act={
              <ActionButton
                meaning="other"
                label={phone ? t('orders.addLine') : undefined}
                disabled={disabled}
                onClick={onAdd}
              >
                {phone ? t('orders.addShort') : t('orders.addLine')}
              </ActionButton>
            }
          />
        )}
      </Stack>
    </Paper>
  );
}
