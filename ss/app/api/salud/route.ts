import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/** Comprobación de vida para el balanceador / Docker: responde 200 si la app y la base están arriba. No expone datos. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
