export interface Either<L, R> {
  readonly isLeft: boolean;
  readonly isRight: boolean;
  map<U>(fn: (value: R) => U): Either<L, U>;
  mapLeft<U>(fn: (error: L) => U): Either<U, R>;
  flatMap<U>(fn: (value: R) => Either<L, U>): Either<L, U>;
  fold<U>(onLeft: (error: L) => U, onRight: (value: R) => U): U;
  getOrElse(defaultValue: R): R;
}

class Left<L, R> implements Either<L, R> {
  readonly isLeft = true;
  readonly isRight = false;

  constructor(private readonly error: L) {}

  map<U>(_fn: (value: R) => U): Either<L, U> {
    return left<L, U>(this.error);
  }

  mapLeft<U>(fn: (error: L) => U): Either<U, R> {
    return left<U, R>(fn(this.error));
  }

  flatMap<U>(_fn: (value: R) => Either<L, U>): Either<L, U> {
    return left<L, U>(this.error);
  }

  fold<U>(onLeft: (error: L) => U, _onRight: (value: R) => U): U {
    return onLeft(this.error);
  }

  getOrElse(defaultValue: R): R {
    return defaultValue;
  }
}

class Right<L, R> implements Either<L, R> {
  readonly isLeft = false;
  readonly isRight = true;

  constructor(private readonly value: R) {}

  map<U>(fn: (value: R) => U): Either<L, U> {
    return right<U, L>(fn(this.value));
  }

  mapLeft<U>(_fn: (error: L) => U): Either<U, R> {
    return right<R, U>(this.value);
  }

  flatMap<U>(fn: (value: R) => Either<L, U>): Either<L, U> {
    return fn(this.value);
  }

  fold<U>(_onLeft: (error: L) => U, onRight: (value: R) => U): U {
    return onRight(this.value);
  }

  getOrElse(_defaultValue: R): R {
    return this.value;
  }
}

export const left = <L, R = never>(error: L): Either<L, R> => new Left<L, R>(error);

export const right = <R, L = never>(value: R): Either<L, R> => new Right<L, R>(value);
