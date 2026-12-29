const path = require('path');
const express = require('express');
const api = require('./apiClient');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'templates'));
app.use('/static', express.static(path.join(__dirname, 'static')));
app.use(express.urlencoded({ extended: false })); // read HTML form posts

// Make the date helper available in every template.
app.locals.formatDate = (iso) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

// The API has no "GET /events/:id", so we find the event in the list.
async function findEvent(id) {
  const events = await api.listEvents();
  return events.find((e) => String(e.id) === String(id));
}

// ---------- Public pages ----------

// Home: upcoming events, soonest first.
app.get('/', async (req, res, next) => {
  try {
    const now = Date.now();
    const events = (await api.listEvents())
      .filter((e) => new Date(e.date).getTime() >= now)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
    res.render('index', { events, registered: req.query.registered === '1' });
  } catch (err) {
    next(err);
  }
});

// Event page with the registration form.
app.get('/events/:id', async (req, res, next) => {
  try {
    const event = await findEvent(req.params.id);
    if (!event) return res.status(404).render('error', { message: 'Event not found.' });
    res.render('event', { event, error: null, form: {} });
  } catch (err) {
    next(err);
  }
});

// Registration form submit.
app.post('/events/:id/register', async (req, res, next) => {
  const form = { name: (req.body.name || '').trim(), email: (req.body.email || '').trim() };
  try {
    await api.register(req.params.id, form);
    // Back to the home page. Redirecting after POST also means that
    // refreshing the page does not register twice.
    res.redirect('/?registered=1');
  } catch (err) {
    // A validation error from the API (bad email, event full, already registered):
    // show the form again with the message and what the user typed.
    if ([400, 409].includes(err.status)) {
      try {
        const event = await findEvent(req.params.id);
        if (event) {
          return res.status(err.status).render('event', { event, error: err.message, form });
        }
      } catch (_) { /* fall through to the error page */ }
    }
    next(err);
  }
});

// ---------- Admin pages ----------
// Note: no login. The mission does not ask for auth; add it if you have time.

// Admin: create-event form + all events (past included).
app.get('/admin', async (req, res, next) => {
  try {
    const events = (await api.listEvents()).sort((a, b) => new Date(a.date) - new Date(b.date));
    res.render('admin', {
      events,
      error: null,
      form: {},
      created: req.query.created === '1',
      deleted: req.query.deleted === '1',
      formOpen: req.query.new === '1', // the home page button links to /admin?new=1
    });
  } catch (err) {
    next(err);
  }
});

app.post('/admin/events', async (req, res, next) => {
  const date = new Date(req.body.date);
  const form = {
    title: (req.body.title || '').trim(),
    description: (req.body.description || '').trim(),
    location: (req.body.location || '').trim(),
    // <input type="datetime-local"> sends "2027-01-10T18:00" in local time; store as ISO.
    // An invalid date is sent as '' and the API answers 400.
    date: Number.isNaN(date.getTime()) ? '' : date.toISOString(),
    capacity: Number(req.body.capacity) || 0,
  };
  try {
    await api.createEvent(form);
    res.redirect('/admin?created=1');
  } catch (err) {
    if (err.status === 400) {
      try {
        const events = await api.listEvents();
        return res.status(400).render('admin', {
          events, error: err.message, form: req.body, created: false, deleted: false, formOpen: true,
        });
      } catch (_) { /* fall through */ }
    }
    next(err);
  }
});

// HTML forms can only send GET or POST, so the delete button POSTs here
// and the web sends the real DELETE request to the API.
app.post('/admin/events/:id/delete', async (req, res, next) => {
  try {
    await api.deleteEvent(req.params.id);
    res.redirect('/admin?deleted=1');
  } catch (err) {
    next(err);
  }
});

// Admin: who registered to an event.
app.get('/admin/events/:id/attendees', async (req, res, next) => {
  try {
    const event = await findEvent(req.params.id);
    if (!event) return res.status(404).render('error', { message: 'Event not found.' });
    const attendees = await api.listAttendees(req.params.id);
    res.render('attendees', { event, attendees });
  } catch (err) {
    next(err);
  }
});

// ---------- Health + errors ----------

// Liveness/readiness probe for Kubernetes (Stage 4). Does not call the API on purpose:
// if the API is down, the web pod is still alive and should not be restarted.
app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use((req, res) => res.status(404).render('error', { message: 'Page not found.' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render('error', { message: err.message || 'Something went wrong.' });
});

// Start the server only when run directly (lets tests import the app).
if (require.main === module) {
  app.listen(PORT, () => console.log(`web listening on :${PORT}, API at ${process.env.API_URL || 'http://localhost:5000'}`));
}

module.exports = app;
