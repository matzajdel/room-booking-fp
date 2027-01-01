import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { left, right } from '../src/fp/either.js';
import { fromNullable, none, some } from '../src/fp/maybe.js';
import {
  compose,
  findFirst,
  isValidDateString,
  normalizeWhitespace,
  parsePositiveInt,
  parseStrictInt,
  pipe,
  trimToMaybe,
} from '../src/fp/utils.js';

describe('Maybe — prawa funktora, monady i ochrona przed null/undefined', () => {
  const id = <T>(x: T): T => x;
  const double = (n: number): number => n * 2;
  const inc = (n: number): number => n + 1;
  const safeHalf = (n: number) => (n % 2 === 0 ? some(n / 2) : none<number>());
  const safeReciprocal = (n: number) => (n !== 0 ? some(1 / n) : none<number>());

  it('prawo tożsamości funktora: m.map(id) ≡ m', () => {
    assert.equal(some(42).map(id).getOrElse(-1), 42);
    assert.equal(none<number>().map(id).isNone, true);
  });

  it('prawo kompozycji funktora: m.map(f).map(g) ≡ m.map(x => g(f(x)))', () => {
    const m = some(5);
    assert.equal(m.map(double).map(inc).getOrElse(-1), m.map((x) => inc(double(x))).getOrElse(-1));
    assert.equal(none<number>().map(double).map(inc).isNone, true);
  });

  it('lewa identyczność monady: some(x).flatMap(f) ≡ f(x)', () => {
    assert.equal(some(8).flatMap(safeHalf).getOrElse(-1), safeHalf(8).getOrElse(-1));
    assert.equal(some(7).flatMap(safeHalf).isNone, safeHalf(7).isNone);
  });

  it('prawa identyczność monady: m.flatMap(some) ≡ m', () => {
    assert.equal(some('fp').flatMap(some).getOrElse(''), 'fp');
    assert.equal(none<string>().flatMap(some).isNone, true);
  });

  it('łączność monady: m.flatMap(f).flatMap(g) ≡ m.flatMap(x => f(x).flatMap(g))', () => {
    const lhs = some(4).flatMap(safeHalf).flatMap(safeReciprocal);
    const rhs = some(4).flatMap((x) => safeHalf(x).flatMap(safeReciprocal));
    assert.equal(lhs.getOrElse(-1), rhs.getOrElse(-1));

    const lhsNone = some(0).flatMap(safeHalf).flatMap(safeReciprocal);
    const rhsNone = some(0).flatMap((x) => safeHalf(x).flatMap(safeReciprocal));
    assert.equal(lhsNone.isNone, true);
    assert.equal(rhsNone.isNone, true);
  });

  it('nie pozwala utworzyć Some(null) ani Some(undefined), ale dopuszcza wartości falsy (0, "", false)', () => {
    assert.equal(some(null as never).isNone, true);
    assert.equal(some(undefined as never).isNone, true);
    assert.equal(some(0).isSome, true);
    assert.equal(some(0).getOrElse(-1), 0);
    assert.equal(some('').isSome, true);
    assert.equal(some(false).isSome, true);
  });

  it('obsługuje fromNullable, filter, fold oraz toEither', () => {
    assert.equal(fromNullable('ok').isSome, true);
    assert.equal(fromNullable(null).isNone, true);
    assert.equal(fromNullable(undefined).isNone, true);

    assert.equal(some(10).filter((n) => n > 5).getOrElse(0), 10);
    assert.equal(some(2).filter((n) => n > 5).isNone, true);

    assert.equal(
      none<string>().fold(
        () => 'pusty',
        (v) => v
      ),
      'pusty'
    );
    assert.equal(
      some('wartość').fold(
        () => 'pusty',
        (v) => v.toUpperCase()
      ),
      'WARTOŚĆ'
    );

    const asRight = some(123).toEither(() => 'BRAK');
    assert.equal(asRight.isRight, true);
    assert.equal(asRight.getOrElse(0), 123);

    const asLeft = none<number>().toEither(() => 'BRAK');
    assert.equal(asLeft.isLeft, true);
    assert.equal(
      asLeft.fold(
        (e) => e,
        () => 'OK'
      ),
      'BRAK'
    );
  });
});

describe('Either — prawa funktora i monady', () => {
  const id = <T>(x: T): T => x;
  const f = (n: number) => (n > 0 ? right<number, string>(n * 2) : left<string, number>('NEG'));
  const g = (n: number) => (n < 10 ? right<string, string>(`ok:${n}`) : left<string, string>('BIG'));

  it('prawo tożsamości funktora', () => {
    assert.equal(right<number, string>(7).map(id).getOrElse(-1), 7);
    assert.equal(left<string, number>('ERR').map(id).isLeft, true);
  });

  it('prawo kompozycji funktora', () => {
    const e = right<number, string>(3);
    assert.equal(
      e.map((x) => x + 1).map((x) => x * 10).getOrElse(-1),
      e.map((x) => (x + 1) * 10).getOrElse(-1)
    );
  });

  it('lewa i prawa identyczność oraz łączność monady', () => {
    assert.equal(right<number, string>(3).flatMap(f).getOrElse(-1), f(3).getOrElse(-1));
    assert.equal(right<number, string>(9).flatMap(right).getOrElse(-1), 9);

    const lhs = right<number, string>(3).flatMap(f).flatMap(g);
    const rhs = right<number, string>(3).flatMap((x) => f(x).flatMap(g));
    assert.equal(lhs.getOrElse(''), rhs.getOrElse(''));
    assert.equal(lhs.getOrElse(''), 'ok:6');

    const failed = right<number, string>(8).flatMap(f).flatMap(g);
    assert.equal(
      failed.fold(
        (err) => err,
        () => 'NONE'
      ),
      'BIG'
    );
  });

  it('mapLeft transformuje błąd bez dotykania Right', () => {
    const errMapped = left<string, number>('boom').mapLeft((e) => e.toUpperCase());
    assert.equal(
      errMapped.fold(
        (e) => e,
        () => ''
      ),
      'BOOM'
    );
    const okUnchanged = right<number, string>(42).mapLeft((e) => e.toUpperCase());
    assert.equal(okUnchanged.getOrElse(0), 42);
  });
});

describe('FP utils', () => {
  it('pipe, compose i normalizeWhitespace działają poprawnie', () => {
    const result = pipe(
      '  hello  ',
      (s) => s.trim(),
      (s) => s.toUpperCase(),
      (s) => `${s}!`
    );
    assert.equal(result, 'HELLO!');

    const fn = compose(
      (n: number) => n + 1,
      (s: string) => s.length
    );
    assert.equal(fn('abc'), 4);
    assert.equal(normalizeWhitespace('  dużo   spacji \t tutaj '), 'dużo spacji tutaj');
  });

  it('parsery, findFirst i walidator daty zwracają poprawne wartości', () => {
    assert.equal(trimToMaybe('   ').isNone, true);
    assert.equal(trimToMaybe('  notatka ').getOrElse(''), 'notatka');
    assert.equal(parseStrictInt('12').getOrElse(-1), 12);
    assert.equal(parseStrictInt('12.5').isNone, true);
    assert.equal(parsePositiveInt('0').isNone, true);
    assert.equal(parsePositiveInt('4').getOrElse(-1), 4);
    assert.equal(isValidDateString('2026-12-28'), true);
    assert.equal(isValidDateString('2026-02-30'), false);
    assert.equal(isValidDateString('28-12-2026'), false);
    assert.equal(findFirst([1, 2, 3], (n) => n === 2).getOrElse(-1), 2);
    assert.equal(findFirst([1, 2, 3], (n) => n === 9).isNone, true);
  });
});
