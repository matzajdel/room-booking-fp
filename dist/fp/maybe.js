import { left, right } from './either.js';
class Some {
    value;
    isSome = true;
    isNone = false;
    constructor(value) {
        this.value = value;
    }
    map(fn) {
        return some(fn(this.value));
    }
    flatMap(fn) {
        return fn(this.value);
    }
    filter(predicate) {
        return predicate(this.value) ? this : none();
    }
    getOrElse(_defaultValue) {
        return this.value;
    }
    fold(_onNone, onSome) {
        return onSome(this.value);
    }
    toEither(_onNoneError) {
        return right(this.value);
    }
}
class None {
    isSome = false;
    isNone = true;
    map(_fn) {
        return none();
    }
    flatMap(_fn) {
        return none();
    }
    filter(_predicate) {
        return this;
    }
    getOrElse(defaultValue) {
        return defaultValue;
    }
    fold(onNone, _onSome) {
        return onNone();
    }
    toEither(onNoneError) {
        return left(onNoneError());
    }
}
const NONE_INSTANCE = new None();
export const some = (value) => value === null || value === undefined ? none() : new Some(value);
export const none = () => NONE_INSTANCE;
export const fromNullable = (value) => value === null || value === undefined ? none() : some(value);
