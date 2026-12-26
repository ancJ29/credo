import { Group, Stack, Text, Title } from '@mantine/core';
import type { CSSProperties } from 'react';
import { TOKENS, TYPE, WEIGHTS } from '../../design-system/tokens';
import { BrandName } from '../atoms/BrandName';
import { LogoTile } from '../atoms/LogoTile';

// The texts of the band that changed and are not saved yet.
export type ChangedTexts = { name?: boolean; description?: boolean };

// The dashed outline of a text that changed and is not saved yet.
const OUTLINE: CSSProperties = {
  outline: '2px dashed var(--credo-brand-text)',
  outlineOffset: 2,
  borderRadius: 'var(--mantine-radius-sm)',
};

/** See its gallery entry. */
export function BrandBand({
  name,
  logo,
  drawn,
  formatted,
  description,
  changed,
}: {
  name: string;
  logo?: string;
  drawn?: string;
  formatted?: string;
  description?: string;
  changed?: ChangedTexts;
}) {
  const title = (
    <Title
      order={1}
      size="md"
      lh="md"
      fw={WEIGHTS.title}
      // A name that wraps stays centred, as everything on a door's card is.
      ta="center"
      data-changed={changed?.name ? 'true' : undefined}
      style={changed?.name ? OUTLINE : undefined}
    >
      <BrandName name={name} formatted={formatted} />
    </Title>
  );
  return (
    <Group
      justify="center"
      gap="md"
      style={{
        padding: TOKENS.doorPadding,
        background: 'var(--credo-brand-tint)',
        borderBottom: '1px solid var(--credo-brand-tint-strong)',
      }}
    >
      <LogoTile logo={logo} drawn={drawn} alt={name} />
      {description ? (
        <Stack gap={0}>
          {title}
          <Text
            {...TYPE.caption}
            ta="center"
            data-changed={changed?.description ? 'true' : undefined}
            style={changed?.description ? OUTLINE : undefined}
          >
            {description}
          </Text>
        </Stack>
      ) : (
        title
      )}
    </Group>
  );
}
