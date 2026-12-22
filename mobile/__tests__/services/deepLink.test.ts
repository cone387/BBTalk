import {
  parseBBTalkUrl,
  emitLockedComposeIntent,
  consumeLockedComposeIntent,
  subscribeLockedComposeIntent,
} from '../../src/services/deepLink';

describe('parseBBTalkUrl', () => {
  it('parses bbtalk://compose as text mode by default', () => {
    expect(parseBBTalkUrl('bbtalk://compose')).toEqual({ type: 'compose', mode: 'text' });
    expect(parseBBTalkUrl('BBTALK://COMPOSE/')).toEqual({ type: 'compose', mode: 'text' });
  });

  it('parses bbtalk://compose?mode=voice as voice mode', () => {
    expect(parseBBTalkUrl('bbtalk://compose?mode=voice')).toEqual({ type: 'compose', mode: 'voice' });
    expect(parseBBTalkUrl('bbtalk://compose?mode=VOICE')).toEqual({ type: 'compose', mode: 'voice' });
    expect(parseBBTalkUrl('bbtalk://compose?mode=other')).toEqual({ type: 'compose', mode: 'text' });
  });

  it('parses bbtalk://record/<uid> and query fallback', () => {
    expect(parseBBTalkUrl('bbtalk://record/abc-123')).toEqual({ type: 'record', uid: 'abc-123' });
    expect(parseBBTalkUrl('bbtalk://record/rec%2001')).toEqual({ type: 'record', uid: 'rec 01' });
    expect(parseBBTalkUrl('bbtalk://record?uid=xyz-9')).toEqual({ type: 'record', uid: 'xyz-9' });
    expect(parseBBTalkUrl('bbtalk://record/')).toBeNull();
  });

  it('parses bbtalk://share', () => {
    expect(parseBBTalkUrl('bbtalk://share')).toEqual({ type: 'share' });
  });

  it('returns null for unsupported schemes or empty input', () => {
    expect(parseBBTalkUrl(null)).toBeNull();
    expect(parseBBTalkUrl(undefined)).toBeNull();
    expect(parseBBTalkUrl('')).toBeNull();
    expect(parseBBTalkUrl('https://bbtalk.space/compose')).toBeNull();
    expect(parseBBTalkUrl('bbtalk://unknown')).toBeNull();
    expect(parseBBTalkUrl('bbtalk://')).toBeNull();
  });

  it('queues and delivers locked compose intents once to reuse the existing locked editor', () => {
    const listener = jest.fn();
    const unsub = subscribeLockedComposeIntent(listener);
    emitLockedComposeIntent({ autoStartVoice: true, nonce: 101 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(consumeLockedComposeIntent()).toEqual({ autoStartVoice: true, nonce: 101 });
    expect(consumeLockedComposeIntent()).toBeNull();
    unsub();
  });
});
