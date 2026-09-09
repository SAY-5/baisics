import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';

// An old checkout return URL establishes neither identity nor payment status.
// Use the normal verified sign-in flow and show the account's actual state.
export default async function PurchaseSuccessPage() {
  const session = await auth();
  redirect(session?.user?.id ? '/dashboard' : '/auth/signin');
}
