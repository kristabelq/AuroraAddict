/**
 * Affiliate Link Injection Utility
 *
 * Handles injection of affiliate parameters into booking URLs
 * to ensure platform earns commission on bookings.
 *
 * Two strategies:
 *  - "append": add the affiliate param(s) onto the brand's own URL
 *    (Booking, Agoda, GetYourGuide, Viator, Klook, Trip.com).
 *  - "wrap": build a new tracking URL that carries the brand URL as a
 *    payload (Expedia via Partnerize camref; TripAdvisor via Travelpayouts
 *    tp.media). These programs do NOT track a param on the brand domain.
 *
 * Env is read lazily (per call) so values picked up at runtime and in tests.
 */

export type Platform =
  | 'booking'
  | 'agoda'
  | 'expedia'
  | 'getyourguide'
  | 'viator'
  | 'tripadvisor'
  | 'klook'
  | 'tripcom';

const FALLBACK_ID = 'aurora-addict';

interface AffiliateConfig {
  platform: Platform;
  strategy: 'append' | 'wrap';
  // append strategy
  affiliateId?: string;
  paramName?: string;
  additionalParams?: Record<string, string>;
  addLabel?: boolean; // accommodation platforms append label=aurora-addict
  // wrap strategy
  buildWrapUrl?: (targetUrl: string) => string | null;
}

/**
 * Build the config for a platform, reading env at call time.
 */
function getAffiliateConfig(platform: Platform): AffiliateConfig | null {
  switch (platform) {
    case 'booking':
      return {
        platform,
        strategy: 'append',
        affiliateId: process.env.BOOKING_AFFILIATE_ID || FALLBACK_ID,
        paramName: 'aid',
        addLabel: true,
      };
    case 'agoda':
      return {
        platform,
        strategy: 'append',
        affiliateId: process.env.AGODA_AFFILIATE_ID || FALLBACK_ID,
        paramName: 'cid',
        addLabel: true,
      };
    case 'getyourguide':
      return {
        platform,
        strategy: 'append',
        affiliateId: process.env.GETYOURGUIDE_PARTNER_ID || FALLBACK_ID,
        paramName: 'partner_id',
        additionalParams: {
          utm_medium: 'online_publisher',
          utm_source: 'aurora_intel',
        },
      };
    case 'viator':
      return {
        platform,
        strategy: 'append',
        affiliateId: process.env.VIATOR_PARTNER_ID || FALLBACK_ID,
        paramName: 'pid',
        additionalParams: {
          mcid: '42383',
          medium: 'link',
        },
      };
    case 'klook':
      // Klook: append ?aid= on www.klook.com links.
      return {
        platform,
        strategy: 'append',
        affiliateId: process.env.KLOOK_AFFILIATE_ID || FALLBACK_ID,
        paramName: 'aid',
      };
    case 'tripcom':
      // Trip.com: append Allianceid + SID on trip.com links.
      return {
        platform,
        strategy: 'append',
        affiliateId: process.env.TRIPCOM_ALLIANCE_ID || FALLBACK_ID,
        paramName: 'Allianceid',
        additionalParams: process.env.TRIPCOM_SID
          ? { SID: process.env.TRIPCOM_SID }
          : undefined,
      };
    case 'expedia':
      // Expedia Travel Creator Program (Partnerize): wrap the target URL.
      return {
        platform,
        strategy: 'wrap',
        buildWrapUrl: (targetUrl: string) => {
          const camref = process.env.EXPEDIA_CAMREF;
          if (!camref) {
            console.warn(
              'Expedia camref is not configured; returning the direct (untracked) URL. This link will not earn commission.'
            );
            return targetUrl;
          }
          const creativeref = process.env.EXPEDIA_CREATIVEREF || '';
          const params = new URLSearchParams({
            siteid: '1',
            landingPage: targetUrl,
            camref,
          });
          if (creativeref) params.set('creativeref', creativeref);
          return `https://expedia.com/affiliate?${params.toString()}`;
        },
      };
    case 'tripadvisor':
      // TripAdvisor via Travelpayouts: tp.media redirect wrap.
      return {
        platform,
        strategy: 'wrap',
        buildWrapUrl: (targetUrl: string) => {
          const marker = process.env.TRAVELPAYOUTS_MARKER;
          const p = process.env.TRAVELPAYOUTS_TRIPADVISOR_P;
          const campaignId = process.env.TRAVELPAYOUTS_TRIPADVISOR_CAMPAIGN_ID;
          if (!marker || !p || !campaignId) {
            console.warn(
              'TripAdvisor/Travelpayouts config incomplete (needs marker, program id, campaign id); returning the direct (untracked) URL. This link will not earn commission.'
            );
            return targetUrl;
          }
          const params = new URLSearchParams({
            marker,
            p,
            campaign_id: campaignId,
            u: targetUrl,
          });
          const trs = process.env.TRAVELPAYOUTS_TRS;
          if (trs) params.set('trs', trs);
          return `https://tp.media/r?${params.toString()}`;
        },
      };
    default:
      return null;
  }
}

/**
 * Inject affiliate parameters into a booking URL.
 * For "append" platforms the brand URL is validated and the affiliate param(s)
 * are added. For "wrap" platforms the brand URL is validated then wrapped in a
 * tracking URL.
 */
export function injectAffiliateParams(
  originalUrl: string,
  platform: Platform
): string | null {
  try {
    const config = getAffiliateConfig(platform);
    if (!config) {
      console.error(`No affiliate config for platform: ${platform}`);
      return null;
    }

    const url = new URL(originalUrl);

    // Validate the URL belongs to the expected brand before tracking it.
    if (!isValidDomain(url.hostname, platform)) {
      throw new Error(`Invalid domain for ${platform}: ${url.hostname}`);
    }

    if (config.strategy === 'wrap') {
      return config.buildWrapUrl ? config.buildWrapUrl(url.toString()) : null;
    }

    // append strategy
    if (config.affiliateId === FALLBACK_ID) {
      console.warn(
        `Affiliate ID for ${platform} is not configured (using fallback placeholder). This link will not earn commission.`
      );
    }

    if (config.paramName) {
      // Remove any pre-existing affiliate param (prevent a business using their own)
      if (url.searchParams.has(config.paramName)) {
        console.warn(`Removing existing ${config.paramName} from URL`);
        url.searchParams.delete(config.paramName);
      }
      url.searchParams.set(config.paramName, config.affiliateId as string);
    }

    if (config.additionalParams) {
      Object.entries(config.additionalParams).forEach(([key, value]) => {
        url.searchParams.set(key, value);
      });
    }

    if (config.addLabel) {
      url.searchParams.set('label', 'aurora-addict');
    }

    return url.toString();
  } catch (error) {
    console.error('Failed to inject affiliate params:', error);
    return null;
  }
}

/**
 * Validate URL domain matches platform
 */
function isValidDomain(hostname: string, platform: Platform): boolean {
  const validDomains: Record<Platform, string[]> = {
    booking: ['booking.com', 'www.booking.com'],
    agoda: ['agoda.com', 'www.agoda.com', 'agoda.fi', 'agoda.se', 'agoda.no'],
    expedia: ['expedia.com', 'www.expedia.com', 'expedia.fi', 'expedia.se'],
    getyourguide: ['getyourguide.com', 'www.getyourguide.com'],
    viator: ['viator.com', 'www.viator.com'],
    tripadvisor: ['tripadvisor.com', 'www.tripadvisor.com', 'tripadvisor.fi', 'tripadvisor.se', 'tripadvisor.no'],
    klook: ['klook.com', 'www.klook.com'],
    tripcom: ['trip.com', 'www.trip.com'],
  };

  const domains = validDomains[platform];
  if (!domains) return false;

  return domains.some(domain =>
    hostname === domain || hostname.endsWith(`.${domain}`)
  );
}

/**
 * Detect platform from URL
 */
export function detectPlatform(url: string): Platform | 'direct' {
  try {
    const hostname = new URL(url).hostname.toLowerCase();

    if (hostname.includes('booking.com')) return 'booking';
    if (hostname.includes('agoda.com')) return 'agoda';
    if (hostname.includes('expedia.com')) return 'expedia';
    if (hostname.includes('getyourguide.com')) return 'getyourguide';
    if (hostname.includes('viator.com')) return 'viator';
    if (hostname.includes('tripadvisor.com')) return 'tripadvisor';
    if (hostname.includes('klook.com')) return 'klook';
    if (hostname.includes('trip.com')) return 'tripcom';

    return 'direct';
  } catch {
    return 'direct';
  }
}

/**
 * Generate affiliate links for all provided booking URLs
 * Returns object with affiliate-injected URLs
 */
export interface BookingUrls {
  bookingComUrl?: string;
  agodaUrl?: string;
  tripComUrl?: string;
  expediaUrl?: string;
  tripAdvisorUrl?: string;
  directBookingUrl?: string;
}

export interface AffiliateLinks {
  booking?: string;
  agoda?: string;
  tripCom?: string;
  expedia?: string;
  klook?: string;
  getYourGuide?: string;
  viator?: string;
  tripAdvisor?: string;
  direct?: string;
}

export function generateAffiliateLinks(urls: BookingUrls): AffiliateLinks {
  const affiliateLinks: AffiliateLinks = {};

  if (urls.bookingComUrl) {
    const injected = injectAffiliateParams(urls.bookingComUrl, 'booking');
    if (injected) affiliateLinks.booking = injected;
  }

  if (urls.agodaUrl) {
    const injected = injectAffiliateParams(urls.agodaUrl, 'agoda');
    if (injected) affiliateLinks.agoda = injected;
  }

  if (urls.tripComUrl) {
    const injected = injectAffiliateParams(urls.tripComUrl, 'tripcom');
    if (injected) affiliateLinks.tripCom = injected;
  }

  if (urls.expediaUrl) {
    const injected = injectAffiliateParams(urls.expediaUrl, 'expedia');
    if (injected) affiliateLinks.expedia = injected;
  }

  if (urls.tripAdvisorUrl) {
    const injected = injectAffiliateParams(urls.tripAdvisorUrl, 'tripadvisor');
    if (injected) affiliateLinks.tripAdvisor = injected;
  }

  // Direct booking URL (no affiliate injection needed)
  if (urls.directBookingUrl) {
    affiliateLinks.direct = urls.directBookingUrl;
  }

  return affiliateLinks;
}

/**
 * Generate affiliate links for all provided tour URLs
 * Returns object with affiliate-injected URLs
 */
export interface TourUrls {
  getYourGuideUrl?: string;
  viatorUrl?: string;
  tripAdvisorUrl?: string;
  klookUrl?: string;
  tripComUrl?: string;
  directBookingUrl?: string;
}

export function generateTourAffiliateLinks(urls: TourUrls): AffiliateLinks {
  const affiliateLinks: AffiliateLinks = {};

  if (urls.getYourGuideUrl) {
    const injected = injectAffiliateParams(urls.getYourGuideUrl, 'getyourguide');
    if (injected) affiliateLinks.getYourGuide = injected;
  }

  if (urls.viatorUrl) {
    const injected = injectAffiliateParams(urls.viatorUrl, 'viator');
    if (injected) affiliateLinks.viator = injected;
  }

  if (urls.tripAdvisorUrl) {
    const injected = injectAffiliateParams(urls.tripAdvisorUrl, 'tripadvisor');
    if (injected) affiliateLinks.tripAdvisor = injected;
  }

  if (urls.klookUrl) {
    const injected = injectAffiliateParams(urls.klookUrl, 'klook');
    if (injected) affiliateLinks.klook = injected;
  }

  if (urls.tripComUrl) {
    const injected = injectAffiliateParams(urls.tripComUrl, 'tripcom');
    if (injected) affiliateLinks.tripCom = injected;
  }

  // Direct booking URL (no affiliate injection needed)
  if (urls.directBookingUrl) {
    affiliateLinks.direct = urls.directBookingUrl;
  }

  return affiliateLinks;
}

/**
 * Validate booking URL format
 */
export function validateBookingUrl(url: string, expectedPlatform?: string): {
  isValid: boolean;
  platform: string;
  error?: string;
} {
  try {
    const parsedUrl = new URL(url);

    // Must use HTTPS (or HTTP for direct booking only)
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return {
        isValid: false,
        platform: 'unknown',
        error: 'URL must use HTTPS protocol'
      };
    }

    // Detect platform
    const platform = detectPlatform(url);

    // If expected platform provided, validate it matches
    if (expectedPlatform && platform !== expectedPlatform) {
      return {
        isValid: false,
        platform,
        error: `URL is for ${platform} but expected ${expectedPlatform}`
      };
    }

    return {
      isValid: true,
      platform
    };
  } catch (error) {
    return {
      isValid: false,
      platform: 'unknown',
      error: 'Invalid URL format'
    };
  }
}

/**
 * Get platform display name
 */
export function getPlatformLabel(platform: string): string {
  const labels: Record<string, string> = {
    booking: 'Booking.com',
    agoda: 'Agoda',
    expedia: 'Expedia',
    getyourguide: 'GetYourGuide',
    viator: 'Viator',
    tripadvisor: 'TripAdvisor',
    klook: 'Klook',
    tripcom: 'Trip.com',
    direct: 'Book Direct'
  };
  return labels[platform] || platform;
}
