import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * POST /api/affiliate/track
 *
 * Track affiliate click and return the affiliate URL
 * This prevents exposing affiliate links directly in the frontend
 */
export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    const body = await request.json();

    const {
      businessId,
      roomTypeId,
      tourExperienceId,
      platform,
      ctaVariantId, // A/B testing variant
      utmSource,    // UTM tracking params
      utmMedium,
      utmCampaign,
      sessionId,    // Frontend session ID for attribution
    } = body;

    // Validate required fields
    if (!businessId || !platform) {
      return NextResponse.json(
        { error: 'businessId and platform are required' },
        { status: 400 }
      );
    }

    // Validate platform
    if (!['booking', 'agoda', 'direct', 'getyourguide', 'viator', 'tripadvisor', 'klook', 'tripcom', 'expedia'].includes(platform)) {
      return NextResponse.json(
        { error: 'Invalid platform' },
        { status: 400 }
      );
    }

    // Validate that either roomTypeId or tourExperienceId is provided
    if (!roomTypeId && !tourExperienceId) {
      return NextResponse.json(
        { error: 'Either roomTypeId or tourExperienceId is required' },
        { status: 400 }
      );
    }

    // Get room type to fetch affiliate link
    let affiliateUrl: string | null = null;

    if (roomTypeId) {
      const roomType = await prisma.roomType.findUnique({
        where: { id: roomTypeId },
        select: {
          affiliateLinks: true,
          businessId: true,
        }
      });

      if (!roomType) {
        return NextResponse.json(
          { error: 'Room type not found' },
          { status: 404 }
        );
      }

      if (roomType.businessId !== businessId) {
        return NextResponse.json(
          { error: 'Room type does not belong to specified business' },
          { status: 400 }
        );
      }

      // Map platform names to affiliate link keys (keys are camelCase in the JSON)
      const platformMap: Record<string, string> = {
        'booking': 'booking',
        'agoda': 'agoda',
        'tripcom': 'tripCom',
        'expedia': 'expedia',
        'tripadvisor': 'tripAdvisor',
        'direct': 'direct',
      };
      const linkKey = platformMap[platform] || platform;

      // Extract affiliate URL from JSON
      const links = roomType.affiliateLinks as { [key: string]: string } | null;
      affiliateUrl = links?.[linkKey] || null;

      if (!affiliateUrl) {
        return NextResponse.json(
          { error: `No ${platform} booking link available for this room` },
          { status: 404 }
        );
      }

      // Increment click counter for this room
      await prisma.roomType.update({
        where: { id: roomTypeId },
        data: {
          clickCount: {
            increment: 1
          }
        }
      });
    } else if (tourExperienceId) {
      const tourExperience = await prisma.tourExperience.findUnique({
        where: { id: tourExperienceId },
        select: {
          affiliateLinks: true,
          businessId: true,
        }
      });

      if (!tourExperience) {
        return NextResponse.json(
          { error: 'Tour experience not found' },
          { status: 404 }
        );
      }

      if (tourExperience.businessId !== businessId) {
        return NextResponse.json(
          { error: 'Tour experience does not belong to specified business' },
          { status: 400 }
        );
      }

      // Map platform names to affiliate link keys
      const platformMap: Record<string, string> = {
        'getyourguide': 'getYourGuide',
        'viator': 'viator',
        'tripadvisor': 'tripAdvisor',
        'klook': 'klook',
        'tripcom': 'tripCom',
        'direct': 'direct'
      };

      const linkKey = platformMap[platform];

      // Extract affiliate URL from JSON
      const links = tourExperience.affiliateLinks as { [key: string]: string } | null;
      affiliateUrl = links?.[linkKey] || null;

      if (!affiliateUrl) {
        return NextResponse.json(
          { error: `No ${platform} booking link available for this tour` },
          { status: 404 }
        );
      }

      // Increment click counter for this tour
      await prisma.tourExperience.update({
        where: { id: tourExperienceId },
        data: {
          clickCount: {
            increment: 1
          }
        }
      });
    }

    // Get device type and user agent
    const userAgent = request.headers.get('user-agent') || '';
    const deviceType = userAgent.toLowerCase().includes('mobile') ? 'mobile' : 'desktop';

    // Get referer/source
    const sourceUrl = request.headers.get('referer') || undefined;
    const referrer = request.headers.get('referer') || undefined;

    // Ensure affiliateUrl is not null (should have been caught by earlier checks)
    if (!affiliateUrl) {
      return NextResponse.json(
        { error: 'No affiliate URL available' },
        { status: 404 }
      );
    }

    // Create affiliate click record with enhanced tracking
    await prisma.affiliateClick.create({
      data: {
        businessId,
        roomTypeId: roomTypeId || null,
        tourExperienceId: tourExperienceId || null,
        platform,
        destinationUrl: affiliateUrl,
        userId: session?.user?.id || null,
        sessionId: sessionId || null,
        sourceUrl,
        deviceType,
        userAgent,
        referrer,
        utmSource: utmSource || null,
        utmMedium: utmMedium || null,
        utmCampaign: utmCampaign || null,
        ctaVariantId: ctaVariantId || null,
      }
    });

    // If CTA variant was provided, increment its click count
    if (ctaVariantId) {
      await prisma.cTAVariant.update({
        where: { id: ctaVariantId },
        data: {
          clicks: { increment: 1 },
        },
      }).catch((error) => {
        console.error('Error incrementing CTA variant clicks:', error);
        // Don't fail the whole request if variant tracking fails
      });
    }

    // Return affiliate URL
    return NextResponse.json({
      url: affiliateUrl,
      platform
    });
  } catch (error) {
    console.error('Error tracking affiliate click:', error);
    return NextResponse.json(
      { error: 'Failed to track click' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/affiliate/track/stats
 *
 * Get affiliate click statistics (admin/business owner only)
 */
export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get business user
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        userType: true,
        businessServices: true,
      }
    });

    if (user?.userType !== 'business') {
      return NextResponse.json(
        { error: 'Only businesses can view affiliate stats' },
        { status: 403 }
      );
    }

    // Get click statistics
    const [totalClicks, clicksByPlatform, recentClicks] = await Promise.all([
      // Total clicks
      prisma.affiliateClick.count({
        where: { businessId: session.user.id }
      }),

      // Clicks by platform
      prisma.affiliateClick.groupBy({
        by: ['platform'],
        where: { businessId: session.user.id },
        _count: true
      }),

      // Recent clicks (last 30 days)
      prisma.affiliateClick.findMany({
        where: {
          businessId: session.user.id,
          clickedAt: {
            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          }
        },
        orderBy: { clickedAt: 'desc' },
        take: 100
      })
    ]);

    // Get room-specific stats
    const roomStats = await prisma.roomType.findMany({
      where: {
        businessId: session.user.id,
        isActive: true
      },
      select: {
        id: true,
        name: true,
        viewCount: true,
        clickCount: true
      },
      orderBy: { clickCount: 'desc' }
    });

    // Get tour-specific stats
    const tourStats = await prisma.tourExperience.findMany({
      where: {
        businessId: session.user.id,
        isActive: true
      },
      select: {
        id: true,
        name: true,
        viewCount: true,
        clickCount: true
      },
      orderBy: { clickCount: 'desc' }
    });

    return NextResponse.json({
      totalClicks,
      clicksByPlatform: clicksByPlatform.reduce((acc, item) => {
        acc[item.platform] = item._count;
        return acc;
      }, {} as Record<string, number>),
      recentClicks: recentClicks.length,
      roomStats,
      tourStats
    });
  } catch (error) {
    console.error('Error fetching affiliate stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}
