const express = require('express');
const { ObjectId } = require('mongodb');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- helpers ----------

// Mongo stores "_id" as an ObjectId; the API sends a plain string "id".
function toEvent(doc) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description,
    location: doc.location,
    date: doc.date.toISOString(),
    capacity: doc.capacity,
    registered: doc.registered,
  };
}

function toRegistration(doc) {
  return {
    id: doc._id.toString(),
    event_id: doc.event_id.toString(),
    name: doc.name,
    email: doc.email,
    registered_at: doc.registered_at.toISOString(),
  };
}

// "abc" is not a valid ObjectId: treat it as "no such event" instead of crashing.
function parseId(id) {
  return ObjectId.isValid(id) && String(new ObjectId(id)) === id ? new ObjectId(id) : null;
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Returns { value } or { error } for a new event.
function validateEvent(body = {}) {
  const title = str(body.title);
  const description = str(body.description);
  const location = str(body.location);
  const date = new Date(body.date);
  const capacity = Number(body.capacity);

  if (!title || title.length > 150) return { error: 'title is required (max 150 characters)' };
  if (description.length > 2000) return { error: 'description is too long (max 2000 characters)' };
  if (!location || location.length > 150) return { error: 'location is required (max 150 characters)' };
  if (!body.date || Number.isNaN(date.getTime())) return { error: 'date must be a valid ISO 8601 date' };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000) {
    return { error: 'capacity must be a whole number between 1 and 100000' };
  }
  return { value: { title, description, location, date, capacity } };
}

function validateRegistration(body = {}) {
  const name = str(body.name);
  const email = str(body.email).toLowerCase();
  if (!name || name.length > 100) return { error: 'name is required (max 100 characters)' };
  if (!EMAIL_RE.test(email) || email.length > 200) return { error: 'a valid email is required' };
  return { value: { name, email } };
}

// Lets async route handlers pass errors to the error handler below.
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ---------- app ----------

// The app gets the database from outside, so tests can pass a test database.
function buildApp(db) {
  const events = db.collection('events');
  const registrations = db.collection('registrations');
  const app = express();
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', wrap(async (req, res) => {
    try {
      await db.command({ ping: 1 });
      res.json({ status: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'error', error: 'database unreachable' });
    }
  }));

  app.get('/events', wrap(async (req, res) => {
    const docs = await events.find().sort({ date: 1 }).toArray();
    res.json(docs.map(toEvent));
  }));

  app.post('/events', wrap(async (req, res) => {
    const { value, error } = validateEvent(req.body);
    if (error) return res.status(400).json({ error });
    const doc = { ...value, registered: 0, created_at: new Date() };
    const { insertedId } = await events.insertOne(doc);
    res.status(201).json(toEvent({ _id: insertedId, ...doc }));
  }));

  app.post('/events/:id/register', wrap(async (req, res) => {
    const eventId = parseId(req.params.id);
    if (!eventId) return res.status(404).json({ error: 'event not found' });

    const { value, error } = validateRegistration(req.body);
    if (error) return res.status(400).json({ error });

    // Take a seat in one atomic step: only succeeds if registered < capacity.
    // Two people taking the last seat at once can't both win.
    const event = await events.findOneAndUpdate(
      { _id: eventId, $expr: { $lt: ['$registered', '$capacity'] } },
      { $inc: { registered: 1 } },
    );
    if (!event) {
      const exists = await events.countDocuments({ _id: eventId }, { limit: 1 });
      return exists
        ? res.status(409).json({ error: 'this event is full' })
        : res.status(404).json({ error: 'event not found' });
    }

    const doc = { event_id: eventId, ...value, registered_at: new Date() };
    try {
      const { insertedId } = await registrations.insertOne(doc);
      res.status(201).json(toRegistration({ _id: insertedId, ...doc }));
    } catch (err) {
      // Give the seat back if the registration was not saved.
      await events.updateOne({ _id: eventId }, { $inc: { registered: -1 } });
      if (err.code === 11000) {
        return res.status(409).json({ error: 'this email is already registered for this event' });
      }
      throw err;
    }
  }));

  app.get('/events/:id/attendees', wrap(async (req, res) => {
    const eventId = parseId(req.params.id);
    const exists = eventId && (await events.countDocuments({ _id: eventId }, { limit: 1 }));
    if (!exists) return res.status(404).json({ error: 'event not found' });
    const docs = await registrations.find({ event_id: eventId }).sort({ registered_at: 1 }).toArray();
    res.json(docs.map(toRegistration));
  }));

  // Delete an event together with its registrations.
  app.delete('/events/:id', wrap(async (req, res) => {
    const eventId = parseId(req.params.id);
    const result = eventId && (await events.deleteOne({ _id: eventId }));
    if (!result || result.deletedCount === 0) {
      return res.status(404).json({ error: 'event not found' });
    }
    await registrations.deleteMany({ event_id: eventId });
    res.status(204).end();
  }));

  app.use((req, res) => res.status(404).json({ error: 'not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'request body too large' });
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

module.exports = { buildApp };
