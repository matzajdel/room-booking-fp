class Left {
    error;
    isLeft = true;
    isRight = false;
    constructor(error) {
        this.error = error;
    }
    map(_fn) {
        return left(this.error);
    }
    mapLeft(fn) {
        return left(fn(this.error));
    }
    flatMap(_fn) {
        return left(this.error);
    }
    fold(onLeft, _onRight) {
        return onLeft(this.error);
    }
    getOrElse(defaultValue) {
        return defaultValue;
    }
}
class Right {
    value;
    isLeft = false;
    isRight = true;
    constructor(value) {
        this.value = value;
    }
    map(fn) {
        return right(fn(this.value));
    }
    mapLeft(_fn) {
        return right(this.value);
    }
    flatMap(fn) {
        return fn(this.value);
    }
    fold(_onLeft, onRight) {
        return onRight(this.value);
    }
    getOrElse(_defaultValue) {
        return this.value;
    }
}
export const left = (error) => new Left(error);
export const right = (value) => new Right(value);
