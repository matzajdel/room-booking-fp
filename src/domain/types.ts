import { type Maybe } from '../fp/maybe.js';

export type Equipment = 'projector' | 'whiteboard' | 'video-conf' | 'coffee';

export const ALL_EQUIPMENT: readonly Equipment[] = [
  'projector',
  'whiteboard',
  'video-conf',
  'coffee',
];

export const isEquipment = (value: string): value is Equipment =>
  (ALL_EQUIPMENT as readonly string[]).includes(value);

export interface Room {
  readonly id: string;
  readonly name: string;
  readonly floor: number;
  readonly capacity: number;
  readonly equipment: readonly Equipment[];
}

export interface Reservation {
  readonly id: string;
  readonly roomId: string;
  readonly guestName: string;
  readonly date: string;
  readonly startHour: number;
  readonly endHour: number;
  readonly attendees: number;
  readonly notes: Maybe<string>;
}

export interface ReservationDTO {
  readonly id: string;
  readonly roomId: string;
  readonly roomName: string;
  readonly guestName: string;
  readonly date: string;
  readonly startHour: number;
  readonly endHour: number;
  readonly durationHours: number;
  readonly timeRange: string;
  readonly attendees: number;
  readonly notes: string;
}

export type SlotStatus = 'available' | 'booked';

export interface TimeSlot {
  readonly hour: number;
  readonly label: string;
  readonly status: SlotStatus;
  readonly reservationId: Maybe<string>;
  readonly guestName: Maybe<string>;
}

export interface TimeSlotDTO {
  readonly hour: number;
  readonly startHour: number;
  readonly endHour: number;
  readonly label: string;
  readonly status: SlotStatus;
  readonly reservationId?: string;
  readonly guestName?: string;
}

export interface RoomWithSlotsDTO {
  readonly room: Room;
  readonly date: string;
  readonly slots: readonly TimeSlotDTO[];
}

export interface RoomFilter {
  readonly minCapacity: Maybe<number>;
  readonly equipment: Maybe<Equipment>;
}

export interface ReservationFilter {
  readonly roomId: Maybe<string>;
  readonly date: Maybe<string>;
}

export interface CreateReservationInput {
  readonly roomId: string;
  readonly guestName: string;
  readonly date: string;
  readonly startHour: number;
  readonly endHour: number;
  readonly attendees: number;
  readonly notes: Maybe<string>;
}

export interface ValidatedReservationInput {
  readonly roomId: string;
  readonly guestName: string;
  readonly date: string;
  readonly startHour: number;
  readonly endHour: number;
  readonly attendees: number;
  readonly notes: Maybe<string>;
}

export interface SuggestionInput {
  readonly date: string;
  readonly startHour: number;
  readonly endHour: number;
  readonly attendees: number;
  readonly equipment: Maybe<string>;
}

export interface RoomSuggestionCriteria {
  readonly date: string;
  readonly startHour: number;
  readonly endHour: number;
  readonly attendees: number;
  readonly equipment: Maybe<Equipment>;
}

export interface CreateReservationResult {
  readonly reservation: Reservation;
  readonly reservationDTO: ReservationDTO;
  readonly reservations: readonly Reservation[];
}

export interface CancelReservationResult {
  readonly cancelled: Reservation;
  readonly cancelledDTO: ReservationDTO;
  readonly reservations: readonly Reservation[];
}

export type DomainError =
  | { readonly code: 'VALIDATION_ERROR'; readonly message: string; readonly httpStatus: 400 }
  | { readonly code: 'INVALID_TIME_RANGE'; readonly message: string; readonly httpStatus: 400 }
  | { readonly code: 'PAST_DATE'; readonly message: string; readonly httpStatus: 400 }
  | { readonly code: 'ROOM_NOT_FOUND'; readonly message: string; readonly httpStatus: 404 }
  | { readonly code: 'RESERVATION_NOT_FOUND'; readonly message: string; readonly httpStatus: 404 }
  | { readonly code: 'CAPACITY_EXCEEDED'; readonly message: string; readonly httpStatus: 400 }
  | { readonly code: 'TIME_CONFLICT'; readonly message: string; readonly httpStatus: 409 };

export const validationError = (message: string): DomainError => ({
  code: 'VALIDATION_ERROR',
  message,
  httpStatus: 400,
});

export const invalidTimeRangeError = (message: string): DomainError => ({
  code: 'INVALID_TIME_RANGE',
  message,
  httpStatus: 400,
});

export const pastDateError = (message: string): DomainError => ({
  code: 'PAST_DATE',
  message,
  httpStatus: 400,
});

export const roomNotFoundError = (roomId: string): DomainError => ({
  code: 'ROOM_NOT_FOUND',
  message: `Nie znaleziono sali o identyfikatorze "${roomId}".`,
  httpStatus: 404,
});

export const reservationNotFoundError = (reservationId: string): DomainError => ({
  code: 'RESERVATION_NOT_FOUND',
  message: `Nie znaleziono rezerwacji o identyfikatorze "${reservationId}".`,
  httpStatus: 404,
});

export const capacityExceededError = (
  roomName: string,
  capacity: number,
  attendees: number
): DomainError => ({
  code: 'CAPACITY_EXCEEDED',
  message: `Liczba uczestników (${attendees}) przekracza pojemność sali "${roomName}" (maks. ${capacity}).`,
  httpStatus: 400,
});

export const timeConflictError = (
  roomName: string,
  date: string,
  timeRange: string
): DomainError => ({
  code: 'TIME_CONFLICT',
  message: `Sala "${roomName}" jest już zajęta w dniu ${date} w przedziale ${timeRange}.`,
  httpStatus: 409,
});
