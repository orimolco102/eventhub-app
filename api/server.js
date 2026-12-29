// Entry point: connect to MongoDB, then start listening.
const { connect } = require('./db');
const { buildApp } = require('./app');

const PORT = process.env.PORT || 5000;

async function main() {
  const { client, db } = await connect();
  const server = buildApp(db).listen(PORT, () => console.log(`api listening on :${PORT}`));

  // Kubernetes and docker stop containers with SIGTERM: finish requests, close the DB, exit.
  const shutdown = () => {
    console.log('shutting down');
    server.close(() => client.close().then(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('failed to start:', err.message);
  process.exit(1); // let docker / Kubernetes restart us
});
