import { type Either, left, right } from './either.js';

export interface Maybe<T> {
  readonly isSome: boolean;
  readonly isNone: boolean;
  map<U extends NonNullable<unknown>>(fn: (value: T) => U): Maybe<U>;
  flatMap<U extends NonNullable<unknown>>(fn: (value: T) => Maybe<U>): Maybe<U>;
  filter(predicate: (value: T) => boolean): Maybe<T>;
  getOrElse(defaultValue: T): T;
  fold<U>(onNone: () => U, onSome: (value: T) => U): U;
  toEither<L>(onNoneError: () => L): Either<L, T>;
}

class Some<T extends NonNullable<unknown>> implements Maybe<T> {
  readonly isSome = true;
  readonly isNone = false;

  constructor(private readonly value: T) {}

  map<U extends NonNullable<unknown>>(fn: (value: T) => U): Maybe<U> {
    return some(fn(this.value));
  }

  flatMap<U extends NonNullable<unknown>>(fn: (value: T) => Maybe<U>): Maybe<U> {
    return fn(this.value);
  }

  filter(predicate: (value: T) => boolean): Maybe<T> {
    return predicate(this.value) ? this : none<T>();
  }

  getOrElse(_defaultValue: T): T {
    return this.value;
  }

  fold<U>(_onNone: () => U, onSome: (value: T) => U): U {
    return onSome(this.value);
  }

  toEither<L>(_onNoneError: () => L): Either<L, T> {
    return right<T, L>(this.value);
  }
}

class None<T> implements Maybe<T> {
  readonly isSome = false;
  readonly isNone = true;

  map<U extends NonNullable<unknown>>(_fn: (value: T) => U): Maybe<U> {
    return none<U>();
  }

  flatMap<U extends NonNullable<unknown>>(_fn: (value: T) => Maybe<U>): Maybe<U> {
    return none<U>();
  }

  filter(_predicate: (value: T) => boolean): Maybe<T> {
    return this;
  }

  getOrElse(defaultValue: T): T {
    return defaultValue;
  }

  fold<U>(onNone: () => U, _onSome: (value: T) => U): U {
    return onNone();
  }

  toEither<L>(onNoneError: () => L): Either<L, T> {
    return left<L, T>(onNoneError());
  }
}

const NONE_INSTANCE = new None<never>();

export const some = <T extends NonNullable<unknown>>(value: T): Maybe<T> =>
  value === null || value === undefined ? none<T>() : new Some<T>(value);

export const none = <T = never>(): Maybe<T> => NONE_INSTANCE;

export const fromNullable = <T>(value: T | null | undefined): Maybe<NonNullable<T>> =>
  value === null || value === undefined ? none<NonNullable<T>>() : some(value);
