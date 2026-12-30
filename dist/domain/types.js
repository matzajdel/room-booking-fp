export const ALL_EQUIPMENT = [
    'projector',
    'whiteboard',
    'video-conf',
    'coffee',
];
export const isEquipment = (value) => ALL_EQUIPMENT.includes(value);
export const validationError = (message) => ({
    code: 'VALIDATION_ERROR',
    message,
    httpStatus: 400,
});
export const invalidTimeRangeError = (message) => ({
    code: 'INVALID_TIME_RANGE',
    message,
    httpStatus: 400,
});
export const pastDateError = (message) => ({
    code: 'PAST_DATE',
    message,
    httpStatus: 400,
});
export const roomNotFoundError = (roomId) => ({
    code: 'ROOM_NOT_FOUND',
    message: `Nie znaleziono sali o identyfikatorze "${roomId}".`,
    httpStatus: 404,
});
export const reservationNotFoundError = (reservationId) => ({
    code: 'RESERVATION_NOT_FOUND',
    message: `Nie znaleziono rezerwacji o identyfikatorze "${reservationId}".`,
    httpStatus: 404,
});
export const capacityExceededError = (roomName, capacity, attendees) => ({
    code: 'CAPACITY_EXCEEDED',
    message: `Liczba uczestników (${attendees}) przekracza pojemność sali "${roomName}" (maks. ${capacity}).`,
    httpStatus: 400,
});
export const timeConflictError = (roomName, date, timeRange) => ({
    code: 'TIME_CONFLICT',
    message: `Sala "${roomName}" jest już zajęta w dniu ${date} w przedziale ${timeRange}.`,
    httpStatus: 409,
});
