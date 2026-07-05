const { PrismaClient } = require('@prisma/client');

// A single shared PrismaClient instance for the whole app - this is the
// recommended pattern so we don't open a new connection pool per request.
const prisma = new PrismaClient();

module.exports = prisma;
