import { NextResponse } from 'next/server';

// Browser returns cannot grant premium access. Entitlements are updated by
// verified Stripe webhook events, independently of this legacy return path.
export async function POST(_request: Request) {
  return NextResponse.json(
    { error: 'This checkout flow has been retired. Sign in to check your subscription.' },
    { status: 410 },
  );
}
