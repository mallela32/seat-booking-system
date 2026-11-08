export const eventKey = (eventId: string) => ({ PK: `EVENT#${eventId}`, SK: 'META' });

export const seatKey = (eventId: string, seatId: string) => ({
  PK: `EVENT#${eventId}`,
  SK: `SEAT#${seatId}`,
});

export const seatSkPrefix = 'SEAT#';

export const holdKey = (holdId: string) => ({ PK: `HOLD#${holdId}`, SK: 'META' });

export const bookingKey = (bookingId: string) => ({ PK: `BOOKING#${bookingId}`, SK: 'META' });

export const userBookingsGsiPk = (userId: string) => `USER#${userId}`;
