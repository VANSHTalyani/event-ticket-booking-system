const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');
const { getDb, closeDb } = require('../src/db');

const TEST_DB_PATH = path.join(__dirname, '..', 'test.db');

let adminToken;
let userToken;

beforeEach(async () => {
  closeDb();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
  getDb();

  const adminRes = await request(app).post('/api/auth/register').send({
    name: 'Admin User',
    email: 'admin@example.com',
    password: 'password123',
    role: 'admin',
  });
  adminToken = adminRes.body.token;

  const userRes = await request(app).post('/api/auth/register').send({
    name: 'Regular User',
    email: 'user@example.com',
    password: 'password123',
    role: 'user',
  });
  userToken = userRes.body.token;
});

afterAll(() => {
  closeDb();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
});

const futureDate = (daysAhead = 10) => {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString();
};

const pastDate = (daysAgo = 5) => {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return d.toISOString();
};

describe('Events API', () => {
  describe('POST /api/events', () => {
    it('allows admin to create an event', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'CONC-001',
          name: 'Rock Night',
          venue: 'Madison Square Garden',
          category: 'concert',
          dateTime: futureDate(10),
          ticketPrice: 75.5,
          seatsAvailable: 100,
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.eventCode).toBe('CONC-001');
      expect(res.body.seatsAvailable).toBe(100);
    });

    it('rejects regular user from creating an event with 403', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          eventCode: 'CONC-002',
          name: 'Jazz Night',
          venue: 'Blue Note',
          category: 'concert',
          dateTime: futureDate(5),
          ticketPrice: 50,
          seatsAvailable: 40,
        });

      expect(res.statusCode).toBe(403);
    });

    it('rejects duplicate eventCode with 409', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'DUP-001',
          name: 'Event One',
          venue: 'Venue A',
          category: 'conference',
          dateTime: futureDate(5),
          ticketPrice: 100,
          seatsAvailable: 50,
        });

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'DUP-001',
          name: 'Event Two',
          venue: 'Venue B',
          category: 'conference',
          dateTime: futureDate(6),
          ticketPrice: 120,
          seatsAvailable: 60,
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/event code/i);
    });
  });

  describe('GET /api/events', () => {
    it('returns only upcoming events for authenticated users', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'PAST-001',
          name: 'Past Event',
          venue: 'Old Hall',
          category: 'theatre',
          dateTime: pastDate(2),
          ticketPrice: 30,
          seatsAvailable: 20,
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'FUT-001',
          name: 'Future Event',
          venue: 'New Hall',
          category: 'theatre',
          dateTime: futureDate(3),
          ticketPrice: 40,
          seatsAvailable: 25,
        });

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].eventCode).toBe('FUT-001');
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'SRCH-1',
          name: 'Tech Summit 2027',
          venue: 'Convention Center',
          category: 'conference',
          dateTime: futureDate(15),
          ticketPrice: 200,
          seatsAvailable: 300,
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'SRCH-2',
          name: 'Indie Rock Fest',
          venue: 'City Park',
          category: 'concert',
          dateTime: futureDate(30),
          ticketPrice: 60,
          seatsAvailable: 500,
        });
    });

    it('filters events by category and price range', async () => {
      const res = await request(app)
        .get('/api/events/search?category=concert&maxPrice=100')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].eventCode).toBe('SRCH-2');
    });

    it('filters events by name and venue', async () => {
      const res = await request(app)
        .get('/api/events/search?name=Tech&venue=Convention')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].eventCode).toBe('SRCH-1');
    });
  });

  describe('PUT /api/events/:id & DELETE /api/events/:id & POST /api/events/:id/add-seats', () => {
    let eventId;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'UPD-001',
          name: 'Original Name',
          venue: 'Original Venue',
          category: 'sports',
          dateTime: futureDate(10),
          ticketPrice: 80,
          seatsAvailable: 50,
        });
      eventId = res.body.id;
    });

    it('allows admin to update an event', async () => {
      const res = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated Name', ticketPrice: 95 });

      expect(res.statusCode).toBe(200);
      expect(res.body.name).toBe('Updated Name');
      expect(res.body.ticketPrice).toBe(95);
    });

    it('allows admin to add seats to an event', async () => {
      const res = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 25 });

      expect(res.statusCode).toBe(200);
      expect(res.body.seatsAvailable).toBe(75);
    });

    it('allows admin to delete an event', async () => {
      const res = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
    });

    it('rejects updating an event with an already-used eventCode', async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'TAKEN-001',
          name: 'Other Event',
          venue: 'Other Venue',
          category: 'concert',
          dateTime: futureDate(12),
          ticketPrice: 50,
          seatsAvailable: 30,
        });

      const res = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'TAKEN-001' });

      expect(res.statusCode).toBe(409);
    });
  });
});
