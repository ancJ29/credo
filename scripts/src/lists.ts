/**
 * The tests that hold a hand-kept list, run together by `pnpm lists` (`lists-main.ts`), so a list left
 * behind is red in a coder's check and not in the long check. `lists.test.ts` holds that every test file
 * which reads the tree's files is in `LISTED` or in `LEFT_OUT`.
 */

/** A package's folder and its test files, from that folder. */
export const LISTED: Readonly<Record<string, readonly string[]>> = {
  shared: [
    'src/wire.test.ts',
    'src/wireBoxes.test.ts',
    'src/tunnel.test.ts',
    'src/lists.test.ts',
    'src/list-setup.test.ts',
    'src/document-setup.test.ts',
    'src/c-storage.bruno.test.ts',
    'src/ids.test.ts',
  ],
  bff: [
    'tests/route-list.test.ts',
    'tests/rights.route.test.ts',
    'tests/every-change-audit.route.test.ts',
    'tests/bruno.test.ts',
    'tests/unasked-presses.test.ts',
  ],
  scripts: [
    'src/lists.test.ts',
    'src/words.test.ts',
    'src/gate-beside-demo.test.ts',
    'src/citations.test.ts',
    'src/counts.test.ts',
    'src/fake.test.ts',
    'src/test-habits.test.ts',
    'src/screens.test.ts',
  ],
  ui: [
    'src/i18n/terms.test.ts',
    'src/i18n/i18n.test.ts',
    'src/tunnel.test.ts',
    'src/nav.test.ts',
    'src/indexHtml.test.ts',
    'src/landing/pictures.test.ts',
    'src/frame/Providers.test.tsx',
    'src/design-system/literals.test.ts',
    'src/design-system/guideline.test.ts',
    'src/design-system/samples.test.ts',
    'src/design-system/Gallery.find.test.tsx',
    'src/design-system/Gallery.filters.test.tsx',
    'src/design-system/Gallery.samples.test.tsx',
    'src/design-system/Gallery.capitals.test.tsx',
    'src/design-system/Gallery.column.test.tsx',
    'src/design-system/Gallery.frames.test.tsx',
    'src/design-system/Gallery.links.test.tsx',
    'src/design-system/GalleryLink.test.tsx',
  ],
  visual: [
    'src/walks.test.ts',
    'src/terms.test.ts',
    'src/sitePassword.test.ts',
    'site/page.test.ts',
    'site/tokens.test.ts',
    'site/words.test.ts',
  ],
  site: ['config.test.ts', 'gate-build.test.ts', 'fill.test.ts'],
};

/** The tests left out, from the root, each with its time alone and when it is still run by name. */
export const LEFT_OUT: Readonly<Record<string, string>> = {
  'visual/src/capture.test.ts': '20 s: run when a walk’s question moved',
  'ui/src/design-system/Gallery.contracts.test.tsx':
    '23 s: run when a part’s use line, prop or contract line moved',
  'ui/src/design-system/Gallery.entries.test.tsx':
    '24 s: run when a part’s use line, prop or contract line moved',
  'ui/src/design-system/Gallery.every.test.tsx':
    '25 s: run when a part’s use line, prop or contract line moved',
  'ui/src/design-system/Gallery.pages.test.tsx':
    '20 s: run when a part’s use line, prop or contract line moved',
  'scripts/src/pictures.test.ts':
    '2 s: reads a temporary folder of its own and runs its entry there, holds no list',
  'scripts/src/main.test.ts': '40 s: starts the entries as processes, holds no list',
  'scripts/src/stack.test.ts': '70 s: starts the whole product, holds no list',
  'scripts/src/running/processes.test.ts': 'reads its own children’s files, holds no list',
};

export interface ListsIo {
  exists: (path: string) => boolean;
  run: (folder: string, files: readonly string[]) => Promise<{ code: number; output: string }>;
  out: (text: string) => void;
}

/**
 * Runs each lane's packages one after the other and the lanes side by side. Every package runs even after
 * a red; a listed file that is gone is red, and so is a listed package no lane runs. Returns 1 when any
 * package is red.
 */
export async function runLists(
  lanes: readonly (readonly string[])[],
  listed: Readonly<Record<string, readonly string[]>>,
  io: ListsIo,
): Promise<number> {
  const verdicts = new Map<string, string>();
  const one = async (folder: string) => {
    const files = listed[folder];
    const gone = files.filter((file) => !io.exists(`${folder}/${file}`));
    const here = files.filter((file) => !gone.includes(file));
    // vitest given no file runs the whole package
    const { code, output } =
      here.length === 0 ? { code: 0, output: '' } : await io.run(folder, here);
    if (code !== 0) io.out(output);
    const red = [
      ...gone.map((file) => `no such file ${folder}/${file}`),
      ...(code === 0 ? [] : [`vitest exit ${code}`]),
    ];
    verdicts.set(folder, red.length === 0 ? 'green' : `RED: ${red.join(', ')}`);
  };
  await Promise.all(
    lanes.map(async (lane) => {
      for (const folder of lane) await one(folder);
    }),
  );
  for (const folder of Object.keys(listed)) {
    if (!verdicts.has(folder)) verdicts.set(folder, 'RED: no lane runs it');
    io.out(`${folder}: ${verdicts.get(folder)}`);
  }
  return [...verdicts.values()].every((verdict) => verdict === 'green') ? 0 : 1;
}
