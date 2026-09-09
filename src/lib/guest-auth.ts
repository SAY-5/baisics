import { cookies } from 'next/headers';
import { encode, decode } from 'next-auth/jwt';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const GUEST_SALT = 'baisics.guest-owner.v1';
const MAX_AGE = 7 * 24 * 60 * 60;
const cookieName = () => process.env.NODE_ENV === 'production'
  ? '__Host-baisics.guest-owner' : 'baisics.guest-owner';

function guestSecret() {
  const secret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Guest intake requires NEXTAUTH_SECRET or AUTH_SECRET with at least 32 characters');
  }
  return secret;
}

// Prepare before writing the new user; commit only after that creation succeeds.
// The separate salt keeps guest proof unusable as a NextAuth account session.
export async function prepareGuestSession(userId: string) {
  const token = await encode({
    token: { sub: userId, guest: true }, secret: guestSecret(),
    salt: GUEST_SALT, maxAge: MAX_AGE,
  });
  const store = await cookies();
  return () => store.set(cookieName(), token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', path: '/', maxAge: MAX_AGE,
  });
}

export async function resolveAuthorizedUserId(requestedId?: string | null): Promise<string | null> {
  if (requestedId != null && (typeof requestedId !== 'string' || !requestedId || requestedId.length > 128)) {
    return null;
  }
  const session = await auth();
  if (session?.user?.id) {
    return !requestedId || requestedId === session.user.id ? session.user.id : null;
  }

  const token = (await cookies()).get(cookieName())?.value;
  if (!token || token.length > 2048) return null;
  let guest;
  try {
    guest = await decode({ token, secret: guestSecret(), salt: GUEST_SALT });
  } catch {
    return null;
  }
  if (guest?.guest !== true || typeof guest.sub !== 'string' ||
      !guest.sub || guest.sub.length > 128 || (requestedId && guest.sub !== requestedId)) {
    return null;
  }
  const user = await prisma.user.findUnique({
    where: { id: guest.sub },
    select: { emailVerified: true, accounts: { select: { id: true }, take: 1 } },
  });
  // A verified account permanently requires its real account session.
  return user?.emailVerified === null && user.accounts.length === 0 ? guest.sub : null;
}
