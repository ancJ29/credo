import type { PictureKind, Pictures, TenantConfig } from '@credo/shared';

/** One picture of the logo set, as the save takes it. */
export type SetPicture = { kind: PictureKind; picture: string; small?: string };

/** How a set's save ended: the pictures saved, and the one it stopped at, with why. */
export type SetEnd = {
  saved: PictureKind[];
  stopped?: { kind: PictureKind; outcome: 'failed' | 'refused' | 'conflict' };
};

/** What a ready group's page is given to draw: the draft and the stored settings, the fields of the group that changed, and the pictures with their chooser. */
export type GroupPageProps = {
  /** The company's code where its page knows it: the preview draws the code's letter where the name has none the app can draw (and the company's mark letters, in the draft, where it was given any). */
  code?: string;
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
  /** Where the page can make the company's set of logos: saves the set's pictures one after another, and draws an SVG as a PNG of a side. None draws no maker. */
  logoMaker?: {
    save: (set: SetPicture[]) => Promise<SetEnd>;
    draw: (drawing: string, side: number) => Promise<string>;
  };
};
