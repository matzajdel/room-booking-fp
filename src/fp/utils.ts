import { type Maybe, none, some } from './maybe.js';

export function pipe<A, B>(value: A, ab: (a: A) => B): B;
export function pipe<A, B, C>(value: A, ab: (a: A) => B, bc: (b: B) => C): C;
export function pipe<A, B, C, D>(
  value: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D
): D;
export function pipe<A, B, C, D, E>(
  value: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E
): E;
export function pipe<A, B, C, D, E, F>(
  value: A,
  ab: (a: A) => B,
  bc: (b: B) => C,
  cd: (c: C) => D,
  de: (d: D) => E,
  ef: (e: E) => F
): F;
export function pipe(value: unknown, ...fns: ReadonlyArray<(arg: unknown) => unknown>): unknown {
  return fns.reduce((acc, fn) => fn(acc), value);
}

export const compose =
  <A, B, C>(bc: (b: B) => C, ab: (a: A) => B): ((a: A) => C) =>
  (a: A): C =>
    bc(ab(a));

export const trimToMaybe = (raw: string): Maybe<string> => {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? some(trimmed) : none();
};

const trimText = (text: string): string => text.trim();
const collapseSpaces = (text: string): string => text.replace(/\s+/g, ' ');

export const normalizeWhitespace = compose(collapseSpaces, trimText);

export const parseStrictInt = (raw: string): Maybe<number> => {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return none();
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? some(parsed) : none();
};

export const parsePositiveInt = (raw: string): Maybe<number> =>
  parseStrictInt(raw).filter((value) => value >= 1);

export const parseUnknownInt = (raw: unknown): Maybe<number> => {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) ? some(raw) : none();
  }
  if (typeof raw === 'string') {
    return parseStrictInt(raw);
  }
  return none();
};

export const parseUnknownString = (raw: unknown): Maybe<string> =>
  typeof raw === 'string' ? some(raw) : none();

export const padTwo = (value: number): string => String(value).padStart(2, '0');

export const formatDateISO = (date: Date): string =>
  `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;

export const addDays = (base: Date, days: number): Date => {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return copy;
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isValidDateString = (value: string): boolean => {
  const match = ISO_DATE_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const candidate = new Date(year, month - 1, day);
  return (
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day
  );
};

export const findFirst = <T extends NonNullable<unknown>>(
  items: readonly T[],
  predicate: (item: T) => boolean
): Maybe<T> =>
  items.reduce<Maybe<T>>(
    (found, item) => (found.isSome ? found : predicate(item) ? some(item) : none()),
    none()
  );
