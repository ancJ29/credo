import type { CustomField } from '@credo/shared';
import { screen } from '@testing-library/react';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { drawnColumns, sizedColumns } from '../listColumns';
import type { Shown } from '../listSheet';
import { kindTable, ownKindKey } from './kindTable';

const t = ((key: string) => key) as unknown as TFunction;
const label = (word: string) => ({ vi: word, en: word });
const field = (key: string, kind: CustomField['kind'], inList: boolean): CustomField => ({
  key,
  label: label(key),
  kind,
  options: kind === 'choice' ? [{ value: 'a', label: label('Loại A') }] : [],
  inList,
});
const fields = [
  field('zone', 'text', true),
  field('since', 'date', false),
  field('grade', 'choice', true),
];
const tableOf = (kind: 'customers' | 'products', own: readonly CustomField[] = fields) =>
  kindTable({ kind, fields: own, language: 'vi', t });
const keys = (columns: readonly { key: string }[]) => columns.map(({ key }) => key);
const row = (more: Partial<Shown> = {}, own: Record<string, unknown> = {}): Shown => ({
  id: 'r1',
  code: 'KH-1',
  name: 'Lan',
  phone: '0900 000 001',
  address: 'Quận 1',
  note: '',
  own,
  ...more,
});

describe('the customers’ and the products’ columns, declared once', () => {
  it('each kind offers its own facts in order, then every own field of the company', () => {
    expect(keys(tableOf('customers').columns)).toEqual([
      'phone',
      'address',
      'note',
      'own:zone',
      'own:since',
      'own:grade',
    ]);
    expect(keys(tableOf('products', []).columns)).toEqual(['unit', 'price', 'stocked', 'note']);
    expect(ownKindKey({ key: 'zone' })).toBe('own:zone');
    expect(tableOf('customers').groups).toEqual([
      { key: 'basic', label: 'person.basic' },
      { key: 'own', label: 'person.ownFields' },
    ]);
  });

  it('with no choice the table is today’s: the kind’s default facts, then the own fields the company ticked, at the widths it has always had', () => {
    const customers = drawnColumns(tableOf('customers').columns, {}, []);
    expect(keys(customers)).toEqual(['phone', 'address', 'own:zone', 'own:grade']);
    expect(
      sizedColumns(customers).map(({ width, oneLine, give, least }) => ({
        width,
        oneLine,
        give,
        least,
      })),
    ).toEqual([
      { width: 115, oneLine: true, give: undefined, least: undefined },
      { width: undefined, oneLine: undefined, give: undefined, least: undefined },
      { width: 100, oneLine: undefined, give: true, least: 80 },
      { width: 100, oneLine: undefined, give: true, least: 80 },
    ]);
    const products = sizedColumns(drawnColumns(tableOf('products', []).columns, {}, []));
    expect(
      products.map(({ key, width, number, oneLine }) => ({ key, width, number, oneLine })),
    ).toEqual([
      { key: 'unit', width: 115, number: undefined, oneLine: true },
      { key: 'price', width: undefined, number: true, oneLine: true },
      { key: 'stocked', width: undefined, number: undefined, oneLine: true },
    ]);
  });

  it('the cells say what the list has always said, and “—” for an empty fact that is off by default', () => {
    const { columns } = tableOf('customers');
    const cell = (key: string, shown: Shown) => columns.find((one) => one.key === key)!.cell(shown);
    expect(cell('phone', row())).toBe('0900 000 001');
    // an empty fact says "—" in every column, the ones drawn while nobody chose too
    expect(cell('phone', row({ phone: '' }))).toBe('—');
    expect(cell('address', row({ address: '' }))).toBe('—');
    expect(cell('note', row())).toBe('—');
    expect(cell('note', row({ note: 'Quen' }))).toBe('Quen');
    expect(cell('own:zone', row({}, { zone: 'Bắc' }))).toBe('Bắc');
    expect(cell('own:zone', row())).toBe('—');
    draw(<>{cell('own:grade', row({}, { grade: 'a' }))}</>, 'vi');
    expect(screen.getByText('Loại A')).toBeTruthy();
  });

  it('the search reads the note and an own field only: what it reads in every row already is left to it', () => {
    const { columns } = tableOf('customers');
    const words = (shown: Shown) => columns.flatMap((one) => one.words(shown));
    expect(words(row({ note: 'Quen' }, { zone: 'Bắc' }))).toEqual(['Quen', 'Bắc', '', '']);
    expect(tableOf('products', []).columns.flatMap((one) => one.words(row({ note: 'x' })))).toEqual(
      ['x'],
    );
  });

  it('with more than the default shown no column goes under what it needs: a phone, a unit and a price whole, a day whole, a text at least 140', () => {
    const wide = (kind: 'customers' | 'products') =>
      sizedColumns(drawnColumns(tableOf(kind).columns, { note: true, 'own:since': true }, []));
    const customers = wide('customers');
    expect(customers.map(({ key, width, firm }) => [key, width, firm])).toEqual([
      ['phone', 115, true],
      ['address', 140, true],
      ['note', 140, true],
      ['own:zone', 140, true],
      ['own:since', 110, true],
      ['own:grade', 100, true],
    ]);
    expect(customers[0].oneLine).toBe(true);
    const products = wide('products');
    expect(products.map(({ key, width }) => [key, width])).toEqual([
      ['unit', 115],
      ['price', 130],
      ['stocked', 140],
      ['note', 140],
      ['own:zone', 140],
      ['own:since', 110],
      ['own:grade', 100],
    ]);
    expect(products[1].number).toBe(true);
  });

  it('a company with no field ticked for the list still sizes its own columns, never dividing by nothing', () => {
    const { columns } = tableOf('customers', [field('since', 'date', false)]);
    const [own] = columns.filter(({ group }) => group === 'own');
    expect(own.width).toBe(200);
  });

  it('the two figures are offered only where the table is asked for them, after the tick of the stock, off while nobody chose, at the right, and the table without the ask is what it was', () => {
    const plain = kindTable({ kind: 'products', fields, language: 'vi', t });
    const asked = kindTable({ kind: 'products', fields, language: 'vi', t, stock: true });
    expect(keys(plain.columns)).toEqual([
      'unit',
      'price',
      'stocked',
      'note',
      'own:zone',
      'own:since',
      'own:grade',
    ]);
    expect(keys(asked.columns)).toEqual([
      'unit',
      'price',
      'stocked',
      'hand',
      'held',
      'note',
      'own:zone',
      'own:since',
      'own:grade',
    ]);
    // the ask for the customers' table adds nothing, and the rest of the answer is the same
    expect(
      kindTable({ kind: 'customers', fields, language: 'vi', t, stock: true }).columns,
    ).toHaveLength(tableOf('customers').columns.length);
    expect(asked.groups).toEqual(plain.groups);
    expect(keys(drawnColumns(asked.columns, {}, []))).toEqual(
      keys(drawnColumns(plain.columns, {}, [])),
    );
    const [hand, held] = asked.columns.filter(({ key }) => key === 'hand' || key === 'held');
    expect([hand.label, held.label]).toEqual(['lists.stock.hand', 'lists.stock.held']);
    expect([hand.byDefault, hand.number, hand.oneLine, hand.whole, hand.fit]).toEqual([
      false,
      true,
      true,
      true,
      150,
    ]);
    expect(
      keys(
        sizedColumns(drawnColumns(asked.columns, { hand: true, held: true }, [])).filter(
          ({ number }) => number,
        ),
      ),
    ).toEqual(['price', 'hand', 'held']);
  });

  it('a figure cell says nothing until the figures are known, what the row carries after, and the search reads none', () => {
    const [hand, held] = kindTable({
      kind: 'products',
      fields: [],
      language: 'vi',
      t,
      stock: true,
    }).columns.filter(({ key }) => key === 'hand' || key === 'held');
    const unknown = row();
    expect([hand.cell(unknown), held.cell(unknown)]).toEqual(['', '']);
    const known = row({ figures: { hand: '2,5', held: '—' } });
    expect([hand.cell(known), held.cell(known)]).toEqual(['2,5', '—']);
    expect([hand.words(known), held.words(known)]).toEqual([[], []]);
  });

  it('words-details#30: a figure below zero is in the danger tone with its minus kept, and one at zero or unknown is plain text', () => {
    const [hand, held] = kindTable({
      kind: 'products',
      fields: [],
      language: 'vi',
      t,
      stock: true,
    }).columns.filter(({ key }) => key === 'hand' || key === 'held');
    const short = row({ figures: { hand: '-3', held: '0' }, below: { hand: true, held: false } });
    expect(hand.cell(short)).not.toBe('-3');
    draw(<>{hand.cell(short)}</>, 'vi');
    const minus = screen.getByText('-3');
    expect(minus.getAttribute('style')).toContain('danger');
    expect(held.cell(short)).toBe('0');
  });
});

describe('a company’s own list of words as a column', () => {
  it('starts as wide as a list of choices does, to be read whole', () => {
    // enough own fields that the shared room is at its least
    const own = [
      field('notes', 'words', true),
      field('sizes', 'choices', true),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((key) => field(key, 'number', true)),
    ];
    const [words, choices, number] = ['own:notes', 'own:sizes', 'own:a'].map((key) =>
      tableOf('products', own).columns.find((one) => one.key === key)!,
    );
    expect([words.width, words.fit]).toEqual([choices.width, choices.fit]);
    expect(words.width as number).toBeGreaterThan(number.width as number);
  });
});
