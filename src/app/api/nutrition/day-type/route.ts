import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { hasFeature } from '@/lib/user-tiers'
import { logError } from '@/lib/logger'

// PUT /api/nutrition/day-type — upsert a day-type override (JACKED only)
export async function PUT(request: Request) {
  let userId: string | undefined
  let date: string | undefined
  let dayType: string | undefined
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    userId = session.user.id

    // Premium check — macroCycling is JACKED only
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isPremium: true },
    })

    if (!user || !hasFeature(user.isPremium, 'macroCycling')) {
      return NextResponse.json(
        { error: 'Macro cycling is a JACKED tier feature' },
        { status: 403 }
      )
    }

    const body = await request.json()
    ;({ date, dayType } = body as { date?: string; dayType?: string })

    if (!date || !dayType) {
      return NextResponse.json(
        { error: 'date and dayType are required' },
        { status: 400 }
      )
    }

    if (dayType !== 'training' && dayType !== 'rest') {
      return NextResponse.json(
        { error: 'dayType must be "training" or "rest"' },
        { status: 400 }
      )
    }

    // Parse date as UTC midnight (date-only, no time component)
    const parsedDate = new Date(date + 'T00:00:00.000Z')
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: 'Invalid date format' }, { status: 400 })
    }

    const override = await prisma.nutritionDayOverride.upsert({
      where: {
        userId_date: {
          userId,
          date: parsedDate,
        },
      },
      update: {
        dayType,
      },
      create: {
        userId,
        date: parsedDate,
        dayType,
      },
      select: {
        dayType: true,
        date: true,
      },
    })

    return NextResponse.json({
      dayType: override.dayType,
      date: override.date.toISOString().split('T')[0],
    })
  } catch (error) {
    logError('PUT /api/nutrition/day-type', error, { userId, date, dayType })
    return NextResponse.json(
      { error: 'Failed to save day-type override' },
      { status: 500 }
    )
  }
}

// DELETE /api/nutrition/day-type — remove an override (revert to auto-detect)
export async function DELETE(request: Request) {
  let userId: string | undefined
  let date: string | undefined
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    userId = session.user.id

    // Premium check — only JACKED users can have overrides, so only they can delete them
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isPremium: true },
    })

    if (!user || !hasFeature(user.isPremium, 'macroCycling')) {
      return NextResponse.json(
        { error: 'Macro cycling is a JACKED tier feature' },
        { status: 403 }
      )
    }

    const body = await request.json()
    ;({ date } = body as { date?: string })

    if (!date) {
      return NextResponse.json({ error: 'date is required' }, { status: 400 })
    }

    const parsedDate = new Date(date + 'T00:00:00.000Z')
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: 'Invalid date format' }, { status: 400 })
    }

    await prisma.nutritionDayOverride.deleteMany({
      where: {
        userId,
        date: parsedDate,
      },
    })

    return NextResponse.json({ deleted: true, date })
  } catch (error) {
    logError('DELETE /api/nutrition/day-type', error, { userId, date })
    return NextResponse.json(
      { error: 'Failed to delete day-type override' },
      { status: 500 }
    )
  }
}
