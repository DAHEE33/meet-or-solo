import { describe, expect, it } from 'vitest';
import {
  addMonths,
  DEFAULT_EXPLORE_QUERY,
  effectiveFestivalDateRange,
  parseExploreQuery,
  toExploreSearch,
} from './exploreQuery';

const parse = (search: string) => parseExploreQuery(new URLSearchParams(search));

describe('exploreQuery', () => {
  it('조건이 없으면 기존 기본 화면이고 주소에도 아무것도 붙지 않는다', () => {
    expect(parse('')).toEqual(DEFAULT_EXPLORE_QUERY);
    expect(toExploreSearch(DEFAULT_EXPLORE_QUERY)).toBe('');
  });

  it('관광지 조건을 주소에 담았다가 그대로 되살린다', () => {
    const query = {
      ...DEFAULT_EXPLORE_QUERY,
      segment: 'spot' as const,
      keyword: '강릉 & 바다',
      contentTypeId: '39',
      sigunguCode: '150',
      spotSort: 'BOOKMARK_COUNT_DESC' as const,
    };
    expect(parse(toExploreSearch(query))).toEqual(query);
  });

  it('축제 조건을 주소에 담았다가 그대로 되살린다', () => {
    const query = {
      ...DEFAULT_EXPLORE_QUERY,
      keyword: '송어',
      sigunguCode: '760',
      festivalSort: 'COMMENT_COUNT_DESC' as const,
      progress: 'ONGOING' as const,
      startDate: '2026-12-01',
      endDate: '2027-01-31',
    };
    expect(parse(toExploreSearch(query))).toEqual(query);
  });

  it('모르는 값과 없는 날짜는 기본값으로 되돌린다', () => {
    expect(
      parse('tab=x&type=99&sort=DROP&progress=?&region=abc&from=2026-02-31&to=2026-13-01'),
    ).toEqual(DEFAULT_EXPLORE_QUERY);
    // 이름순은 관광지에만 있는 정렬이다.
    expect(parse('sort=TITLE_ASC').festivalSort).toBe('RECENTLY_ADDED');
  });
});

describe('축제 기본 기간', () => {
  const today = '2026-12-23';
  const base = { startDate: '', endDate: '', allDates: false, progress: 'ALL' as const };

  it('날짜를 고르지 않았으면 오늘부터 한 달 뒤 같은 날까지다', () => {
    expect(effectiveFestivalDateRange(base, today)).toEqual({ startDate: '2026-12-23', endDate: '2027-01-23' });
    expect(effectiveFestivalDateRange({ ...base, progress: 'UPCOMING' }, today).endDate).toBe('2027-01-23');
    expect(effectiveFestivalDateRange({ ...base, progress: 'ONGOING' }, today).startDate).toBe('2026-12-23');
  });

  it('진행 마감은 한 달 전부터 오늘까지다 — 미래 기간이면 결과가 항상 0건이다', () => {
    expect(effectiveFestivalDateRange({ ...base, progress: 'ENDED' }, today))
      .toEqual({ startDate: '2026-11-23', endDate: '2026-12-23' });
  });

  it('사용자가 고른 날짜는 상태를 바꿔도 그대로다', () => {
    const chosen = { ...base, startDate: '2027-02-01', endDate: '2027-02-10' };
    expect(effectiveFestivalDateRange(chosen, today)).toEqual({ startDate: '2027-02-01', endDate: '2027-02-10' });
    expect(effectiveFestivalDateRange({ ...chosen, progress: 'ENDED' }, today).startDate).toBe('2027-02-01');
  });

  it('기간을 지우면 전체 기간이고, 주소에 남아 새로고침해도 유지된다', () => {
    expect(effectiveFestivalDateRange({ ...base, allDates: true }, today)).toEqual({ startDate: '', endDate: '' });
    const search = toExploreSearch({ ...DEFAULT_EXPLORE_QUERY, allDates: true });
    expect(search).toBe('period=all');
    expect(parse(search).allDates).toBe(true);
  });

  it('기본 기간은 주소에 적지 않는다', () => {
    expect(toExploreSearch(DEFAULT_EXPLORE_QUERY)).toBe('');
  });

  it('한 달 뒤 같은 날이 없으면 그 달 마지막 날이다', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-12-23', 1)).toBe('2027-01-23');
  });
});
