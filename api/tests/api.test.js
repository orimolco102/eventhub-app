// API tests. Each run starts a throwaway in-memory MongoDB, so no real database is needed
// (works the same on your laptop and in the CI pipeline).
const request = require('supertest');
const { MongoClient } = require('mongodb');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { buildApp } = require('../app');
const { ensureIndexes } = require('../db');

let mongod;
let client;
let db;
let app;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  client = await MongoClient.connect(mongod.getUri());
  db = client.db('eventhub_test');
  await ensureIndexes(db);
  app = buildApp(db);
});

afterAll(async () => {
  await client.close();
  await mongod.stop();
});

// Every test starts with empty collections.
beforeEach(async () => {
  await db.collection('events').deleteMany({});
  await db.collection('registrations').deleteMany({});
});

const validEvent = {
  title: 'DevOps Meetup',
  description: 'Talks about GitOps',
  location: 'Ramat Gan',
  date: '2027-01-10T18:00:00.000Z',
  capacity: 2,
};

const createEvent = (overrides = {}) =>
  request(app).post('/events').send({ ...validEvent, ...overrides });

describe('GET /health', () => {
  test('returns ok when the database is reachable', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('POST /events', () => {
  test('creates an event', async () => {
    const res = await createEvent();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ ...validEvent, registered: 0 });
    expect(res.body.id).toEqual(expect.any(String));
  });

  test.each([
    ['missing title', { title: '' }, /title/],
    ['missing location', { location: undefined }, /location/],
    ['bad date', { date: 'tomorrow-ish' }, /date/],
    ['zero capacity', { capacity: 0 }, /capacity/],
    ['fractional capacity', { capacity: 2.5 }, /capacity/],
  ])('rejects %s with 400', async (_name, overrides, message) => {
    const res = await createEvent(overrides);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });

  test('rejects broken JSON with 400', async () => {
    const res = await request(app)
      .post('/events')
      .set('Content-Type', 'application/json')
      .send('{"title": ');
    expect(res.status).toBe(400);
  });
});

describe('GET /events', () => {
  test('returns an empty list when there are no events', async () => {
    const res = await request(app).get('/events');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('returns events sorted by date', async () => {
    await createEvent({ title: 'Later', date: '2027-03-01T10:00:00.000Z' });
    await createEvent({ title: 'Sooner', date: '2027-02-01T10:00:00.000Z' });
    const res = await request(app).get('/events');
    expect(res.status).toBe(200);
    expect(res.body.map((e) => e.title)).toEqual(['Sooner', 'Later']);
  });
});

describe('POST /events/:id/register', () => {
  test('registers a person and counts the seat', async () => {
    const { body: event } = await createEvent();
    const res = await request(app)
      .post(`/events/${event.id}/register`)
      .send({ name: 'Ori', email: 'Ori@Example.com' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ event_id: event.id, name: 'Ori', email: 'ori@example.com' });

    const { body: events } = await request(app).get('/events');
    expect(events[0].registered).toBe(1);
  });

  test('rejects an invalid email with 400', async () => {
    const { body: event } = await createEvent();
    const res = await request(app)
      .post(`/events/${event.id}/register`)
      .send({ name: 'Ori', email: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  test('rejects the same email twice with 409 and does not use a seat', async () => {
    const { body: event } = await createEvent();
    const person = { name: 'Ori', email: 'ori@example.com' };
    await request(app).post(`/events/${event.id}/register`).send(person);
    const res = await request(app)
      .post(`/events/${event.id}/register`)
      .send({ ...person, email: 'ORI@example.com' }); // same email, different case
    expect(res.status).toBe(409);

    const { body: events } = await request(app).get('/events');
    expect(events[0].registered).toBe(1);
  });

  test('rejects registration when the event is full with 409', async () => {
    const { body: event } = await createEvent({ capacity: 1 });
    await request(app).post(`/events/${event.id}/register`).send({ name: 'A', email: 'a@x.com' });
    const res = await request(app)
      .post(`/events/${event.id}/register`)
      .send({ name: 'B', email: 'b@x.com' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/full/);
  });

  test('never overbooks when many people register at once', async () => {
    const { body: event } = await createEvent({ capacity: 3 });
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        request(app).post(`/events/${event.id}/register`).send({ name: `P${i}`, email: `p${i}@x.com` })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    const { body: attendees } = await request(app).get(`/events/${event.id}/attendees`);
    expect(attendees).toHaveLength(3);
  });

  test.each(['000000000000000000000000', 'not-an-id'])('returns 404 for unknown event %s', async (id) => {
    const res = await request(app)
      .post(`/events/${id}/register`)
      .send({ name: 'Ori', email: 'ori@example.com' });
    expect(res.status).toBe(404);
  });
});

describe('GET /events/:id/attendees', () => {
  test('lists the people registered to the event', async () => {
    const { body: event } = await createEvent();
    await request(app).post(`/events/${event.id}/register`).send({ name: 'A', email: 'a@x.com' });
    await request(app).post(`/events/${event.id}/register`).send({ name: 'B', email: 'b@x.com' });
    const res = await request(app).get(`/events/${event.id}/attendees`);
    expect(res.status).toBe(200);
    expect(res.body.map((a) => a.name)).toEqual(['A', 'B']);
  });

  test('returns 404 for an unknown event', async () => {
    const res = await request(app).get('/events/000000000000000000000000/attendees');
    expect(res.status).toBe(404);
  });
});

describe('DELETE /events/:id', () => {
  test('deletes the event and only its own registrations', async () => {
    const { body: event } = await createEvent();
    const { body: other } = await createEvent({ title: 'Keep me' });
    const person = { name: 'A', email: 'a@x.com' };
    await request(app).post(`/events/${event.id}/register`).send(person);
    await request(app).post(`/events/${other.id}/register`).send(person);

    const res = await request(app).delete(`/events/${event.id}`);
    expect(res.status).toBe(204);

    const { body: events } = await request(app).get('/events');
    expect(events.map((e) => e.title)).toEqual(['Keep me']);
    const left = await db.collection('registrations').find().toArray();
    expect(left.map((r) => r.event_id.toString())).toEqual([other.id]);
  });

  test.each(['000000000000000000000000', 'not-an-id'])('returns 404 for unknown event %s', async (id) => {
    const res = await request(app).delete(`/events/${id}`);
    expect(res.status).toBe(404);
  });
});
