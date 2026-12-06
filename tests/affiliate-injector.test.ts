/**
 * Affiliate injector tests — covers the append platforms (Booking, Agoda,
 * GetYourGuide, Viator, Klook, Trip.com) and the wrap platforms (Expedia via
 * Partnerize camref, TripAdvisor via Travelpayouts tp.media).
 */

import {
  injectAffiliateParams,
  detectPlatform,
  generateTourAffiliateLinks,
  generateAffiliateLinks,
} from '../src/lib/affiliate-injector';

describe('affiliate-injector', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV };
    process.env.BOOKING_AFFILIATE_ID = '662590';
    process.env.AGODA_AFFILIATE_ID = '1981590';
    process.env.GETYOURGUIDE_PARTNER_ID = '853UTLB';
    process.env.VIATOR_PARTNER_ID = 'P00336215';
    process.env.KLOOK_AFFILIATE_ID = '103590';
    process.env.TRIPCOM_ALLIANCE_ID = '7869226';
    process.env.TRIPCOM_SID = '295523362';
    process.env.EXPEDIA_CAMREF = '1011l6yJRs';
    process.env.EXPEDIA_CREATIVEREF = '1100l68075';
    process.env.TRAVELPAYOUTS_MARKER = '579186';
    process.env.TRAVELPAYOUTS_TRS = '552622';
    process.env.TRAVELPAYOUTS_TRIPADVISOR_P = '9999';
    process.env.TRAVELPAYOUTS_TRIPADVISOR_CAMPAIGN_ID = '137';
  });

  afterEach(() => {
    process.env = OLD_ENV;
  });

  test('detectPlatform recognises new platforms', () => {
    expect(detectPlatform('https://www.klook.com/activity/1')).toBe('klook');
    expect(detectPlatform('https://www.trip.com/hotels')).toBe('tripcom');
    expect(detectPlatform('https://www.expedia.com/')).toBe('expedia');
    expect(detectPlatform('https://www.tripadvisor.com/x')).toBe('tripadvisor');
    expect(detectPlatform('https://example.com')).toBe('direct');
  });

  test('klook appends aid', () => {
    const out = injectAffiliateParams('https://www.klook.com/activity/123', 'klook')!;
    expect(new URL(out).searchParams.get('aid')).toBe('103590');
  });

  test('tripcom appends Allianceid and SID', () => {
    const out = injectAffiliateParams('https://www.trip.com/hotels/123', 'tripcom')!;
    const u = new URL(out);
    expect(u.searchParams.get('Allianceid')).toBe('7869226');
    expect(u.searchParams.get('SID')).toBe('295523362');
  });

  test('expedia wraps the target with camref (Partnerize)', () => {
    const target = 'https://www.expedia.com/Hotels';
    const out = injectAffiliateParams(target, 'expedia')!;
    expect(out.startsWith('https://expedia.com/affiliate?')).toBe(true);
    const u = new URL(out);
    expect(u.searchParams.get('siteid')).toBe('1');
    expect(u.searchParams.get('camref')).toBe('1011l6yJRs');
    expect(u.searchParams.get('creativeref')).toBe('1100l68075');
    expect(u.searchParams.get('landingPage')).toBe(target);
  });

  test('tripadvisor wraps via Travelpayouts tp.media', () => {
    const target = 'https://www.tripadvisor.com/Hotel_Review';
    const out = injectAffiliateParams(target, 'tripadvisor')!;
    expect(out.startsWith('https://tp.media/r?')).toBe(true);
    const u = new URL(out);
    expect(u.searchParams.get('marker')).toBe('579186');
    expect(u.searchParams.get('p')).toBe('9999');
    expect(u.searchParams.get('campaign_id')).toBe('137');
    expect(u.searchParams.get('trs')).toBe('552622');
    expect(u.searchParams.get('u')).toBe(target);
  });

  test('tripadvisor without program config returns the direct (untracked) target', () => {
    delete process.env.TRAVELPAYOUTS_TRIPADVISOR_P;
    const target = 'https://www.tripadvisor.com/x';
    expect(injectAffiliateParams(target, 'tripadvisor')).toBe(target);
  });

  test('rejects a URL whose domain does not match the platform', () => {
    expect(injectAffiliateParams('https://evil.com/klook', 'klook')).toBeNull();
  });

  test('booking still appends aid + label', () => {
    const out = injectAffiliateParams('https://www.booking.com/hotel/fi/x', 'booking')!;
    const u = new URL(out);
    expect(u.searchParams.get('aid')).toBe('662590');
    expect(u.searchParams.get('label')).toBe('aurora-addict');
  });

  test('generateTourAffiliateLinks handles klook + tripcom', () => {
    const links = generateTourAffiliateLinks({
      klookUrl: 'https://www.klook.com/activity/1',
      tripComUrl: 'https://www.trip.com/things-to-do/1',
    });
    expect(links.klook).toContain('aid=103590');
    expect(links.tripCom).toContain('Allianceid=7869226');
  });

  test('generateAffiliateLinks handles expedia wrap', () => {
    const links = generateAffiliateLinks({
      expediaUrl: 'https://www.expedia.com/Hotels',
    });
    expect(links.expedia).toContain('camref=1011l6yJRs');
  });
});
