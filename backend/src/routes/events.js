const express = require('express');
const { getDb } = require('../db');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

/**
 * Maps a database event row (snake_case) to API response (camelCase).
 */
function formatEvent(row) {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.date_time,
    ticketPrice: row.ticket_price,
    seatsAvailable: row.seats_available,
    createdAt: row.created_at,
  };
}

/**
 * GET /api/events
 * Returns all upcoming events ordered by date_time ascending.
 */
router.get('/', authenticateToken, (req, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  const rows = db
    .prepare('SELECT * FROM events WHERE date_time > ? ORDER BY date_time ASC')
    .all(now);
  res.json(rows.map(formatEvent));
});

/**
 * GET /api/events/search
 * Searches upcoming events by name, venue, category, date range, or price range.
 */
router.get('/search', authenticateToken, (req, res) => {
  const { name, venue, category, startDate, endDate, minPrice, maxPrice } = req.query;
  const db = getDb();

  const conditions = [];
  const params = [];

  if (name) {
    conditions.push('LOWER(name) LIKE ?');
    params.push(`%${name.toLowerCase()}%`);
  }
  if (venue) {
    conditions.push('LOWER(venue) LIKE ?');
    params.push(`%${venue.toLowerCase()}%`);
  }
  if (category) {
    conditions.push('LOWER(category) = ?');
    params.push(category.toLowerCase());
  }
  if (startDate) {
    conditions.push('date_time >= ?');
    params.push(startDate);
  }
  if (endDate) {
    conditions.push('date_time <= ?');
    params.push(endDate);
  }
  if (minPrice !== undefined && minPrice !== '') {
    conditions.push('ticket_price >= ?');
    params.push(Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== '') {
    conditions.push('ticket_price <= ?');
    params.push(Number(maxPrice));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM events ${whereClause} ORDER BY date_time ASC`)
    .all(...params);

  res.json(rows.map(formatEvent));
});

/**
 * POST /api/events
 * Creates a new event (Admin only). Enforces unique eventCode.
 */
router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { eventCode, name, venue, category, dateTime, ticketPrice, seatsAvailable } = req.body;

  if (
    !eventCode ||
    !name ||
    !venue ||
    !category ||
    !dateTime ||
    ticketPrice === undefined ||
    seatsAvailable === undefined
  ) {
    return res.status(400).json({ error: 'All event fields are required' });
  }

  if (Number(ticketPrice) < 0 || !Number.isInteger(Number(seatsAvailable)) || Number(seatsAvailable) < 0) {
    return res.status(400).json({ error: 'Invalid ticketPrice or seatsAvailable' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM events WHERE event_code = ?').get(eventCode.trim());
  if (existing) {
    return res.status(409).json({ error: 'Event code already exists' });
  }

  const result = db
    .prepare(
      `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, seats_available)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      eventCode.trim(),
      name.trim(),
      venue.trim(),
      category.trim().toLowerCase(),
      new Date(dateTime).toISOString(),
      Number(ticketPrice),
      Number(seatsAvailable)
    );

  const created = db.prepare('SELECT * FROM events WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json(formatEvent(created));
});

/**
 * PUT /api/events/:id
 * Updates an existing event (Admin only). Enforces unique eventCode.
 */
router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { id } = req.params;
  const db = getDb();
  const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id);

  if (!existing) {
    return res.status(404).json({ error: 'Event not found' });
  }

  const { eventCode, name, venue, category, dateTime, ticketPrice, seatsAvailable } = req.body;

  if (eventCode && eventCode.trim() !== existing.event_code) {
    const duplicate = db
      .prepare('SELECT id FROM events WHERE event_code = ? AND id != ?')
      .get(eventCode.trim(), id);
    if (duplicate) {
      return res.status(409).json({ error: 'Event code already exists' });
    }
  }

  db.prepare(
    `UPDATE events
     SET event_code = ?, name = ?, venue = ?, category = ?, date_time = ?, ticket_price = ?, seats_available = ?
     WHERE id = ?`
  ).run(
    eventCode ? eventCode.trim() : existing.event_code,
    name ? name.trim() : existing.name,
    venue ? venue.trim() : existing.venue,
    category ? category.trim().toLowerCase() : existing.category,
    dateTime ? new Date(dateTime).toISOString() : existing.date_time,
    ticketPrice !== undefined ? Number(ticketPrice) : existing.ticket_price,
    seatsAvailable !== undefined ? Number(seatsAvailable) : existing.seats_available,
    id
  );

  const updated = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  return res.json(formatEvent(updated));
});

/**
 * DELETE /api/events/:id
 * Deletes an event (Admin only).
 */
router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { id } = req.params;
  const db = getDb();
  const result = db.prepare('DELETE FROM events WHERE id = ?').run(id);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Event not found' });
  }

  return res.json({ message: 'Event deleted successfully' });
});

/**
 * POST /api/events/:id/add-seats
 * Adds seats to an event (Admin only).
 */
router.post('/:id/add-seats', authenticateToken, requireAdmin, (req, res) => {
  const { id } = req.params;
  const { seats } = req.body;

  if (!Number.isInteger(seats) || seats < 1) {
    return res.status(400).json({ error: 'Seats must be a whole number of at least 1' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Event not found' });
  }

  db.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').run(seats, id);
  const updated = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  return res.json(formatEvent(updated));
});

module.exports = router;
