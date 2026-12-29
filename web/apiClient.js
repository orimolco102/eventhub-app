// Every call the web site makes to the API lives in this file.
// The web never talks to the database: only to the API (mission requirement).
//
// API contract (what the api service must implement):
//
//   GET  /events                  -> 200 [ Event, ... ]
//   POST /events                  body: { title, description, location, date, capacity }
//                                 -> 201 Event          | 400 { error }
//   DELETE /events/:id            -> 204 (also deletes its registrations) | 404 { error }
//   POST /events/:id/register     body: { name, email }
//                                 -> 201 Registration   | 400/404/409 { error }
//   GET  /events/:id/attendees    -> 200 [ Registration, ... ] | 404 { error }
//   GET  /health                  -> 200 { status: "ok" }
//
//   Event        = { id, title, description, location, date (ISO 8601), capacity, registered }
//   Registration = { id, event_id, name, email, registered_at }

const API_URL = process.env.API_URL || 'http://localhost:5000';
const TIMEOUT_MS = 5000;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    // Network error or timeout: the API is down or unreachable.
    throw new ApiError(503, 'The events service is unavailable. Try again in a moment.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `API error (${res.status})`);
  }
  return data;
}

module.exports = {
  ApiError,
  listEvents: () => request('GET', '/events'),
  createEvent: (event) => request('POST', '/events', event),
  deleteEvent: (eventId) => request('DELETE', `/events/${encodeURIComponent(eventId)}`),
  register: (eventId, person) =>
    request('POST', `/events/${encodeURIComponent(eventId)}/register`, person),
  listAttendees: (eventId) =>
    request('GET', `/events/${encodeURIComponent(eventId)}/attendees`),
};
