import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { TEST_LIMIT } from './ui/tests/wait.ts';

// The design system's direction: a component imports only from the levels below its own (none of its own level), the tokens
// and packages (the design guideline's levels rule, `ui/src/design-system/guideline.ts`). Tests are outside it.
const LEVELS = [
  { level: 'atoms', above: ['molecules', 'organisms'] },
  { level: 'molecules', above: ['organisms'] },
  { level: 'organisms', above: [] },
];

// A hex colour, or a function that makes one, in a string.
const COLOUR = String.raw`/#[0-9a-fA-F]{3,8}\b|\b(rgb|hsl)a?\(/`;

// A numbered shade in a string: `brand.7`, or Mantine's `--mantine-color-brand-7`.
const SHADE = String.raw`/^[a-z]+\.[0-9]+$|--mantine-color-[a-z]+-[0-9]/`;

// A number written as a literal, for a weight or a size.
const NUMBER = String.raw`/^[0-9.]+$/`;

// What a screen's own style may not write: a colour, a shade, a weight or a size.
const COLOUR_RULES = [
  {
    selector: `Literal[value=${COLOUR}], TemplateElement[value.raw=${COLOUR}]`,
    message: 'A colour is written in the design system, and read by name or variable.',
  },
  {
    selector: `Literal[value=${SHADE}], TemplateElement[value.raw=${SHADE}]`,
    message:
      "Name no shade here: read a role, `var(--credo-<role>)` of `ui/src/design-system/tokens.ts`'s `ROLES`, or Mantine's `dimmed`.",
  },
  {
    selector: `JSXAttribute[name.name=/^(fw|fz)$/] Literal[raw=${NUMBER}]`,
    message:
      'Name no weight or size here: read `WEIGHTS`, `SIZES` or `TYPE` of `ui/src/design-system/tokens.ts`.',
  },
  {
    selector: `Property[key.name=/^(fontWeight|fontSize)$/] > Literal[raw=${NUMBER}], Property[key.value=/^font-(weight|size)$/] > Literal[raw=${NUMBER}]`,
    message:
      'Name no weight or size here: read `WEIGHTS`, `SIZES` or `TYPE` of `ui/src/design-system/tokens.ts`.',
  },
];

// How a width is asked: through `useMatches`, never the page's window.
const WIDTH_RULES = [
  {
    selector: "ImportSpecifier[imported.name='useMediaQuery']",
    message:
      "Ask a width through `useMatches` (`ui/src/useMatches.ts`), `usePhone` or `useWide`: Mantine's `useMediaQuery` reads the page's window, not a frame's, and is false at the first draw.",
  },
  {
    selector: "Identifier[name='matchMedia']",
    message:
      'Only `ui/src/useMatches.ts` asks `matchMedia` (and `ui/src/textScale.ts`, for the first draw before React): ask a width through `useMatches`, `usePhone` or `useWide`.',
  },
];

// The parts that are the app's own where Mantine has one: the tooltip (`ui/src/components/atoms/Tooltip.tsx`), which draws nothing on a phone or a device that cannot hover, and the password box (`PasswordBox.tsx`), whose eye is named in the person's language. Mantine's are imported nowhere else.
const OWN_PART_RULES = [
  {
    selector:
      "ImportDeclaration[source.value='@mantine/core'] > ImportSpecifier[imported.name='Tooltip']",
    message:
      "Draw a tooltip through the app's own (`ui/src/components/atoms/Tooltip.tsx`'s `Tooltip`): Mantine's shows a bubble on a phone, where nothing hovers.",
  },
  {
    selector:
      "ImportDeclaration[source.value='@mantine/core'] > ImportSpecifier[imported.name='PasswordInput']",
    message:
      "Draw a password box through the app's own (`ui/src/components/atoms/PasswordBox.tsx`'s `PasswordBox`): Mantine's names its eye in English alone.",
  },
];

// No doc comment stands directly above another (code.md C1): the upper one describes something else. A file's first
// comment, its header, may stand above the first declaration's own.
const oneDocComment = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const { sourceCode } = context;
    const isDoc = (comment) => comment.type === 'Block' && comment.value.startsWith('*');
    return {
      Program() {
        const comments = sourceCode.getAllComments();
        comments.forEach((upper, index) => {
          const lower = comments[index + 1];
          if (index === 0 || !lower || !isDoc(upper) || !isDoc(lower)) return;
          if (sourceCode.text.slice(upper.range[1], lower.range[0]).trim() !== '') return;
          context.report({
            loc: upper.loc,
            message:
              'A doc comment stands directly above another: move this one to what it describes, or join the two.',
          });
        });
      },
    };
  },
};

// A component draws only its own stylesheet (`./<its name>.module.css`): another part's look is not borrowed, it is drawn as that part.
const credo = {
  rules: {
    'one-doc-comment': oneDocComment,
    'own-stylesheet': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const name = context.filename
          .split('/')
          .pop()
          .replace(/\.(test\.)?tsx?$/, '');
        return {
          ImportDeclaration(node) {
            const source = String(node.source.value);
            if (!/\.css$/.test(source) || source.startsWith(`./${name}.`)) return;
            context.report({
              node,
              message: `A component imports only its own stylesheet (\`./${name}.module.css\`): another part's look is drawn as that part.`,
            });
          },
        };
      },
    },
  },
};

// A test's name is its case's sentence (qa.md rule 4). The calls that name a test or its group: `it`, `test`, `describe` and their modifiers, `it.each(...)`.
const TEST_CALL =
  'CallExpression:matches([callee.name=/^(it|test|describe)$/], [callee.object.name=/^(it|test|describe)$/][callee.property.name=/^(skip|only|concurrent|todo)$/], [callee.callee.object.name=/^(it|test|describe)$/])';
// A name that starts with a review's tag (`C14:`, `B2 row 9:`) or with `row|case|item|step N:`; the plan's slug before `#N:` is no tag.
const LEADING_TAG = String.raw`^\s*(?:[A-Z]{1,2}[0-9]+[a-z]?(?: row [0-9]+)?|(?:[Rr]ow|[Cc]ase|[Ii]tem|[Ss]tep) [0-9]+[a-z]?(?:(?: and |, )[0-9]+)*)\s*:`;
// Which files may name or draw a thing is a lint with its allowed files, never a test that reads the sources (qa.md rule 3).
// What a person is drawn is decided in one file (`sees.ts`; the fake stands for the server): no other file of the app reads
// the staff's copy itself, a person's personal items, or which requests a driver carries.
const SEES_COPY = {
  selector: "CallExpression[callee.name='useCopy'][arguments.0.value='staff']",
  message: "The staff's copy is read in `sees.ts` alone.",
};
const SEES_PERSONAL = {
  selector:
    "MemberExpression[property.name='personal']:matches([object.name=/^(employee|person|one|found|record|doc)$/], [object.property.name=/^(employee|person|one|found|record|doc)$/])",
  message:
    "A person's personal items are read in `sees.ts` alone: a form holds its own texts (`personalTextsOf`).",
};
const SEES_PERSON = {
  selector:
    "MemberExpression[property.name='person']:matches([object.name='user'], [object.property.name='user'])",
  message:
    "Which requests are a driver's own is asked by `carries` alone; the menu (`nav.ts`) asks only whether there is a person.",
};
const SEES_CAN = {
  // The right is spelled `staff.canSeePersonal` in code: any name, string or template text that holds it.
  selector:
    ':matches(Identifier[name=/canSeePersonal/], Literal[value=/canSeePersonal/], TemplateElement[value.raw=/canSeePersonal/])',
  message:
    'The right to see the personal items is named by the dictionaries and `permissionLabels.ts` alone.',
};
const SEES_RULES = [SEES_COPY, SEES_PERSONAL, SEES_PERSON, SEES_CAN];
// A bordered paper of its own is refused where the shared SectionCard draws the cards (the product's form and the record page).
const BORDER_RULE = {
  selector: "JSXAttribute[name.name='withBorder']",
  message: 'The cards are the shared SectionCard, none a bordered paper of its own.',
};
// The tokens' own values are written once, in their tables, never again where `TOKENS` is built.
const TOKENS_RULE = {
  selector:
    "VariableDeclarator[id.name='TOKENS'] :matches(Property[key.name='badgeRadius'][value.type='Literal'], Property[key.name='cardPadding'][value.type='Literal'])",
  message:
    "The badge's corners and the card's padding are read from their tables, never written again in `TOKENS`.",
};
const TEST_FILES = ['**/*.test.{ts,tsx}', '**/*.spec.ts'];
const TEST_RULES = [
  {
    selector: String.raw`${TEST_CALL}[arguments.0.type='Literal'][arguments.0.value=/^\s*[0-9]/], ${TEST_CALL}[arguments.0.type='TemplateLiteral'][arguments.0.quasis.0.value.raw=/^\s*[0-9]/]`,
    message:
      "A test is named by its case's sentence, never after a bare number: `slug#row:` before the sentence where its plan is named (qa.md rule 4).",
  },
  {
    selector: String.raw`${TEST_CALL}[arguments.0.type='Literal'][arguments.0.value=/${LEADING_TAG}/], ${TEST_CALL}[arguments.0.type='TemplateLiteral'][arguments.0.quasis.0.value.raw=/${LEADING_TAG}/]`,
    message:
      "A test's name starts with no review's tag (`C14:`, `B2 row 9:`) and no `row N:`, `case N:`, `item N:` or `step N:`: the sentence alone, or `slug#row:` where its plan is named (qa.md rule 4).",
  },
  {
    selector: String.raw`${TEST_CALL}[arguments.0.type='Literal'][arguments.0.value=/\((?:(?:[Ll]ater|[Bb]reak|[Ii]tem|[Rr]ow|[Cc]ase|[Ff]inding|[Pp]oint|[Ss]tep)[ -][0-9]+|[A-Z]{1,2}[0-9]+)\)[.\s]*$/], ${TEST_CALL} > TemplateLiteral.arguments:first-child > TemplateElement.quasis[tail=true][value.raw=/\((?:(?:[Ll]ater|[Bb]reak|[Ii]tem|[Rr]ow|[Cc]ase|[Ff]inding|[Pp]oint|[Ss]tep)[ -][0-9]+|[A-Z]{1,2}[0-9]+)\)[.\s]*$/]`,
    message:
      "A test's name ends in no review's tag (`(later 5)`, `(break 3)`, `(item 66)`, `(C25)`): the sentence alone (qa.md rule 4). A walk's `(390)` and a standard's name (`(UTF-8)`, `(ISO 8601)`) are no tag: a tag is a review's word and a number, or one or two capitals and a number.",
  },
  {
    selector:
      'CallExpression:matches([callee.name=/^(readFileSync|readFile)$/], [callee.property.name=/^(readFileSync|readFile)$/]) :matches(Literal[value=/\\.css$/], TemplateElement[value.raw=/\\.css$/])',
    message:
      'No test reads a stylesheet as text: it goes red on a reformat and stays green when a rule is overridden elsewhere (qa.md rule 3). The walk and the pins hold a look.',
  },
  {
    selector:
      "NewExpression[callee.name='Promise'] CallExpression:matches([callee.name='setTimeout'], [callee.object.name=/^(window|globalThis)$/][callee.property.name='setTimeout'])",
    message:
      "No test waits a fixed time (qa.md rule 6): hold the clock past the latest moment with fake timers, release a stand-in's held call on a promise the test resolves, or poll a real process through the package's one `until`.",
  },
];

export default defineConfig(
  // services/c-storage/ is a Go project with its own face and gate (its CLAUDE.md line 2). ui/frame-mock/ is
  // a static look for the human to judge, its data written from the app's own files: no product code;
  // ui/signin-mock/ is the same for the sign-in screens. site/build/ and site/.docusaurus/ are the docs site's
  // build and Docusaurus's generated files. .design-sync/ is the Claude Design sync's own inputs (a
  // library entry, previews, a build script): not product code, outside every tsconfig.
  {
    ignores: [
      '.design-sync/',
      '**/dist/',
      '**/node_modules/',
      '**/coverage/',
      'services/c-storage/',
      'ui/frame-mock/',
      'ui/signin-mock/',
      'site/build/',
      'site/.docusaurus/',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  { files: ['**/*.{js,mjs}'], extends: [tseslint.configs.disableTypeChecked] },
  { plugins: { credo }, rules: { 'credo/one-doc-comment': 'error' } },
  ...LEVELS.map(({ level, above }) => ({
    files: [`ui/src/components/${level}/*.{ts,tsx}`],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...(above.length === 0
              ? []
              : [
                  {
                    regex: `^\\.\\./(${above.join('|')})(/|$)`,
                    message: `A ${level.slice(0, -1)} imports only from the levels below its own.`,
                  },
                ]),
            // The same level too: a part is made of the levels below it, never of its own (a
            // stylesheet beside it is not a part; the tooltip and the bottom sheet are the two atoms another atom may draw, as an icon act and the act sheet do).
            {
              regex: `^(\\./(?!.*\\.css$|Tooltip$|BottomSheet$)|\\.\\./${level}(/|$))`,
              message: `A ${level.slice(0, -1)} imports no part of its own level: it is made of the levels below.`,
            },
            {
              regex: '^\\.\\./\\.\\./textScale$',
              allowImportNames: ['useTextScale'],
              message:
                "A component reads the text size through `useTextScale` alone: the writers are the frame's.",
            },
            {
              regex:
                '^\\.\\./\\.\\.(/(?!design-system/tokens$|useMatches$|iconSizes$|textScale$|inRowOnPhone$|footing$|quick$|photoTypes$|holdSecondTap$)|$)',
              message:
                "A component imports only the tokens, the width hook (`useMatches`), the hooks and context that read the window (`iconSizes`, `textScale`, `inRowOnPhone`), the lend of a pinned foot (`footing`), the press of a name that opens a quick view (`quick`), the types of the camera (`photoTypes`), the guard of a foot's second tap (`holdSecondTap`), and packages, outside components/.",
            },
          ],
        },
      ],
    },
  })),
  // A sibling's stylesheet is refused: every component imports its own alone.
  {
    files: ['ui/src/components/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'credo/own-stylesheet': 'error' },
  },
  // A part of the app (`parts/`) is drawn by a screen, so it never imports a screen.
  {
    files: ['ui/src/parts/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^\\.\\./pages(/|$)',
              message: 'A part is drawn by a screen: it never imports one from pages/.',
            },
          ],
        },
      ],
    },
  },
  // No colour, weight or size of its own outside the design system: a screen reads the theme's
  // variables and `tokens.ts`. The design system, the tests and the mock harness (a page of
  // fixtures) are outside it.
  {
    files: ['ui/src/**/*.{ts,tsx}'],
    ignores: ['ui/src/design-system/**', 'ui/src/mock/**', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...COLOUR_RULES,
        ...WIDTH_RULES,
        ...OWN_PART_RULES,
        ...SEES_RULES,
      ],
    },
  },
  // The width rule alone over the two folders the block above leaves out: the gallery's own home, where a frame matters most, and the mock harness.
  {
    files: ['ui/src/design-system/**/*.{ts,tsx}', 'ui/src/mock/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...WIDTH_RULES, ...OWN_PART_RULES, ...SEES_RULES] },
  },
  // The one place Mantine's tooltip is drawn: the app's own, which keeps the colour rules.
  {
    files: ['ui/src/components/atoms/Tooltip.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...COLOUR_RULES, ...WIDTH_RULES, ...SEES_RULES] },
  },
  // The one place Mantine's password box is drawn, and the theme that dresses it: the other rules stay.
  {
    files: ['ui/src/components/atoms/PasswordBox.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...COLOUR_RULES, ...WIDTH_RULES, ...SEES_RULES] },
  },
  {
    files: ['ui/src/design-system/appTheme.ts'],
    rules: { 'no-restricted-syntax': ['error', ...WIDTH_RULES, ...SEES_RULES] },
  },
  // The one place a width is asked of a window: only the two width rules are off there.
  {
    files: ['ui/src/useMatches.ts'],
    rules: { 'no-restricted-syntax': ['error', ...COLOUR_RULES, ...OWN_PART_RULES, ...SEES_RULES] },
  },
  // The first draw of a load (`startTextSize`) asks the page's own width before React draws, so no hook can.
  {
    files: ['ui/src/textScale.ts'],
    rules: { 'no-restricted-syntax': ['error', ...COLOUR_RULES, ...OWN_PART_RULES, ...SEES_RULES] },
  },
  // The files that may name what the lint above refuses elsewhere, and the one place a bordered paper or the tokens' tables are checked.
  {
    files: ['ui/src/sees.ts', 'ui/src/fake.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...COLOUR_RULES, ...WIDTH_RULES, ...OWN_PART_RULES],
    },
  },
  {
    files: ['ui/src/nav.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...COLOUR_RULES,
        ...WIDTH_RULES,
        ...OWN_PART_RULES,
        SEES_COPY,
        SEES_PERSONAL,
        SEES_CAN,
      ],
    },
  },
  {
    files: ['ui/src/i18n/en.ts', 'ui/src/i18n/vi.ts', 'ui/src/permissionLabels.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...COLOUR_RULES,
        ...WIDTH_RULES,
        ...OWN_PART_RULES,
        SEES_COPY,
        SEES_PERSONAL,
        SEES_PERSON,
      ],
    },
  },
  {
    files: ['ui/src/parts/ProductForm.tsx', 'ui/src/pages/client/RecordPage.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...COLOUR_RULES,
        ...WIDTH_RULES,
        ...OWN_PART_RULES,
        ...SEES_RULES,
        BORDER_RULE,
      ],
    },
  },
  {
    files: ['ui/src/design-system/tokens.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...WIDTH_RULES,
        ...OWN_PART_RULES,
        ...SEES_RULES,
        TOKENS_RULE,
      ],
    },
  },
  { files: ['ui/**/*.{ts,tsx}'], extends: [reactHooks.configs.flat['recommended-latest']] },
  // What a test file may not do (qa.md rules 3 and 4): read a stylesheet as text, name a test after a bare number, or
  // end its name in a review's bracketed tag. A walk's "(390)" is no tag: a tag is a word and a number.
  {
    files: TEST_FILES,
    rules: { 'no-restricted-syntax': ['error', ...TEST_RULES] },
  },
  // A test that types sets up `userEvent.setup({ delay: null })` and types through it: a bare
  // `userEvent.type` waits a timer between keys and fails under load.
  {
    files: ['ui/**/*.test.{ts,tsx}', 'ui/tests/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...TEST_RULES,
        {
          selector: "CallExpression[callee.object.name='userEvent'][callee.property.name='type']",
          message:
            'Type through `const user = userEvent.setup({ delay: null })`: a bare `userEvent.type` fails under load.',
        },
        {
          selector: `Property[key.name='timeout'] > Literal[value>=${TEST_LIMIT}]`,
          message:
            "A wait ends before the test's limit, so that the red names what was not found: pass `SLOW` of `ui/tests/wait.ts` (qa.md rule 6).",
        },
      ],
    },
  },
);
