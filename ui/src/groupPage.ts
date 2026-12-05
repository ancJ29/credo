import type { PictureKind, Pictures, TenantConfig } from '@credo/shared';

/** What a ready group's page is given to draw: the draft and the stored settings, the fields of the group that changed, and the pictures with their chooser. */
export type GroupPageProps = {
  draft: TenantConfig;
  /** The stored settings. */
  config: TenantConfig;
  changed: readonly string[];
  /** Where the mock draws a fold of the page open. */
  foldOpen?: boolean;
  change: (next: Partial<TenantConfig>) => void;
  pictures: Pictures;
  /** What sits under a picture's field, if anything. */
  messageOf: (kind: PictureKind) => { kind: 'error' | 'saved'; text: string } | undefined;
  onChoose: (kind: PictureKind) => (file: File | null) => void;
  onRemove: (kind: PictureKind) => void;
};

/** What a whole group's page is given to draw: the stored settings and the company's code. */
export type WholePageProps = {
  /** The stored settings. */
  config: TenantConfig;
  /** The company's code: what its file is named for. */
  code: string;
};
