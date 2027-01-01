import { compose, findFirst, normalizeWhitespace, padTwo, pipe } from '../fp/utils.js';
import {
  type Reservation,
  type ReservationDTO,
  type Room,
  type TimeSlot,
  type TimeSlotDTO,
} from './types.js';

export const WORK_START_HOUR = 8;
export const WORK_END_HOUR = 18;

export const WORK_HOURS: readonly number[] = Array.from(
  { length: WORK_END_HOUR - WORK_START_HOUR },
  (_, index) => WORK_START_HOUR + index
);

const appendMinutes = (hh: string): string => `${hh}:00`;

export const formatHour = compose(appendMinutes, padTwo);

export const formatTimeRange = (startHour: number, endHour: number): string =>
  `${formatHour(startHour)} - ${formatHour(endHour)}`;

export const doRangesOverlap = (
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean => startA < endB && startB < endA;

export const generateSlotsForRoom = (
  roomId: string,
  date: string,
  reservations: readonly Reservation[]
): readonly TimeSlot[] => {
  const roomBookings = reservations.filter(
    (reservation) => reservation.roomId === roomId && reservation.date === date
  );

  return WORK_HOURS.map((hour): TimeSlot => {
    const matching = findFirst(roomBookings, (booking) =>
      doRangesOverlap(hour, hour + 1, booking.startHour, booking.endHour)
    );

    return matching.fold<TimeSlot>(
      () => ({
        hour,
        label: formatTimeRange(hour, hour + 1),
        status: 'available',
        reservationId: matching.map((b) => b.id),
        guestName: matching.map((b) => b.guestName),
      }),
      (booking) => ({
        hour,
        label: formatTimeRange(hour, hour + 1),
        status: 'booked',
        reservationId: matching.map((b) => b.id),
        guestName: matching.map((b) => b.guestName),
      })
    );
  });
};

export const toTimeSlotDTO = (slot: TimeSlot): TimeSlotDTO => ({
  hour: slot.hour,
  startHour: slot.hour,
  endHour: slot.hour + 1,
  label: slot.label,
  status: slot.status,
  ...slot.reservationId.fold(
    () => ({}),
    (reservationId) => ({ reservationId })
  ),
  ...slot.guestName.fold(
    () => ({}),
    (guestName) => ({ guestName })
  ),
});

export const toReservationDTO = (
  rooms: readonly Room[],
  reservation: Reservation
): ReservationDTO => {
  const roomName = findFirst(rooms, (room) => room.id === reservation.roomId)
    .map((room) => room.name)
    .getOrElse(`Nieznana sala (${reservation.roomId})`);

  const formattedNotes = reservation.notes
    .map(normalizeWhitespace)
    .filter((text) => text.length > 0)
    .getOrElse('');

  return {
    id: reservation.id,
    roomId: reservation.roomId,
    roomName,
    guestName: reservation.guestName,
    date: reservation.date,
    startHour: reservation.startHour,
    endHour: reservation.endHour,
    durationHours: reservation.endHour - reservation.startHour,
    timeRange: formatTimeRange(reservation.startHour, reservation.endHour),
    attendees: reservation.attendees,
    notes: formattedNotes,
  };
};

export const mapReservationsToDTO = (
  rooms: readonly Room[],
  reservations: readonly Reservation[]
): readonly ReservationDTO[] =>
  pipe(
    reservations,
    (list) =>
      list.toSorted(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.startHour - b.startHour ||
          a.roomId.localeCompare(b.roomId)
      ),
    (sorted) => sorted.map((reservation) => toReservationDTO(rooms, reservation))
  );
