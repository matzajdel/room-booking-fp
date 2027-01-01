import { type Either } from '../fp/either.js';
import { type Maybe, none, some } from '../fp/maybe.js';
import { findFirst, pipe } from '../fp/utils.js';
import {
  doRangesOverlap,
  generateSlotsForRoom,
  toReservationDTO,
  toTimeSlotDTO,
} from './slots.js';
import {
  type CancelReservationResult,
  type CreateReservationInput,
  type CreateReservationResult,
  type DomainError,
  type Reservation,
  type ReservationFilter,
  reservationNotFoundError,
  type Room,
  type RoomFilter,
  roomNotFoundError,
  type RoomSuggestionCriteria,
  type RoomWithSlotsDTO,
} from './types.js';
import {
  validateCreateReservationInput,
  validateDateFormat,
  validateNoTimeConflict,
  validateNotPastDate,
  validateRoomCapacity,
} from './validation.js';

export const findRoomById = (rooms: readonly Room[], roomId: string): Maybe<Room> =>
  findFirst(rooms, (room) => room.id === roomId);

export const findReservationById = (
  reservations: readonly Reservation[],
  reservationId: string
): Maybe<Reservation> =>
  findFirst(reservations, (reservation) => reservation.id === reservationId);

export const filterRooms = (
  rooms: readonly Room[],
  filter: RoomFilter
): readonly Room[] =>
  rooms.filter((room) => {
    const matchesCapacity = filter.minCapacity.fold(
      () => true,
      (minCap) => room.capacity >= minCap
    );
    const matchesEquipment = filter.equipment.fold(
      () => true,
      (eq) => room.equipment.includes(eq)
    );
    return matchesCapacity && matchesEquipment;
  });

export const filterReservations = (
  reservations: readonly Reservation[],
  filter: ReservationFilter
): readonly Reservation[] =>
  reservations.filter((reservation) => {
    const matchesRoom = filter.roomId.fold(
      () => true,
      (roomId) => reservation.roomId === roomId
    );
    const matchesDate = filter.date.fold(
      () => true,
      (date) => reservation.date === date
    );
    return matchesRoom && matchesDate;
  });

export const getRoomSlots = (
  rooms: readonly Room[],
  reservations: readonly Reservation[],
  roomId: string,
  rawDate: string
): Either<DomainError, RoomWithSlotsDTO> =>
  validateDateFormat(rawDate).flatMap((date) =>
    findRoomById(rooms, roomId)
      .toEither(() => roomNotFoundError(roomId))
      .map((room) => ({
        room,
        date,
        slots: generateSlotsForRoom(room.id, date, reservations).map(toTimeSlotDTO),
      }))
  );

export const isRoomAvailable = (
  roomId: string,
  date: string,
  startHour: number,
  endHour: number,
  reservations: readonly Reservation[]
): boolean =>
  !reservations.some(
    (reservation) =>
      reservation.roomId === roomId &&
      reservation.date === date &&
      doRangesOverlap(startHour, endHour, reservation.startHour, reservation.endHour)
  );

export const suggestBestRoom = (
  rooms: readonly Room[],
  reservations: readonly Reservation[],
  criteria: RoomSuggestionCriteria
): Maybe<Room> =>
  pipe(
    rooms,
    (list) => list.filter((room) => room.capacity >= criteria.attendees),
    (list) =>
      list.filter((room) =>
        criteria.equipment.fold(
          () => true,
          (eq) => room.equipment.includes(eq)
        )
      ),
    (list) =>
      list.filter((room) =>
        isRoomAvailable(room.id, criteria.date, criteria.startHour, criteria.endHour, reservations)
      ),
    (list) => list.toSorted((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name)),
    (sorted) => sorted.reduce<Maybe<Room>>((best, room) => (best.isSome ? best : some(room)), none())
  );

export const createReservation = (
  rooms: readonly Room[],
  reservations: readonly Reservation[],
  rawInput: CreateReservationInput,
  now: Date,
  newId: string
): Either<DomainError, CreateReservationResult> =>
  validateCreateReservationInput(rawInput).flatMap((input) =>
    validateNotPastDate(input.date, now).flatMap((validDate) =>
      findRoomById(rooms, input.roomId)
        .toEither(() => roomNotFoundError(input.roomId))
        .flatMap((room) => validateRoomCapacity(room, input.attendees))
        .flatMap((room) =>
          validateNoTimeConflict(
            reservations,
            room,
            validDate,
            input.startHour,
            input.endHour
          )
        )
        .map((): CreateReservationResult => {
          const reservation: Reservation = {
            id: newId,
            roomId: input.roomId,
            guestName: input.guestName,
            date: validDate,
            startHour: input.startHour,
            endHour: input.endHour,
            attendees: input.attendees,
            notes: input.notes,
          };
          const nextReservations: readonly Reservation[] = [...reservations, reservation];
          return {
            reservation,
            reservationDTO: toReservationDTO(rooms, reservation),
            reservations: nextReservations,
          };
        })
    )
  );

export const cancelReservation = (
  rooms: readonly Room[],
  reservations: readonly Reservation[],
  reservationId: string
): Either<DomainError, CancelReservationResult> =>
  findReservationById(reservations, reservationId)
    .toEither(() => reservationNotFoundError(reservationId))
    .map((cancelled): CancelReservationResult => {
      const nextReservations = reservations.filter((r) => r.id !== cancelled.id);
      return {
        cancelled,
        cancelledDTO: toReservationDTO(rooms, cancelled),
        reservations: nextReservations,
      };
    });
