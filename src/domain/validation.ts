import { type Either, left, right } from '../fp/either.js';
import { type Maybe, none, some } from '../fp/maybe.js';
import {
  formatDateISO,
  isValidDateString,
  normalizeWhitespace,
  trimToMaybe,
} from '../fp/utils.js';
import {
  ALL_EQUIPMENT,
  capacityExceededError,
  type CreateReservationInput,
  type DomainError,
  type Equipment,
  invalidTimeRangeError,
  isEquipment,
  pastDateError,
  type Reservation,
  type Room,
  type RoomSuggestionCriteria,
  type SuggestionInput,
  timeConflictError,
  type ValidatedReservationInput,
  validationError,
} from './types.js';
import { doRangesOverlap, formatTimeRange, WORK_END_HOUR, WORK_START_HOUR } from './slots.js';

const MAX_NOTES_LENGTH = 200;

export const validateNonEmptyText = (
  fieldLabel: string,
  value: string
): Either<DomainError, string> =>
  trimToMaybe(value)
    .map(normalizeWhitespace)
    .toEither(() => validationError(`Pole "${fieldLabel}" nie może być puste.`));

export const validateDateFormat = (rawDate: string): Either<DomainError, string> =>
  trimToMaybe(rawDate)
    .toEither(() => validationError('Data jest wymagana w formacie YYYY-MM-DD.'))
    .flatMap((date) =>
      isValidDateString(date)
        ? right(date)
        : left(
            validationError(
              `Nieprawidłowy format lub wartość daty: "${date}". Wymagany format YYYY-MM-DD.`
            )
          )
    );

export const validateNotPastDate = (date: string, now: Date): Either<DomainError, string> => {
  const today = formatDateISO(now);
  return date >= today
    ? right(date)
    : left(
        pastDateError(
          `Nie można wybrać daty w przeszłości (${date}). Najwcześniejsza możliwa data to ${today}.`
        )
      );
};

export const validateTimeRange = (
  startHour: number,
  endHour: number
): Either<DomainError, { readonly startHour: number; readonly endHour: number }> => {
  if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) {
    return left(invalidTimeRangeError('Godziny rozpoczęcia i zakończenia muszą być liczbami całkowitymi.'));
  }
  if (
    startHour < WORK_START_HOUR ||
    startHour >= WORK_END_HOUR ||
    endHour <= WORK_START_HOUR ||
    endHour > WORK_END_HOUR
  ) {
    return left(
      invalidTimeRangeError(
        `Rezerwacje są możliwe wyłącznie w godzinach pracy 0${WORK_START_HOUR}:00–${WORK_END_HOUR}:00.`
      )
    );
  }
  if (endHour <= startHour) {
    return left(
      invalidTimeRangeError('Godzina zakończenia musi być późniejsza niż godzina rozpoczęcia.')
    );
  }
  return right({ startHour, endHour });
};

export const validateAttendees = (attendees: number): Either<DomainError, number> =>
  Number.isInteger(attendees) && attendees >= 1
    ? right(attendees)
    : left(validationError('Liczba uczestników musi być liczbą całkowitą co najmniej równą 1.'));

export const validateOptionalEquipment = (
  rawEquipment: Maybe<string>
): Either<DomainError, Maybe<Equipment>> =>
  rawEquipment
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .fold(
      () => right<Maybe<Equipment>, DomainError>(none()),
      (value) =>
        isEquipment(value)
          ? right<Maybe<Equipment>, DomainError>(some(value))
          : left(
              validationError(
                `Nieznany typ wyposażenia: "${value}". Dozwolone: ${ALL_EQUIPMENT.join(', ')}.`
              )
            )
    );

export const validateNotes = (rawNotes: Maybe<string>): Either<DomainError, Maybe<string>> => {
  const cleaned = rawNotes.map(normalizeWhitespace).filter((text) => text.length > 0);
  return cleaned.fold(
    () => right<Maybe<string>, DomainError>(none()),
    (text) =>
      text.length <= MAX_NOTES_LENGTH
        ? right<Maybe<string>, DomainError>(some(text))
        : left(
            validationError(`Notatka może zawierać maksymalnie ${MAX_NOTES_LENGTH} znaków.`)
          )
  );
};

export const validateRoomCapacity = (
  room: Room,
  attendees: number
): Either<DomainError, Room> =>
  attendees <= room.capacity
    ? right(room)
    : left(capacityExceededError(room.name, room.capacity, attendees));

export const validateNoTimeConflict = (
  reservations: readonly Reservation[],
  room: Room,
  date: string,
  startHour: number,
  endHour: number
): Either<DomainError, Room> => {
  const hasConflict = reservations.some(
    (reservation) =>
      reservation.roomId === room.id &&
      reservation.date === date &&
      doRangesOverlap(startHour, endHour, reservation.startHour, reservation.endHour)
  );

  return hasConflict
    ? left(timeConflictError(room.name, date, formatTimeRange(startHour, endHour)))
    : right(room);
};

export const validateCreateReservationInput = (
  input: CreateReservationInput
): Either<DomainError, ValidatedReservationInput> =>
  validateNonEmptyText('Sala', input.roomId).flatMap((roomId) =>
    validateNonEmptyText('Imię rezerwującego', input.guestName).flatMap((guestName) =>
      validateDateFormat(input.date).flatMap((date) =>
        validateTimeRange(input.startHour, input.endHour).flatMap(({ startHour, endHour }) =>
          validateAttendees(input.attendees).flatMap((attendees) =>
            validateNotes(input.notes).map((notes) => ({
              roomId,
              guestName,
              date,
              startHour,
              endHour,
              attendees,
              notes,
            }))
          )
        )
      )
    )
  );

export const validateSuggestionInput = (
  input: SuggestionInput,
  now: Date
): Either<DomainError, RoomSuggestionCriteria> =>
  validateDateFormat(input.date)
    .flatMap((date) => validateNotPastDate(date, now))
    .flatMap((date) =>
      validateTimeRange(input.startHour, input.endHour).flatMap(({ startHour, endHour }) =>
        validateAttendees(input.attendees).flatMap((attendees) =>
          validateOptionalEquipment(input.equipment).map((equipment) => ({
            date,
            startHour,
            endHour,
            attendees,
            equipment,
          }))
        )
      )
    );
