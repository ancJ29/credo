// Case 11 of docs/plans/2026-11-20-design-fixes.md: no resolved style of any screen moves on any of
// the ten colours. Every screen of the walks page is drawn once, as the capture draws it, in both
// languages; each element's declarations are resolved (the cascade, the variables), class names
// left out since a stylesheet's are hashed from its text; and the theme's root variables are read for
// each of ten colours (the theme's own style element, as Mantine writes it). That is the half held
// per colour: what a colour's resolver computes (`variantColorResolver`, the checks' `iconColor`) is
// held at the scene's own colour only (item 644). One hash a screen and colour is held against
// `resolved.pinned.txt`. Equal resolved styles draw equal pixels only for what is hashed: text and
// attributes (an SVG's `fill`, an image's `src`) are not, so the walks run stays the verdict. `RESOLVED_WRITE=1` rewrites the file, its diff to be read.
import { describe, expect, it } from 'vitest';
import {
  checkTheSharesHoldEveryScreen,
  everyScreenOnTenColours,
  hashOf,
  pinsEveryScreen,
  resolvedLines,
} from './resolved-support';

describe('the resolved style of a screen', () => {
  const sheet =
    '.a{color:var(--c);padding:4px}.a:hover{color:red}.b{margin:0}@media (max-width:600px){.a{padding:2px}}' +
    '@layer base{.a{color:blue}}.a::before{content:"x"}';
  const theme = (value: string) => `<style data-mantine-styles="true">:root{--c:${value}}</style>`;
  const page = (name: string, value = '#111') =>
    `<div class="${name}" style="top:1px"><span class="b">t</span></div>${theme(value)}`;
  const rename = (text: string) => text.replaceAll('.a', '.z');

  it('leaves class names out: a class renamed in a stylesheet and its markup moves nothing', () => {
    const before = hashOf(resolvedLines(sheet, page('a'), 'en'));
    const after = hashOf(resolvedLines(rename(sheet), page('z'), 'en'));
    expect(after).toBe(before);
  });

  it('moves with a value of a role, read through its variable', () => {
    const before = hashOf(resolvedLines(sheet, page('a'), 'en'));
    expect(hashOf(resolvedLines(sheet, page('a', '#222'), 'en'))).not.toBe(before);
    expect(hashOf(resolvedLines(sheet, page('a'), 'en', ':root{--c:#222}'))).not.toBe(before);
  });

  it('lets the theme win a root variable the app stylesheet also writes, as the page does', () => {
    const lines = resolvedLines(
      ':root{--c:#aaa;--d:#ddd}.a{color:var(--c);margin:var(--d)}',
      `<p class="a">t</p>${theme('#222')}`,
      'en',
    );
    const mine = lines.find((line) => line.includes(' p '))!;
    expect(mine).toContain('|color=#222');
    expect(mine).toContain('|margin=#ddd');
  });

  it('reads the cascade: inline over a rule, a layer under none, a fallback for a missing variable', () => {
    const lines = resolvedLines(
      '.a{color:var(--none, green);margin:1px !important}.a{margin:2px}@layer base{.a{padding:3px}}.a{padding:4px}',
      `<p class="a" style="margin:9px">t</p>`,
      'en',
    );
    const mine = lines.find((line) => line.includes(' p '))!;
    expect(mine).toContain('|color=green');
    expect(mine).toContain('|margin=1px');
    expect(mine).toContain('|padding=4px');
  });
});

checkTheSharesHoldEveryScreen();
// This share keeps the describe's own name; the other two files' are named by their share.
describe('every screen of the walks page, on ten colours', () => {
  everyScreenOnTenColours(0);
});
pinsEveryScreen();
