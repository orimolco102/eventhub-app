const { spawnSync } = require('child_process');
const fs = require('fs');
const {
  S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand,
} = require('@aws-sdk/client-s3');

const { MONGO_URL, S3_BUCKET } = process.env;
const KEEP = Number(process.env.KEEP || 7);
const PREFIX = 'mongo/';
const s3 = new S3Client({});

function createDump(path) {
  const result = spawnSync(
    'mongodump',
    [`--uri=${MONGO_URL}`, `--archive=${path}`, '--gzip'],
    { stdio: 'inherit' },
  );
  if (result.status !== 0) throw new Error('mongodump failed');
}

async function deleteOldBackups() {
  const list = await s3.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: PREFIX }));
  const keys = (list.Contents || []).map((item) => item.Key).sort();
  const oldkeys = keys.slice(0, -KEEP);
  for (const key of oldkeys) {
    await s3.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    console.log(`the key ${key} was deleted`);
    
  }
}

async function main() {
  if (!MONGO_URL || !S3_BUCKET) throw new Error('MONGO_URL and S3_BUCKET are required');

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `eventhub-${timestamp}.gz`;
  const path = `/tmp/${filename}`;

  createDump(path);
  await s3.send(new PutObjectCommand({
    Bucket: S3_BUCKET, Key: PREFIX + filename, Body: fs.readFileSync(path),
  }));
  console.log(`Uploaded ${filename}`);

  await deleteOldBackups();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});