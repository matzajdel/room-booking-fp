import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cancelReservation,
  createReservation,
  filterRooms,
  findRoomById,
  getRoomSlots,
  suggestBestRoom,
} from '../src/domain/reservationService.js';
import { formatHour, generateSlotsForRoom, mapReservationsToDTO } from '../src/domain/slots.js';
import { type Reservation, type Room } from '../src/domain/types.js';
import { validateSuggestionInput } from '../src/domain/validation.js';
import { none, some } from '../src/fp/maybe.js';

const NOW = new Date(2026, 11, 28, 10, 0, 0); // 2026-12-28
const TODAY = '2026-12-28';
const TOMORROW = '2026-12-29';
const YESTERDAY = '2026-12-27';

const ROOMS: readonly Room[] = [
  { id: 'lambda', name: 'Sala Lambda', floor: 1, capacity: 2, equipment: ['whiteboard'] },
  {
    id: 'turing',
    name: 'Sala Turing',
    floor: 1,
    capacity: 4,
    equipment: ['whiteboard', 'video-conf'],
  },
  {
    id: 'church',
    name: 'Sala Church',
    floor: 2,
    capacity: 6,
    equipment: ['projector', 'whiteboard', 'coffee'],
  },
  {
    id: 'haskell',
    name: 'Sala Haskell',
    floor: 3,
    capacity: 16,
    equipment: ['projector', 'video-conf', 'whiteboard', 'coffee'],
  },
];

const EXISTING: readonly Reservation[] = [
  {
    id: 'res-1',
    roomId: 'turing',
    guestName: 'Anna Kowalska',
    date: TODAY,
    startHour: 10,
    endHour: 12,
    attendees: 3,
    notes: some('  Review   kodu  '),
  },
];

describe('Domena rezerwacji — createReservation (Either)', () => {
  it('zwraca Right dla poprawnej rezerwacji i nie mutuje listy wejściowej', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'church',
        guestName: '  Jan   Nowak ',
        date: TODAY,
        startHour: 13,
        endHour: 15,
        attendees: 5,
        notes: some('  Planowanie sprintu  '),
      },
      NOW,
      'res-2'
    );

    assert.equal(result.isRight, true);
    assert.equal(EXISTING.length, 1);
    result.fold(
      (err) => assert.fail(`Oczekiwano Right, otrzymano Left: ${err.code}`),
      (ok) => {
        assert.equal(ok.reservations.length, 2);
        assert.equal(ok.reservation.id, 'res-2');
        assert.equal(ok.reservationDTO.guestName, 'Jan Nowak');
        assert.equal(ok.reservationDTO.timeRange, '13:00 - 15:00');
        assert.equal(ok.reservationDTO.durationHours, 2);
        assert.equal(ok.reservationDTO.notes, 'Planowanie sprintu');
      }
    );
  });

  it('zezwala na stykające się przedziały godzin (12:00 - 14:00 po 10:00 - 12:00)', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'turing',
        guestName: 'Piotr Zieliński',
        date: TODAY,
        startHour: 12,
        endHour: 14,
        attendees: 4,
        notes: none(),
      },
      NOW,
      'res-adj'
    );
    assert.equal(result.isRight, true);
  });

  it('zwraca Left TIME_CONFLICT (409) przy kolizji godzin', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'turing',
        guestName: 'Marek',
        date: TODAY,
        startHour: 11,
        endHour: 13,
        attendees: 2,
        notes: none(),
      },
      NOW,
      'res-conflict'
    );

    result.fold(
      (err) => {
        assert.equal(err.code, 'TIME_CONFLICT');
        assert.equal(err.httpStatus, 409);
      },
      () => assert.fail('Oczekiwano TIME_CONFLICT')
    );
  });

  it('zwraca Left CAPACITY_EXCEEDED (400) przy przekroczeniu pojemności sali', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'lambda',
        guestName: 'Zespół',
        date: TOMORROW,
        startHour: 9,
        endHour: 11,
        attendees: 5,
        notes: none(),
      },
      NOW,
      'res-cap'
    );

    result.fold(
      (err) => {
        assert.equal(err.code, 'CAPACITY_EXCEEDED');
        assert.equal(err.httpStatus, 400);
      },
      () => assert.fail('Oczekiwano CAPACITY_EXCEEDED')
    );
  });

  it('zwraca Left PAST_DATE (400) dla daty w przeszłości', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'church',
        guestName: 'Ala',
        date: YESTERDAY,
        startHour: 9,
        endHour: 10,
        attendees: 2,
        notes: none(),
      },
      NOW,
      'res-past'
    );

    result.fold(
      (err) => {
        assert.equal(err.code, 'PAST_DATE');
        assert.equal(err.httpStatus, 400);
      },
      () => assert.fail('Oczekiwano PAST_DATE')
    );
  });

  it('zwraca Left ROOM_NOT_FOUND (404) dla nieistniejącej sali', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'nieistniejaca',
        guestName: 'Ala',
        date: TOMORROW,
        startHour: 9,
        endHour: 10,
        attendees: 2,
        notes: none(),
      },
      NOW,
      'res-404'
    );

    result.fold(
      (err) => {
        assert.equal(err.code, 'ROOM_NOT_FOUND');
        assert.equal(err.httpStatus, 404);
      },
      () => assert.fail('Oczekiwano ROOM_NOT_FOUND')
    );
  });

  it('zwraca Left INVALID_TIME_RANGE (400) dla niepoprawnego zakresu godzin', () => {
    const result = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'church',
        guestName: 'Ala',
        date: TOMORROW,
        startHour: 14,
        endHour: 12,
        attendees: 2,
        notes: none(),
      },
      NOW,
      'res-time'
    );

    result.fold(
      (err) => {
        assert.equal(err.code, 'INVALID_TIME_RANGE');
        assert.equal(err.httpStatus, 400);
      },
      () => assert.fail('Oczekiwano INVALID_TIME_RANGE')
    );
  });

  it('zwraca Left VALIDATION_ERROR (400) dla pustego imienia, złej daty lub za długiej notatki', () => {
    const emptyName = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'church',
        guestName: '   ',
        date: TOMORROW,
        startHour: 9,
        endHour: 10,
        attendees: 2,
        notes: none(),
      },
      NOW,
      'res-bad-name'
    );
    emptyName.fold(
      (err) => assert.equal(err.code, 'VALIDATION_ERROR'),
      () => assert.fail('Oczekiwano VALIDATION_ERROR')
    );

    const badDate = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'church',
        guestName: 'Ala',
        date: '2026-02-30',
        startHour: 9,
        endHour: 10,
        attendees: 2,
        notes: none(),
      },
      NOW,
      'res-bad-date'
    );
    badDate.fold(
      (err) => assert.equal(err.code, 'VALIDATION_ERROR'),
      () => assert.fail('Oczekiwano VALIDATION_ERROR')
    );

    const longNotes = createReservation(
      ROOMS,
      EXISTING,
      {
        roomId: 'church',
        guestName: 'Ala',
        date: TOMORROW,
        startHour: 9,
        endHour: 10,
        attendees: 2,
        notes: some('x'.repeat(201)),
      },
      NOW,
      'res-long-notes'
    );
    longNotes.fold(
      (err) => assert.equal(err.code, 'VALIDATION_ERROR'),
      () => assert.fail('Oczekiwano VALIDATION_ERROR')
    );
  });
});

describe('Domena rezerwacji — Maybe, sugestie, sloty i anulowanie', () => {
  it('findRoomById i filterRooms obsługują Maybe', () => {
    assert.equal(findRoomById(ROOMS, 'turing').isSome, true);
    assert.equal(findRoomById(ROOMS, 'brak').isNone, true);

    const filtered = filterRooms(ROOMS, {
      minCapacity: some(5),
      equipment: some('projector'),
    });
    assert.deepEqual(
      filtered.map((r) => r.id),
      ['church', 'haskell']
    );
  });

  it('validateSuggestionInput odrzuca datę w przeszłości z kodem PAST_DATE', () => {
    const past = validateSuggestionInput(
      {
        date: YESTERDAY,
        startHour: 10,
        endHour: 12,
        attendees: 3,
        equipment: none(),
      },
      NOW
    );

    past.fold(
      (err) => {
        assert.equal(err.code, 'PAST_DATE');
        assert.equal(err.httpStatus, 400);
      },
      () => assert.fail('Oczekiwano PAST_DATE')
    );

    const valid = validateSuggestionInput(
      {
        date: TODAY,
        startHour: 10,
        endHour: 12,
        attendees: 3,
        equipment: some('whiteboard'),
      },
      NOW
    );
    assert.equal(valid.isRight, true);
  });

  it('suggestBestRoom zwraca najmniejszą wolną pasującą salę (Some) lub None', () => {
    // Sala Turing jest zajęta 10-12, więc dla 3 os. z whiteboard wybiera Church (6 os.) zamiast Haskell (16 os.)
    const best = suggestBestRoom(ROOMS, EXISTING, {
      date: TODAY,
      startHour: 10,
      endHour: 12,
      attendees: 3,
      equipment: some('whiteboard'),
    });
    assert.equal(best.map((r) => r.id).getOrElse(''), 'church');

    const noneFound = suggestBestRoom(ROOMS, EXISTING, {
      date: TODAY,
      startHour: 10,
      endHour: 12,
      attendees: 20,
      equipment: none(),
    });
    assert.equal(noneFound.isNone, true);
  });

  it('formatHour, generateSlotsForRoom i getRoomSlots mapują 10 slotów (08:00 - 18:00)', () => {
    assert.equal(formatHour(8), '08:00');
    assert.equal(formatHour(15), '15:00');

    const slots = generateSlotsForRoom('turing', TODAY, EXISTING);
    assert.equal(slots.length, 10);
    assert.equal(slots[0]?.label, '08:00 - 09:00');
    assert.equal(slots[0]?.status, 'available');
    assert.equal(slots[2]?.hour, 10);
    assert.equal(slots[2]?.status, 'booked');
    assert.equal(slots[2]?.guestName.getOrElse(''), 'Anna Kowalska');
    assert.equal(slots[3]?.hour, 11);
    assert.equal(slots[3]?.status, 'booked');
    assert.equal(slots[4]?.hour, 12);
    assert.equal(slots[4]?.status, 'available');

    const okSlots = getRoomSlots(ROOMS, EXISTING, 'turing', TODAY);
    assert.equal(okSlots.isRight, true);

    const errSlots = getRoomSlots(ROOMS, EXISTING, 'brak', TODAY);
    errSlots.fold(
      (err) => assert.equal(err.code, 'ROOM_NOT_FOUND'),
      () => assert.fail('Oczekiwano ROOM_NOT_FOUND')
    );
  });

  it('mapReservationsToDTO formatuje czas trwania, nazwę sali i notatkę', () => {
    const dtos = mapReservationsToDTO(ROOMS, EXISTING);
    assert.equal(dtos[0]?.roomName, 'Sala Turing');
    assert.equal(dtos[0]?.durationHours, 2);
    assert.equal(dtos[0]?.timeRange, '10:00 - 12:00');
    assert.equal(dtos[0]?.notes, 'Review kodu');
  });

  it('cancelReservation usuwa niemutowalnie lub zwraca RESERVATION_NOT_FOUND', () => {
    const ok = cancelReservation(ROOMS, EXISTING, 'res-1');
    ok.fold(
      () => assert.fail('Oczekiwano Right'),
      (res) => {
        assert.equal(res.cancelled.id, 'res-1');
        assert.equal(res.reservations.length, 0);
        assert.equal(EXISTING.length, 1);
      }
    );

    const missing = cancelReservation(ROOMS, EXISTING, 'nie-ma');
    missing.fold(
      (err) => {
        assert.equal(err.code, 'RESERVATION_NOT_FOUND');
        assert.equal(err.httpStatus, 404);
      },
      () => assert.fail('Oczekiwano Left')
    );
  });
});
