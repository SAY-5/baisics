import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

// GET /api/me/coach
// Returns the active coach (if any) for the currently signed-in user.
// Used by the post-acceptance dashboard banner to greet the new client by their coach's name.
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const relation = await prisma.coachClient.findFirst({
    where: {
      clientId: session.user.id,
      inviteStatus: 'ACCEPTED',
      status: 'ACTIVE',
    },
    orderBy: { createdAt: 'desc' },
    include: {
      coach: { select: { id: true, name: true, email: true } },
    },
  });

  if (!relation) {
    return NextResponse.json({ coach: null });
  }

  return NextResponse.json({
    coach: {
      id: relation.coach.id,
      name: relation.coach.name,
    },
  });
}
