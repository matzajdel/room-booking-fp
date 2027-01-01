import { none, some } from './maybe.js';
export function pipe(value, ...fns) {
    return fns.reduce((acc, fn) => fn(acc), value);
}
export const compose = (bc, ab) => (a) => bc(ab(a));
export const trimToMaybe = (raw) => {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? some(trimmed) : none();
};
const trimText = (text) => text.trim();
const collapseSpaces = (text) => text.replace(/\s+/g, ' ');
export const normalizeWhitespace = compose(collapseSpaces, trimText);
export const parseStrictInt = (raw) => {
    const trimmed = raw.trim();
    if (!/^-?\d+$/.test(trimmed)) {
        return none();
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? some(parsed) : none();
};
export const parsePositiveInt = (raw) => parseStrictInt(raw).filter((value) => value >= 1);
export const parseUnknownInt = (raw) => {
    if (typeof raw === 'number') {
        return Number.isSafeInteger(raw) ? some(raw) : none();
    }
    if (typeof raw === 'string') {
        return parseStrictInt(raw);
    }
    return none();
};
export const parseUnknownString = (raw) => typeof raw === 'string' ? some(raw) : none();
export const padTwo = (value) => String(value).padStart(2, '0');
export const formatDateISO = (date) => `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`;
export const addDays = (base, days) => {
    const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
    return copy;
};
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
export const isValidDateString = (value) => {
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
    return (candidate.getFullYear() === year &&
        candidate.getMonth() === month - 1 &&
        candidate.getDate() === day);
};
export const findFirst = (items, predicate) => items.reduce((found, item) => (found.isSome ? found : predicate(item) ? some(item) : none()), none());
