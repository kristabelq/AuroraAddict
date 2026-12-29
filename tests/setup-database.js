// Several suites delete every user and hunt, so tests must never use DATABASE_URL.
// Setting it here also stops Prisma loading the real one from .env.
const url =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres@localhost:5432/aurora_addict_test';

process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
