import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getRequestUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

// ── PATCH /api/library/scripts/author/update ───────────────────────────────
// Body: { newAuthor: string }
// SICHERHEIT: Nur angemeldet (Cookie oder Desktop-API-Key) und nur für die
// EIGENEN Skripte des Aufrufers. Früher ohne jede Prüfung: jeder konnte per
// oldAuthor/newAuthor die Autorennamen beliebiger Skripte umbenennen.
// Der bevorzugte Weg ist POST /api/user/community-name (setzt den Namen am
// Konto und aktualisiert die Skripte); dieser Endpunkt bleibt kompatibel.
export async function PATCH(req: NextRequest) {
  try {
    const currentUser = await getRequestUser(req);
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht authentifiziert' }, { status: 401, headers: CORS });
    }

    const body = await req.json().catch(() => ({}));
    const newAuthor = typeof body?.newAuthor === 'string' ? body.newAuthor.trim() : '';
    if (!newAuthor || newAuthor.length > 80) {
      return NextResponse.json(
        { error: 'newAuthor is required (max. 80 characters)' },
        { status: 400, headers: CORS },
      );
    }

    // Name darf nicht schon einem anderen Konto gehören (Community-Name oder Skripte)
    const [takenByUser, takenByScript] = await Promise.all([
      prisma.user.findFirst({
        where: { communityName: { equals: newAuthor, mode: 'insensitive' }, id: { not: currentUser.userId } },
        select: { id: true },
      }),
      prisma.libraryScript.findFirst({
        where: {
          author: { equals: newAuthor, mode: 'insensitive' },
          OR: [{ userId: null }, { userId: { not: currentUser.userId } }],
        },
        select: { id: true },
      }),
    ]);
    if (takenByUser || takenByScript) {
      return NextResponse.json(
        { error: 'newAuthor is already taken by another user' },
        { status: 409, headers: CORS },
      );
    }

    const result = await prisma.libraryScript.updateMany({
      where: { userId: currentUser.userId },
      data: { author: newAuthor },
    });

    return NextResponse.json(
      { success: true, message: `Author name updated for ${result.count} scripts`, updatedCount: result.count },
      { status: 200, headers: CORS },
    );
  } catch (err) {
    console.error('[PATCH /api/library/scripts/author/update]', err);
    return NextResponse.json(
      { error: 'Failed to update author name for scripts' },
      { status: 500, headers: CORS },
    );
  }
}
