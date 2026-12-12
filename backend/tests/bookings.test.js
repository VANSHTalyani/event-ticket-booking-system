const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/db');

const TEST_DB_PATH = path.join(__dirname, '..', 'test.db');

let adminToken;
let userToken;
let otherUserToken;
let upcomingEventId;
let pastEventId;

const futureDate = (daysAhead = 10) => new Date(Date.now() + daysAhead * 86400000).toISOString();
const pastDate = (daysAgo = 2) => new Date(Date.now() - daysAgo * 86400000).toISOString();

beforeEach(async () => {
  closeDb();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
  getDb();

  const adminRes = await request(app).post('/api/auth/register').send({
    name: 'Admin',
    email: 'admin@example.com',
    password: 'password123',
    role: 'admin',
  });
  adminToken = adminRes.body.token;

  const userRes = await request(app).post('/api/auth/register').send({
    name: 'Alice',
    email: 'alice@example.com',
    password: 'password123',
    role: 'user',
  });
  userToken = userRes.body.token;

  const otherRes = await request(app).post('/api/auth/register').send({
    name: 'Bob',
    email: 'bob@example.com',
    password: 'password123',
    role: 'user',
  });
  otherUserToken = otherRes.body.token;

  const upcomingRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventCode: 'BOOK-001',
      name: 'Symphony Live',
      venue: 'Grand Hall',
      category: 'concert',
      dateTime: futureDate(7),
      ticketPrice: 50,
      seatsAvailable: 10,
    });
  upcomingEventId = upcomingRes.body.id;

  const pastRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventCode: 'PAST-001',
      name: 'Old Show',
      venue: 'Old Hall',
      category: 'theatre',
      dateTime: pastDate(2),
      ticketPrice: 30,
      seatsAvailable: 10,
    });
  pastEventId = pastRes.body.id;
});

afterAll(() => {
  closeDb();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
});

describe('Bookings API', () => {
  describe('POST /api/events/:id/book', () => {
    it('books tickets, decrements seatsAvailable, and records totalPrice', async () => {
      const res = await request(app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 });

      expect(res.statusCode).toBe(201);
      expect(res.body.tickets).toBe(3);
      expect(res.body.totalPrice).toBe(150);
      expect(res.body.status).toBe('confirmed');
      expect(res.body.bookedAt).toBeDefined();

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);
      const updatedEvent = eventsRes.body.find((e) => e.id === upcomingEventId);
      expect(updatedEvent.seatsAvailable).toBe(7);
    });

    it('rejects invalid ticket counts (0, negative, decimal, string, null) without changing seats', async () => {
      for (const invalid of [0, -2, 1.5, '2', null]) {
        const res = await request(app)
          .post(`/api/events/${upcomingEventId}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: invalid });

        expect(res.statusCode).toBe(400);
      }

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);
      const event = eventsRes.body.find((e) => e.id === upcomingEventId);
      expect(event.seatsAvailable).toBe(10);
    });

    it('rejects booking more tickets than seatsAvailable', async () => {
      const res = await request(app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 11 });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/seats/i);
    });

    it('rejects booking a past event', async () => {
      const res = await request(app)
        .post(`/api/events/${pastEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/past|started/i);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the logged-in user bookings', async () => {
      await request(app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 2 });

      await request(app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .send({ tickets: 1 });

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].tickets).toBe(2);
      expect(res.body[0].event.eventCode).toBe('BOOK-001');
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    let bookingId;

    beforeEach(async () => {
      const res = await request(app)
        .post(`/api/events/${upcomingEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });
      bookingId = res.body.id;
    });

    it('cancels a booking and restores seatsAvailable', async () => {
      const res = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('cancelled');

      const eventsRes = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);
      const event = eventsRes.body.find((e) => e.id === upcomingEventId);
      expect(event.seatsAvailable).toBe(10);
    });

    it('prevents another user from cancelling the booking', async () => {
      const res = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${otherUserToken}`);

      expect(res.statusCode).toBe(403);
    });

    it('prevents cancelling an already cancelled booking', async () => {
      await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      const res = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/already cancelled/i);
    });

    it('returns 404 when cancelling a nonexistent booking', async () => {
      const res = await request(app)
        .post('/api/bookings/99999/cancel')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(404);
    });

    it('returns 401 when cancelling without authentication', async () => {
      const res = await request(app).post(`/api/bookings/${bookingId}/cancel`);

      expect(res.statusCode).toBe(401);
    });
  });
});
