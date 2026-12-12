const express = require('express');
const { getDb } = require('../db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/events/:id/book
 * Books tickets for an upcoming event atomically.
 */
router.post('/events/:id/book', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { tickets } = req.body;

  if (!Number.isInteger(tickets) || tickets < 1) {
    return res.status(400).json({ error: 'Tickets must be a whole number of at least 1' });
  }

  const db = getDb();
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);

  if (!event) {
    return res.status(404).json({ error: 'Event not found' });
  }

  if (new Date(event.date_time) <= new Date()) {
    return res.status(400).json({ error: 'Cannot book tickets for an event that has already started or passed' });
  }

  if (tickets > event.seats_available) {
    return res.status(400).json({ error: `Only ${event.seats_available} seats available` });
  }

  const totalPrice = Number((event.ticket_price * tickets).toFixed(2));

  const bookTransaction = db.transaction(() => {
    db.prepare('UPDATE events SET seats_available = seats_available - ? WHERE id = ?').run(tickets, id);
    const result = db
      .prepare(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
         VALUES (?, ?, ?, ?, 'confirmed')`
      )
      .run(req.user.id, id, tickets, totalPrice);

    return db.prepare('SELECT * FROM bookings WHERE id = ?').get(result.lastInsertRowid);
  });

  const booking = bookTransaction();

  return res.status(201).json({
    id: booking.id,
    userId: booking.user_id,
    eventId: booking.event_id,
    tickets: booking.tickets,
    totalPrice: booking.total_price,
    status: booking.status,
    bookedAt: booking.booked_at,
  });
});

/**
 * GET /api/bookings/me
 * Returns all bookings for the authenticated user, including event details.
 */
router.get('/bookings/me', authenticateToken, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT b.*, e.event_code, e.name AS event_name, e.venue, e.category, e.date_time, e.ticket_price
       FROM bookings b
       JOIN events e ON b.event_id = e.id
       WHERE b.user_id = ?
       ORDER BY b.booked_at DESC`
    )
    .all(req.user.id);

  const formatted = rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    totalPrice: row.total_price,
    status: row.status,
    bookedAt: row.booked_at,
    event: {
      id: row.event_id,
      eventCode: row.event_code,
      name: row.event_name,
      venue: row.venue,
      category: row.category,
      dateTime: row.date_time,
      ticketPrice: row.ticket_price,
    },
  }));

  res.json(formatted);
});

/**
 * POST /api/bookings/:id/cancel
 * Cancels a booking if owned by the user, not already cancelled, and before the event starts.
 */
router.post('/bookings/:id/cancel', authenticateToken, (req, res) => {
  const { id } = req.params;
  const db = getDb();

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  if (booking.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only cancel your own bookings' });
  }

  if (booking.status === 'cancelled') {
    return res.status(400).json({ error: 'Booking is already cancelled' });
  }

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(booking.event_id);
  if (event && new Date(event.date_time) <= new Date()) {
    return res.status(400).json({ error: 'Cannot cancel booking after the event has started' });
  }

  const cancelTransaction = db.transaction(() => {
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
    db.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').run(
      booking.tickets,
      booking.event_id
    );
    return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  });

  const updated = cancelTransaction();

  return res.json({
    id: updated.id,
    userId: updated.user_id,
    eventId: updated.event_id,
    tickets: updated.tickets,
    totalPrice: updated.total_price,
    status: updated.status,
    bookedAt: updated.booked_at,
  });
});

module.exports = router;
