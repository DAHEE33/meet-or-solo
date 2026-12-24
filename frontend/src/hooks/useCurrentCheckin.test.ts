import { describe, expect, it } from 'vitest';
import { checkinExpiryRefreshDelayMs } from './useCurrentCheckin';

describe('checkinExpiryRefreshDelayMs', () => {
  const now = new Date('2026-12-24T01:00:00Z').getTime();

  it('만료 시각 1초 뒤에 다시 읽는다', () => {
    expect(checkinExpiryRefreshDelayMs('2026-12-24T01:30:00Z', now)).toBe(30 * 60_000 + 1_000);
  });

  it('이미 지났거나 곧 만료면 5초 뒤에 읽는다. 기기 시계가 빨라도 연달아 읽지 않는다', () => {
    expect(checkinExpiryRefreshDelayMs('2026-12-24T00:59:00Z', now)).toBe(5_000);
    expect(checkinExpiryRefreshDelayMs('2026-12-24T01:00:02Z', now)).toBe(5_000);
  });

  it('만료 시각을 읽을 수 없으면 예약하지 않는다', () => {
    expect(checkinExpiryRefreshDelayMs('not-a-date', now)).toBeNull();
  });

  it('아주 먼 만료 시각도 setTimeout 한도 안으로 줄인다', () => {
    expect(checkinExpiryRefreshDelayMs('2027-12-24T01:00:00Z', now)).toBe(2_147_483_647);
  });
});
