import { describe, expect, it } from 'vitest';
import { demoLandingPath } from '../api/demo';
import { formatDemoRemaining, markDemoResetDone, showsDemoBanner, takeDemoResetDone } from './demoMode';

describe('formatDemoRemaining', () => {
  const now = new Date('2026-12-23T03:00:00Z');

  it('1시간 이상은 시간 단위로 내림한다', () => {
    expect(formatDemoRemaining('2026-12-24T03:00:00Z', now)).toBe('24시간 남음');
    expect(formatDemoRemaining('2026-12-23T04:59:00Z', now)).toBe('1시간 남음');
  });

  it('1시간 미만은 분 단위로, 1분 미만도 1분으로 보인다', () => {
    expect(formatDemoRemaining('2026-12-23T03:59:00Z', now)).toBe('59분 남음');
    expect(formatDemoRemaining('2026-12-23T03:00:30Z', now)).toBe('1분 남음');
  });

  it('지났거나 값이 이상하면 곧 만료로 보인다', () => {
    expect(formatDemoRemaining('2026-12-23T02:00:00Z', now)).toBe('곧 만료');
    expect(formatDemoRemaining('not-a-date', now)).toBe('곧 만료');
  });
});

describe('showsDemoBanner', () => {
  it('로그인·가입·관리자 화면에서는 띠를 숨긴다', () => {
    expect(showsDemoBanner('/login')).toBe(false);
    expect(showsDemoBanner('/signup')).toBe(false);
    expect(showsDemoBanner('/admin/members')).toBe(false);
  });

  it('나머지 사용자 화면에서는 띠를 보인다', () => {
    expect(showsDemoBanner('/')).toBe(true);
    expect(showsDemoBanner('/matching')).toBe(true);
    expect(showsDemoBanner('/mypage')).toBe(true);
    expect(showsDemoBanner('/loginx')).toBe(true);
  });
});

describe('demoLandingPath', () => {
  it('프로필을 입력하기 전이면 입력부터, 입력했으면 홈에서 시작한다', () => {
    expect(demoLandingPath('PROFILE_REQUIRED')).toBe('/signup');
    expect(demoLandingPath('ACTIVE')).toBe('/');
  });
});

describe('초기화 완료 안내 표시', () => {
  const memoryStorage = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  };

  it('초기화 뒤 한 번만 안내하고 새로고침하면 다시 안내하지 않는다', () => {
    const storage = memoryStorage();
    expect(takeDemoResetDone(storage)).toBe(false);
    markDemoResetDone(storage);
    expect(takeDemoResetDone(storage)).toBe(true);
    expect(takeDemoResetDone(storage)).toBe(false);
  });

  it('저장소를 쓸 수 없어도 오류 없이 안내만 빠진다', () => {
    const broken = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(() => markDemoResetDone(broken)).not.toThrow();
    expect(takeDemoResetDone(broken)).toBe(false);
    expect(takeDemoResetDone(null)).toBe(false);
  });
});
