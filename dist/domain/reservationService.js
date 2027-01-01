import { none, some } from '../fp/maybe.js';
import { findFirst, pipe } from '../fp/utils.js';
import { doRangesOverlap, generateSlotsForRoom, toReservationDTO, toTimeSlotDTO, } from './slots.js';
import { reservationNotFoundError, roomNotFoundError, } from './types.js';
import { validateCreateReservationInput, validateDateFormat, validateNoTimeConflict, validateNotPastDate, validateRoomCapacity, } from './validation.js';
export const findRoomById = (rooms, roomId) => findFirst(rooms, (room) => room.id === roomId);
export const findReservationById = (reservations, reservationId) => findFirst(reservations, (reservation) => reservation.id === reservationId);
export const filterRooms = (rooms, filter) => rooms.filter((room) => {
    const matchesCapacity = filter.minCapacity.fold(() => true, (minCap) => room.capacity >= minCap);
    const matchesEquipment = filter.equipment.fold(() => true, (eq) => room.equipment.includes(eq));
    return matchesCapacity && matchesEquipment;
});
export const filterReservations = (reservations, filter) => reservations.filter((reservation) => {
    const matchesRoom = filter.roomId.fold(() => true, (roomId) => reservation.roomId === roomId);
    const matchesDate = filter.date.fold(() => true, (date) => reservation.date === date);
    return matchesRoom && matchesDate;
});
export const getRoomSlots = (rooms, reservations, roomId, rawDate) => validateDateFormat(rawDate).flatMap((date) => findRoomById(rooms, roomId)
    .toEither(() => roomNotFoundError(roomId))
    .map((room) => ({
    room,
    date,
    slots: generateSlotsForRoom(room.id, date, reservations).map(toTimeSlotDTO),
})));
export const isRoomAvailable = (roomId, date, startHour, endHour, reservations) => !reservations.some((reservation) => reservation.roomId === roomId &&
    reservation.date === date &&
    doRangesOverlap(startHour, endHour, reservation.startHour, reservation.endHour));
export const suggestBestRoom = (rooms, reservations, criteria) => pipe(rooms, (list) => list.filter((room) => room.capacity >= criteria.attendees), (list) => list.filter((room) => criteria.equipment.fold(() => true, (eq) => room.equipment.includes(eq))), (list) => list.filter((room) => isRoomAvailable(room.id, criteria.date, criteria.startHour, criteria.endHour, reservations)), (list) => list.toSorted((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name)), (sorted) => sorted.reduce((best, room) => (best.isSome ? best : some(room)), none()));
export const createReservation = (rooms, reservations, rawInput, now, newId) => validateCreateReservationInput(rawInput).flatMap((input) => validateNotPastDate(input.date, now).flatMap((validDate) => findRoomById(rooms, input.roomId)
    .toEither(() => roomNotFoundError(input.roomId))
    .flatMap((room) => validateRoomCapacity(room, input.attendees))
    .flatMap((room) => validateNoTimeConflict(reservations, room, validDate, input.startHour, input.endHour))
    .map(() => {
    const reservation = {
        id: newId,
        roomId: input.roomId,
        guestName: input.guestName,
        date: validDate,
        startHour: input.startHour,
        endHour: input.endHour,
        attendees: input.attendees,
        notes: input.notes,
    };
    const nextReservations = [...reservations, reservation];
    return {
        reservation,
        reservationDTO: toReservationDTO(rooms, reservation),
        reservations: nextReservations,
    };
})));
export const cancelReservation = (rooms, reservations, reservationId) => findReservationById(reservations, reservationId)
    .toEither(() => reservationNotFoundError(reservationId))
    .map((cancelled) => {
    const nextReservations = reservations.filter((r) => r.id !== cancelled.id);
    return {
        cancelled,
        cancelledDTO: toReservationDTO(rooms, cancelled),
        reservations: nextReservations,
    };
});
