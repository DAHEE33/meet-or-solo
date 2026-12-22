import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPLORE_QUERY, parseExploreQuery, toExploreSearch } from './exploreQuery';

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
