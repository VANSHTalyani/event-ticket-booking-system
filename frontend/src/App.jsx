import { useState, useEffect } from 'react';
import { api } from './api';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', role: 'user' });
  const [tab, setTab] = useState('events');
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [filters, setFilters] = useState({ name: '', venue: '', category: '', maxPrice: '', startDate: '', endDate: '' });
  const [loading, setLoading] = useState(false);
  const [bookingEvent, setBookingEvent] = useState(null);
  const [ticketCount, setTicketCount] = useState(1);
  const [editingEvent, setEditingEvent] = useState(null);
  const [eventForm, setEventForm] = useState({
    eventCode: '',
    name: '',
    venue: '',
    category: 'concert',
    dateTime: '',
    ticketPrice: '',
    seatsAvailable: '',
  });
  const [seatInputs, setSeatInputs] = useState({});
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const notify = (msg, isError = false) => {
    if (isError) {
      setError(msg);
      setMessage(null);
    } else {
      setMessage(msg);
      setError(null);
    }
    setTimeout(() => {
      setMessage(null);
      setError(null);
    }, 4000);
  };

  const loadEvents = async () => {
    try {
      const hasFilters = Object.values(filters).some((v) => v !== '');
      const data = hasFilters ? await api.searchEvents(filters) : await api.getEvents();
      setEvents(data);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const loadBookings = async () => {
    try {
      const data = await api.getMyBookings();
      setBookings(data);
    } catch (err) {
      notify(err.message, true);
    }
  };

  useEffect(() => {
    if (user) {
      loadEvents();
      loadBookings();
    }
  }, [user]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      const res =
        authMode === 'login'
          ? await api.login({ email: authForm.email, password: authForm.password })
          : await api.register(authForm);
      localStorage.setItem('token', res.token);
      localStorage.setItem('user', JSON.stringify(res.user));
      setUser(res.user);
      notify(`Welcome, ${res.user.name}!`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setEvents([]);
    setBookings([]);
    setTab('events');
  };

  const handleBook = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.bookEvent(bookingEvent.id, Number(ticketCount));
      notify(`Booked ${ticketCount} ticket(s) for ${bookingEvent.name}`);
      setBookingEvent(null);
      setTicketCount(1);
      loadEvents();
      loadBookings();
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    setLoading(true);
    try {
      await api.cancelBooking(bookingId);
      notify('Booking cancelled and seats restored.');
      loadBookings();
      loadEvents();
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  };

  const handleEventSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...eventForm,
        ticketPrice: Number(eventForm.ticketPrice),
        seatsAvailable: Number(eventForm.seatsAvailable),
      };
      if (editingEvent) {
        await api.updateEvent(editingEvent.id, payload);
        notify('Event updated successfully.');
      } else {
        await api.createEvent(payload);
        notify('Event created successfully.');
      }
      setEditingEvent(null);
      setEventForm({
        eventCode: '',
        name: '',
        venue: '',
        category: 'concert',
        dateTime: '',
        ticketPrice: '',
        seatsAvailable: '',
      });
      loadEvents();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteEvent = async (id) => {
    try {
      await api.deleteEvent(id);
      notify('Event deleted.');
      loadEvents();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleAddSeats = async (id) => {
    const seats = Number(seatInputs[id] || 0);
    if (!Number.isInteger(seats) || seats < 1) {
      return notify('Enter a valid whole number of seats (>= 1).', true);
    }
    try {
      await api.addSeats(id, seats);
      notify(`Added ${seats} seats.`);
      setSeatInputs({ ...seatInputs, [id]: '' });
      loadEvents();
    } catch (err) {
      notify(err.message, true);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <h1 className="text-3xl font-bold text-indigo-400 text-center mb-2">Eventix</h1>
          <p className="text-slate-400 text-center text-sm mb-6">
            {authMode === 'login' ? 'Sign in to book upcoming events' : 'Create your Eventix account'}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-sm text-slate-300 mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
            <div>
              <label className="block text-sm text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            {authMode === 'register' && (
              <div>
                <label className="block text-sm text-slate-300 mb-1">Role</label>
                <select
                  value={authForm.role}
                  onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-semibold transition cursor-pointer"
            >
              {authMode === 'login' ? 'Sign In' : 'Register'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-400">
            {authMode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
              className="text-indigo-400 hover:underline cursor-pointer"
            >
              {authMode === 'login' ? 'Register' : 'Sign In'}
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <span className="text-2xl font-bold text-indigo-400">Eventix</span>
            <nav className="flex gap-2">
              <button
                onClick={() => setTab('events')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${
                  tab === 'events' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                Events
              </button>
              <button
                onClick={() => {
                  setTab('bookings');
                  loadBookings();
                }}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${
                  tab === 'bookings' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                My Bookings
              </button>
              {user.role === 'admin' && (
                <button
                  onClick={() => setTab('admin')}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer ${
                    tab === 'admin' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Admin Panel
                </button>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-400">
              {user.name} <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-indigo-300">{user.role}</span>
            </span>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {message && (
          <div className="mb-6 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
            {message}
          </div>
        )}
        {error && (
          <div className="mb-6 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
            {error}
          </div>
        )}

        {tab === 'events' && (
          <div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="Search by name..."
                value={filters.name}
                onChange={(e) => setFilters({ ...filters, name: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
              />
              <input
                type="text"
                placeholder="Venue..."
                value={filters.venue}
                onChange={(e) => setFilters({ ...filters, venue: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
              />
              <select
                value={filters.category}
                onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
              >
                <option value="">All Categories</option>
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
              </select>
              <input
                type="number"
                placeholder="Max Price ($)"
                value={filters.maxPrice}
                onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
              />
              <input
                type="date"
                title="Start Date"
                value={filters.startDate}
                onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
              />
              <input
                type="date"
                title="End Date"
                value={filters.endDate}
                onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
              />
              <button
                onClick={loadEvents}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium cursor-pointer"
              >
                Search
              </button>
            </div>

            {events.length === 0 ? (
              <p className="text-slate-400 text-center py-12">No upcoming events found.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {events.map((ev) => {
                  const isPast = new Date(ev.dateTime) <= new Date();
                  const isSoldOut = ev.seatsAvailable === 0;
                  const disabled = isPast || isSoldOut;

                  return (
                    <div
                      key={ev.id}
                      className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                          <span className="uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300">
                            {ev.category}
                          </span>
                          <span>{ev.eventCode}</span>
                        </div>
                        <h3 className="text-lg font-semibold text-white mb-1">{ev.name}</h3>
                        <p className="text-sm text-slate-400 mb-1">{ev.venue}</p>
                        <p className="text-xs text-slate-500 mb-4">
                          {new Date(ev.dateTime).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                        <div>
                          <div className="text-lg font-bold text-emerald-400">${ev.ticketPrice}</div>
                          <div className="text-xs text-slate-400">
                            {isSoldOut ? 'Sold Out' : `${ev.seatsAvailable} seats left`}
                          </div>
                        </div>
                        <button
                          disabled={disabled}
                          onClick={() => {
                            setBookingEvent(ev);
                            setTicketCount(1);
                          }}
                          className={`px-4 py-2 rounded-lg text-sm font-medium ${
                            disabled
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                          }`}
                        >
                          {isPast ? 'Started' : isSoldOut ? 'Sold Out' : 'Book'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'bookings' && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold mb-4">My Bookings</h2>
            {bookings.length === 0 ? (
              <p className="text-slate-400">You have no bookings yet.</p>
            ) : (
              bookings.map((b) => {
                const canCancel =
                  b.status === 'confirmed' && new Date(b.event.dateTime) > new Date();
                return (
                  <div
                    key={b.id}
                    className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <h3 className="text-lg font-semibold">{b.event.name}</h3>
                        <span
                          className={`text-xs px-2 py-0.5 rounded ${
                            b.status === 'confirmed'
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : 'bg-rose-500/10 text-rose-300'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-400">
                        {b.event.venue} • {new Date(b.event.dateTime).toLocaleString()}
                      </p>
                      <p className="text-sm text-slate-300 mt-1">
                        Tickets: <span className="font-semibold">{b.tickets}</span> • Total:{' '}
                        <span className="font-semibold text-emerald-400">${b.totalPrice}</span>
                      </p>
                    </div>
                    {canCancel && (
                      <button
                        onClick={() => handleCancelBooking(b.id)}
                        className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'admin' && user.role === 'admin' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
              <h2 className="text-lg font-semibold mb-4">
                {editingEvent ? 'Update Event' : 'Create Event'}
              </h2>
              <form onSubmit={handleEventSubmit} className="space-y-3">
                <input
                  type="text"
                  placeholder="Event Code (e.g. CONC-01)"
                  required
                  value={eventForm.eventCode}
                  onChange={(e) => setEventForm({ ...eventForm, eventCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                />
                <input
                  type="text"
                  placeholder="Event Name"
                  required
                  value={eventForm.name}
                  onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                />
                <input
                  type="text"
                  placeholder="Venue"
                  required
                  value={eventForm.venue}
                  onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                />
                <select
                  value={eventForm.category}
                  onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                >
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                </select>
                <input
                  type="datetime-local"
                  required
                  value={eventForm.dateTime}
                  onChange={(e) => setEventForm({ ...eventForm, dateTime: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Ticket Price ($)"
                  required
                  value={eventForm.ticketPrice}
                  onChange={(e) => setEventForm({ ...eventForm, ticketPrice: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                />
                <input
                  type="number"
                  placeholder="Seats Available"
                  required
                  value={eventForm.seatsAvailable}
                  onChange={(e) => setEventForm({ ...eventForm, seatsAvailable: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium cursor-pointer"
                  >
                    {editingEvent ? 'Save Changes' : 'Create Event'}
                  </button>
                  {editingEvent && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEvent(null);
                        setEventForm({
                          eventCode: '',
                          name: '',
                          venue: '',
                          category: 'concert',
                          dateTime: '',
                          ticketPrice: '',
                          seatsAvailable: '',
                        });
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-800 text-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-4">
              <h2 className="text-lg font-semibold">Manage Events</h2>
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-semibold">
                      {ev.name} <span className="text-xs text-slate-400">({ev.eventCode})</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      {ev.venue} • ${ev.ticketPrice} • {ev.seatsAvailable} seats
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      placeholder="+Seats"
                      value={seatInputs[ev.id] || ''}
                      onChange={(e) => setSeatInputs({ ...seatInputs, [ev.id]: e.target.value })}
                      className="w-20 px-2 py-1 rounded bg-slate-800 border border-slate-700 text-xs"
                    />
                    <button
                      onClick={() => handleAddSeats(ev.id)}
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs cursor-pointer"
                    >
                      Add
                    </button>
                    <button
                      onClick={() => {
                        setEditingEvent(ev);
                        setEventForm({
                          eventCode: ev.eventCode,
                          name: ev.name,
                          venue: ev.venue,
                          category: ev.category,
                          dateTime: ev.dateTime.slice(0, 16),
                          ticketPrice: ev.ticketPrice,
                          seatsAvailable: ev.seatsAvailable,
                        });
                      }}
                      className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteEvent(ev.id)}
                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-xs cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {bookingEvent && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 w-full max-w-sm">
            <h3 className="text-lg font-semibold mb-1">Book Tickets</h3>
            <p className="text-sm text-slate-400 mb-4">{bookingEvent.name}</p>
            <form onSubmit={handleBook} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-300 mb-1">
                  Number of Tickets (Max {bookingEvent.seatsAvailable})
                </label>
                <input
                  type="number"
                  min="1"
                  max={bookingEvent.seatsAvailable}
                  required
                  value={ticketCount}
                  onChange={(e) => setTicketCount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700"
                />
              </div>
              <div className="text-sm text-slate-300">
                Total:{' '}
                <span className="font-bold text-emerald-400">
                  ${(bookingEvent.ticketPrice * Number(ticketCount || 0)).toFixed(2)}
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium cursor-pointer"
                >
                  Confirm Booking
                </button>
                <button
                  type="button"
                  onClick={() => setBookingEvent(null)}
                  className="px-4 py-2 rounded-lg bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
