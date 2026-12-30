import { none, some } from '../fp/maybe.js';
import { addDays, formatDateISO } from '../fp/utils.js';
export const SEED_ROOMS = [
    {
        id: 'sala-lambda',
        name: 'Sala Lambda',
        floor: 1,
        capacity: 2,
        equipment: ['whiteboard', 'coffee'],
    },
    {
        id: 'sala-turing',
        name: 'Sala Turing',
        floor: 1,
        capacity: 4,
        equipment: ['whiteboard', 'video-conf'],
    },
    {
        id: 'sala-church',
        name: 'Sala Church',
        floor: 2,
        capacity: 6,
        equipment: ['projector', 'whiteboard', 'coffee'],
    },
    {
        id: 'sala-curry',
        name: 'Sala Curry',
        floor: 2,
        capacity: 10,
        equipment: ['projector', 'video-conf', 'whiteboard'],
    },
    {
        id: 'sala-haskell',
        name: 'Sala Haskell',
        floor: 3,
        capacity: 16,
        equipment: ['projector', 'video-conf', 'whiteboard', 'coffee'],
    },
];
const createSeedReservations = (baseDate) => {
    const today = formatDateISO(baseDate);
    const tomorrow = formatDateISO(addDays(baseDate, 1));
    return [
        {
            id: 'res-101',
            roomId: 'sala-turing',
            guestName: 'Anna Kowalska',
            date: today,
            startHour: 9,
            endHour: 11,
            attendees: 3,
            notes: some('Code review modułu płatności'),
        },
        {
            id: 'res-102',
            roomId: 'sala-church',
            guestName: 'Piotr Nowak',
            date: today,
            startHour: 10,
            endHour: 12,
            attendees: 5,
            notes: some('Spotkanie projektowe FP'),
        },
        {
            id: 'res-103',
            roomId: 'sala-curry',
            guestName: 'Marta Zielińska',
            date: today,
            startHour: 14,
            endHour: 16,
            attendees: 8,
            notes: none(),
        },
        {
            id: 'res-104',
            roomId: 'sala-haskell',
            guestName: 'Jan Wiśniewski',
            date: tomorrow,
            startHour: 9,
            endHour: 12,
            attendees: 14,
            notes: some('Warsztat Functional Core, Imperative Shell'),
        },
    ];
};
export const createInMemoryStore = (now = new Date()) => {
    const rooms = SEED_ROOMS;
    let reservations = createSeedReservations(now);
    let nextSequence = 105;
    return {
        getRooms: () => rooms,
        getReservations: () => reservations,
        peekNextId: () => `res-${nextSequence}`,
        commitReservations: (next, advanceSequence = false) => {
            reservations = [...next];
            if (advanceSequence) {
                nextSequence += 1;
            }
        },
    };
};
