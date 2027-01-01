import { left, right } from '../fp/either.js';
import { none, some } from '../fp/maybe.js';
import { formatDateISO, isValidDateString, normalizeWhitespace, trimToMaybe, } from '../fp/utils.js';
import { ALL_EQUIPMENT, capacityExceededError, invalidTimeRangeError, isEquipment, pastDateError, timeConflictError, validationError, } from './types.js';
import { doRangesOverlap, formatTimeRange, WORK_END_HOUR, WORK_START_HOUR } from './slots.js';
const MAX_NOTES_LENGTH = 200;
export const validateNonEmptyText = (fieldLabel, value) => trimToMaybe(value)
    .map(normalizeWhitespace)
    .toEither(() => validationError(`Pole "${fieldLabel}" nie może być puste.`));
export const validateDateFormat = (rawDate) => trimToMaybe(rawDate)
    .toEither(() => validationError('Data jest wymagana w formacie YYYY-MM-DD.'))
    .flatMap((date) => isValidDateString(date)
    ? right(date)
    : left(validationError(`Nieprawidłowy format lub wartość daty: "${date}". Wymagany format YYYY-MM-DD.`)));
export const validateNotPastDate = (date, now) => {
    const today = formatDateISO(now);
    return date >= today
        ? right(date)
        : left(pastDateError(`Nie można wybrać daty w przeszłości (${date}). Najwcześniejsza możliwa data to ${today}.`));
};
export const validateTimeRange = (startHour, endHour) => {
    if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) {
        return left(invalidTimeRangeError('Godziny rozpoczęcia i zakończenia muszą być liczbami całkowitymi.'));
    }
    if (startHour < WORK_START_HOUR ||
        startHour >= WORK_END_HOUR ||
        endHour <= WORK_START_HOUR ||
        endHour > WORK_END_HOUR) {
        return left(invalidTimeRangeError(`Rezerwacje są możliwe wyłącznie w godzinach pracy 0${WORK_START_HOUR}:00–${WORK_END_HOUR}:00.`));
    }
    if (endHour <= startHour) {
        return left(invalidTimeRangeError('Godzina zakończenia musi być późniejsza niż godzina rozpoczęcia.'));
    }
    return right({ startHour, endHour });
};
export const validateAttendees = (attendees) => Number.isInteger(attendees) && attendees >= 1
    ? right(attendees)
    : left(validationError('Liczba uczestników musi być liczbą całkowitą co najmniej równą 1.'));
export const validateOptionalEquipment = (rawEquipment) => rawEquipment
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .fold(() => right(none()), (value) => isEquipment(value)
    ? right(some(value))
    : left(validationError(`Nieznany typ wyposażenia: "${value}". Dozwolone: ${ALL_EQUIPMENT.join(', ')}.`)));
export const validateNotes = (rawNotes) => {
    const cleaned = rawNotes.map(normalizeWhitespace).filter((text) => text.length > 0);
    return cleaned.fold(() => right(none()), (text) => text.length <= MAX_NOTES_LENGTH
        ? right(some(text))
        : left(validationError(`Notatka może zawierać maksymalnie ${MAX_NOTES_LENGTH} znaków.`)));
};
export const validateRoomCapacity = (room, attendees) => attendees <= room.capacity
    ? right(room)
    : left(capacityExceededError(room.name, room.capacity, attendees));
export const validateNoTimeConflict = (reservations, room, date, startHour, endHour) => {
    const hasConflict = reservations.some((reservation) => reservation.roomId === room.id &&
        reservation.date === date &&
        doRangesOverlap(startHour, endHour, reservation.startHour, reservation.endHour));
    return hasConflict
        ? left(timeConflictError(room.name, date, formatTimeRange(startHour, endHour)))
        : right(room);
};
export const validateCreateReservationInput = (input) => validateNonEmptyText('Sala', input.roomId).flatMap((roomId) => validateNonEmptyText('Imię rezerwującego', input.guestName).flatMap((guestName) => validateDateFormat(input.date).flatMap((date) => validateTimeRange(input.startHour, input.endHour).flatMap(({ startHour, endHour }) => validateAttendees(input.attendees).flatMap((attendees) => validateNotes(input.notes).map((notes) => ({
    roomId,
    guestName,
    date,
    startHour,
    endHour,
    attendees,
    notes,
})))))));
export const validateSuggestionInput = (input, now) => validateDateFormat(input.date)
    .flatMap((date) => validateNotPastDate(date, now))
    .flatMap((date) => validateTimeRange(input.startHour, input.endHour).flatMap(({ startHour, endHour }) => validateAttendees(input.attendees).flatMap((attendees) => validateOptionalEquipment(input.equipment).map((equipment) => ({
    date,
    startHour,
    endHour,
    attendees,
    equipment,
})))));
