const { MongoClient } = require('mongodb');

// Connect to MongoDB and make sure the indexes exist.
// MONGO_URL comes from the environment: docker-compose / Kubernetes Secret set it.
async function connect(url = process.env.MONGO_URL || 'mongodb://localhost:27017/eventhub') {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(); // database name comes from the URL (".../eventhub")
  await ensureIndexes(db);
  return { client, db };
}

async function ensureIndexes(db) {
  // One registration per email per event. The database enforces it,
  // so two clicks at the same moment can't create a duplicate.
  await db.collection('registrations').createIndex({ event_id: 1, email: 1 }, { unique: true });
  // Listing events sorts by date.
  await db.collection('events').createIndex({ date: 1 });
}

module.exports = { connect, ensureIndexes };
