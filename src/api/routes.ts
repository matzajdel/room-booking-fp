import { Router } from 'express';
import { type BookingStore } from '../data/store.js';
import {
  cancelReservation,
  createReservation,
  filterReservations,
  filterRooms,
  findReservationById,
  getRoomSlots,
  suggestBestRoom,
} from '../domain/reservationService.js';
import { mapReservationsToDTO, toReservationDTO } from '../domain/slots.js';
import {
  type CreateReservationInput,
  type DomainError,
  type SuggestionInput,
  validationError,
} from '../domain/types.js';
import {
  validateDateFormat,
  validateOptionalEquipment,
  validateSuggestionInput,
} from '../domain/validation.js';
import { type Either, left, right } from '../fp/either.js';
import { fromNullable, type Maybe, none, some } from '../fp/maybe.js';
import { formatDateISO, parsePositiveInt, parseUnknownInt, parseUnknownString } from '../fp/utils.js';
import { readOptionalParam, sendEither, sendMaybe, sendMaybeOk } from './httpAdapter.js';

const asRecord = (body: unknown): Record<string, unknown> =>
  typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};

const parseRequiredString = (
  record: Record<string, unknown>,
  key: string,
  label: string
): Either<DomainError, string> =>
  fromNullable(record[key])
    .flatMap(parseUnknownString)
    .toEither(() => validationError(`Pole "${label}" musi być tekstem.`));

const parseRequiredInt = (
  record: Record<string, unknown>,
  key: string,
  label: string
): Either<DomainError, number> =>
  fromNullable(record[key])
    .flatMap(parseUnknownInt)
    .toEither(() => validationError(`Pole "${label}" musi być liczbą całkowitą.`));

const parseOptionalStringField = (
  record: Record<string, unknown>,
  key: string
): Maybe<string> => fromNullable(record[key]).flatMap(parseUnknownString);

const parseCreateBody = (body: unknown): Either<DomainError, CreateReservationInput> => {
  const record = asRecord(body);
  return parseRequiredString(record, 'roomId', 'Sala').flatMap((roomId) =>
    parseRequiredString(record, 'guestName', 'Imię rezerwującego').flatMap((guestName) =>
      parseRequiredString(record, 'date', 'Data').flatMap((date) =>
        parseRequiredInt(record, 'startHour', 'Godzina od').flatMap((startHour) =>
          parseRequiredInt(record, 'endHour', 'Godzina do').flatMap((endHour) =>
            parseRequiredInt(record, 'attendees', 'Liczba osób').map((attendees) => ({
              roomId,
              guestName,
              date,
              startHour,
              endHour,
              attendees,
              notes: parseOptionalStringField(record, 'notes'),
            }))
          )
        )
      )
    )
  );
};

const parseSuggestBody = (body: unknown): Either<DomainError, SuggestionInput> => {
  const record = asRecord(body);
  return parseRequiredString(record, 'date', 'Data').flatMap((date) =>
    parseRequiredInt(record, 'startHour', 'Godzina od').flatMap((startHour) =>
      parseRequiredInt(record, 'endHour', 'Godzina do').flatMap((endHour) =>
        parseRequiredInt(record, 'attendees', 'Liczba osób').map((attendees) => ({
          date,
          startHour,
          endHour,
          attendees,
          equipment: parseOptionalStringField(record, 'equipment'),
        }))
      )
    )
  );
};

const parseOptionalMinCapacity = (raw: Maybe<string>): Either<DomainError, Maybe<number>> =>
  raw.fold(
    () => right<Maybe<number>, DomainError>(none()),
    (value) =>
      parsePositiveInt(value)
        .map((n): Maybe<number> => some(n))
        .toEither(() =>
          validationError('Parametr "minCapacity" musi być dodatnią liczbą całkowitą.')
        )
  );

const parseOptionalDate = (raw: Maybe<string>): Either<DomainError, Maybe<string>> =>
  raw.fold(
    () => right<Maybe<string>, DomainError>(none()),
    (value) => validateDateFormat(value).map((date): Maybe<string> => some(date))
  );

export const createApiRouter = (store: BookingStore): Router => {
  const router = Router();

  router.get('/rooms', (req, res) => {
    const minCapParam = readOptionalParam(req.query.minCapacity);
    const equipmentParam = readOptionalParam(req.query.equipment);

    const result = parseOptionalMinCapacity(minCapParam).flatMap((minCapacity) =>
      validateOptionalEquipment(equipmentParam).map((equipment) =>
        filterRooms(store.getRooms(), { minCapacity, equipment })
      )
    );

    sendEither(res, result);
  });

  router.get('/rooms/:id/slots', (req, res) => {
    const roomId = readOptionalParam(req.params.id).getOrElse('');
    const dateParam = readOptionalParam(req.query.date).getOrElse(formatDateISO(new Date()));

    const result = getRoomSlots(store.getRooms(), store.getReservations(), roomId, dateParam);
    sendEither(res, result);
  });

  router.get('/reservations', (req, res) => {
    const roomId = readOptionalParam(req.query.roomId);
    const dateParam = readOptionalParam(req.query.date);

    const result = parseOptionalDate(dateParam).map((date) => {
      const filtered = filterReservations(store.getReservations(), { roomId, date });
      return mapReservationsToDTO(store.getRooms(), filtered);
    });

    sendEither(res, result);
  });

  router.get('/reservations/:id', (req, res) => {
    const reservationId = readOptionalParam(req.params.id).getOrElse('');
    const found = findReservationById(store.getReservations(), reservationId).map((reservation) =>
      toReservationDTO(store.getRooms(), reservation)
    );

    sendMaybe(res, found, `Nie znaleziono rezerwacji o ID "${reservationId}".`);
  });

  router.post('/reservations', (req, res) => {
    const result = parseCreateBody(req.body)
      .flatMap((input) =>
        createReservation(
          store.getRooms(),
          store.getReservations(),
          input,
          new Date(),
          store.peekNextId()
        )
      )
      .map((created) => {
        store.commitReservations(created.reservations, true);
        return created.reservationDTO;
      });

    sendEither(res, result, 201);
  });

  router.post('/reservations/suggest', (req, res) => {
    const validated = parseSuggestBody(req.body).flatMap(validateSuggestionInput);

    validated.fold(
      (error) => sendEither(res, left(error)),
      (criteria) => {
        const bestRoom = suggestBestRoom(store.getRooms(), store.getReservations(), criteria);
        return sendMaybeOk(
          res,
          bestRoom,
          'Brak dostępnej sali spełniającej podane kryteria (termin, pojemność, wyposażenie).'
        );
      }
    );
  });

  router.delete('/reservations/:id', (req, res) => {
    const reservationId = readOptionalParam(req.params.id).getOrElse('');

    const result = cancelReservation(
      store.getRooms(),
      store.getReservations(),
      reservationId
    ).map((removed) => {
      store.commitReservations(removed.reservations);
      return removed.cancelledDTO;
    });

    sendEither(res, result);
  });

  return router;
};
