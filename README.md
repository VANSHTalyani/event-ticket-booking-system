# Event Ticket Booking System

A full-stack Event Ticket Booking System built with **Node.js, Express, SQLite, Jest/Supertest** on the backend, and **React, Vite, Tailwind CSS** on the frontend, following **Test-Driven Development (TDD)**.

## Features
- **Authentication**: User registration & login with `bcryptjs` password hashing and JWT (`jsonwebtoken`).
- **Events Management (Admin)**: Create, update, delete events, and add seats. Enforces unique `eventCode`.
- **Event Discovery**: View upcoming events and search/filter by name, venue, category, date range, and price range.
- **Bookings & Cancellations**: Atomic SQLite transactions for booking tickets and cancelling bookings (owner-only, before event start, restores seats).
- **Frontend SPA**: Responsive dark-mode UI with Auth, Events Dashboard, Search/Filter, Booking Modal, My Bookings, and Admin Panel.

## Local Setup & Run

### 1. Backend
```bash
cd backend
npm install
npm test        # Run Jest + Supertest suite
npm start       # Starts API on http://localhost:5000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev     # Starts Vite dev server on http://localhost:5173
```

### 3. Admin Credentials
Public registration always creates a standard `user` account. Use the seeded admin account to access the Admin Panel:
- **Email**: `admin@storerating.co`
- **Password**: `Admin@12345!`

## API Endpoints
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user |
| `POST` | `/api/auth/login` | Public | Log in and receive JWT |
| `GET` | `/api/events` | Protected | List upcoming events |
| `GET` | `/api/events/search` | Protected | Search events by name, venue, category, date, price |
| `POST` | `/api/events` | Admin | Create a new event |
| `PUT` | `/api/events/:id` | Admin | Update event details |
| `DELETE` | `/api/events/:id` | Admin | Delete an event |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats to an event |
| `POST` | `/api/events/:id/book` | Protected | Book tickets for an event |
| `GET` | `/api/bookings/me` | Protected | View logged-in user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Protected | Cancel a booking |

## Test Report
All **23** backend integration tests pass (`NODE_ENV=test jest --runInBand --verbose`):
- `tests/auth.test.js`: 6 passed (register, duplicate email, validation, login, invalid credentials)
- `tests/events.test.js`: 9 passed (admin create/update/delete/add-seats, role guards, duplicate `eventCode`, upcoming filter, search)
- `tests/bookings.test.js`: 8 passed (atomic booking, seat decrement, invalid ticket counts, past event rejection, my bookings, cancellation & seat restoration, ownership & double-cancel guards)

## My AI Usage
- **Tools Used**: Antigravity (Gemini), ChatGPT
- **How I Used It**:
  - Used ChatGPT to brainstorm TDD edge cases (seat availability, invalid ticket counts, cancellation rules) and plan the React + Tailwind frontend structure.
  - Used Antigravity to scaffold the Express + SQLite backend, write Red-Green-Refactor Supertest suites for Auth, Events, and Bookings, and build the React + Tailwind CSS frontend components.
  - Manually reviewed business rules, database schema, and commit structure to ensure TDD compliance.
- **Reflection**: AI accelerated boilerplate generation and test-case coverage, allowing more focus on edge cases such as atomic seat updates and cancellation guards.

## Screenshots
1. **Admin - Add Event**
   ![Admin Add Event](screenshots/01-admin-add-event.png)
2. **Admin - Update Seats & Ticket Price**
   ![Admin Update Seats and Price](screenshots/02-admin-update-seats.png)
3. **Booking Tickets**
   ![Booking Tickets](screenshots/04-booking-tickets.png)
4. **User - Book Event**
   ![User Book Event](screenshots/07-user-booking.png)
5. **User - Cancel Booking**
   ![User Cancel Booking](screenshots/08-user-cancel.png)
