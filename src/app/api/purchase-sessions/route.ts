import { NextResponse } from 'next/server';

// Purchase session IDs were not payment proofs. New purchases must use the
// authenticated Stripe checkout flow, whose signed webhook grants access.
export async function POST(_request: Request) {
  return NextResponse.json(
    { error: 'This checkout flow has been retired. Sign in and use the current checkout.' },
    { status: 410 },
  );
}
