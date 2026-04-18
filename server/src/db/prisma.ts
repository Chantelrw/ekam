/**
 * prisma.ts — Prisma Client Singleton
 *
 * Exports a single shared PrismaClient instance for the entire application.
 * Using a singleton prevents connection pool exhaustion during development
 * with hot reloading.
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export default prisma;