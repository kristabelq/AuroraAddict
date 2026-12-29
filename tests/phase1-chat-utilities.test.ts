import {
  checkMessageRateLimit,
  checkImageRateLimit,
  incrementMessageCount,
  incrementImageCount,
  resetRateLimit,
  RATE_LIMITS,
} from '../src/lib/chat/rateLimit';
import {
  containsProfanity,
  filterProfanity,
  analyzeProfanity,
} from '../src/lib/chat/profanityFilter';

const user = 'test-user-123';
const chat = 'test-chat-456';

describe('Chat rate limiting', () => {
  beforeEach(() => resetRateLimit(user, chat));

  it('blocks messages once the per-minute limit is reached', () => {
    for (let i = 0; i < RATE_LIMITS.messagesPerMinute - 1; i++) incrementMessageCount(user, chat);
    expect(checkMessageRateLimit(user, chat).allowed).toBe(true);
    incrementMessageCount(user, chat);
    expect(checkMessageRateLimit(user, chat).allowed).toBe(false);
  });

  it('blocks images that would exceed the hourly limit', () => {
    incrementImageCount(user, chat, RATE_LIMITS.imagesPerHour - 2);
    expect(checkImageRateLimit(user, chat, 2).allowed).toBe(true);
    expect(checkImageRateLimit(user, chat, 3).allowed).toBe(false);
  });
});

describe('Chat profanity filter', () => {
  it('leaves clean messages unchanged', () => {
    for (const text of ['Aurora over Tromsø tonight! 🌌', 'Kp 5, meet at 9pm?', '🌌🌌', '極光很美']) {
      expect(filterProfanity(text)).toMatchObject({ cleanText: text, hasProfanity: false });
    }
  });

  it('masks profanity and keeps the rest of the message', () => {
    const text = 'This is a damn nice aurora display!';
    expect(containsProfanity(text)).toBe(true);
    expect(filterProfanity(text).cleanText).toBe('This is a **** nice aurora display!');
    expect(analyzeProfanity(text)).toMatchObject({ profanityCount: 1, severity: 'low' });
  });
});
