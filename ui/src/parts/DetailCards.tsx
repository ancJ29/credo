import { Grid, SimpleGrid } from '@mantine/core';
import type { ReactNode } from 'react';

/** The frame of a detail page, as the old app's: two columns from `md` (992), the details (`main`)
 * seven twelfths and the actions (`side`) five, one column below with `main` first. A later detail
 * page takes it as is: its fields in `SectionCard`s and `FieldPair`s, identity as `main`, actions
 * and the danger zone as `side`. Without a `side` (a page with nothing for it) `main` takes the
 * full twelve at every width, so no blank half is left; a `side` that is `null` or `false` (as
 * a note shown only when there is one is) counts as none. */
export function DetailColumns({ main, side }: { main: ReactNode; side?: ReactNode }) {
  const hasSide = Boolean(side);
  return (
    <Grid gap="lg">
      <Grid.Col span={hasSide ? { base: 12, md: 7 } : 12}>{main}</Grid.Col>
      {hasSide && <Grid.Col span={{ base: 12, md: 5 }}>{side}</Grid.Col>}
    </Grid>
  );
}

/** Two fields a row from `sm` (768), one below. */
export function FieldPair({ children }: { children: ReactNode }) {
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
      {children}
    </SimpleGrid>
  );
}
