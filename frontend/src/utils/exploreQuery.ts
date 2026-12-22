import type { FestivalListSort, FestivalProgressFilter } from '../api/festivals';
import type { TourPlaceListSort } from '../api/spots';

export type ExploreSegment = 'festival' | 'spot';

export type ExploreQuery = {
  segment: ExploreSegment;
  keyword: string;
  contentTypeId: string;
  sigunguCode: string;
  festivalSort: FestivalListSort;
  spotSort: TourPlaceListSort;
  progress: FestivalProgressFilter;
  startDate: string;
  endDate: string;
};

export const DEFAULT_EXPLORE_QUERY: ExploreQuery = {
  segment: 'festival',
  keyword: '',
  contentTypeId: '',
  sigunguCode: '',
  festivalSort: 'RECENTLY_ADDED',
  spotSort: 'TITLE_ASC',
  progress: 'ALL',
  startDate: '',
  endDate: '',
};

const FESTIVAL_SORTS: FestivalListSort[] = [
  'RECENTLY_ADDED',
  'BOOKMARK_COUNT_DESC',
  'COMMENT_COUNT_DESC',
];
const SPOT_SORTS: TourPlaceListSort[] = [
  'TITLE_ASC',
  'RECENTLY_ADDED',
  'BOOKMARK_COUNT_DESC',
  'COMMENT_COUNT_DESC',
];
const PROGRESSES: FestivalProgressFilter[] = ['ALL', 'UPCOMING', 'ONGOING', 'ENDED'];
const CONTENT_TYPE_IDS = ['12', '14', '28', '39'];

/** 주소는 사용자가 고칠 수 있으므로 아는 값만 받고, 나머지는 기본값으로 되돌린다. */
function oneOf<T extends string>(value: string | null, allowed: T[], fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

function dateOrEmpty(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const time = Date.parse(`${value}T00:00:00Z`);
  // 2026-02-31처럼 형식만 맞는 날짜는 다른 날로 밀리므로 되돌려 비교한다.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value) ? value : '';
}

export function parseExploreQuery(params: URLSearchParams): ExploreQuery {
  const segment = oneOf<ExploreSegment>(params.get('tab'), ['festival', 'spot'], 'festival');
  const isFestival = segment === 'festival';
  const region = params.get('region') ?? '';
  return {
    segment,
    keyword: params.get('q') ?? '',
    contentTypeId: isFestival ? '' : oneOf(params.get('type'), CONTENT_TYPE_IDS, ''),
    sigunguCode: /^\d{1,5}$/.test(region) ? region : '',
    festivalSort: isFestival
      ? oneOf(params.get('sort'), FESTIVAL_SORTS, DEFAULT_EXPLORE_QUERY.festivalSort)
      : DEFAULT_EXPLORE_QUERY.festivalSort,
    spotSort: isFestival
      ? DEFAULT_EXPLORE_QUERY.spotSort
      : oneOf(params.get('sort'), SPOT_SORTS, DEFAULT_EXPLORE_QUERY.spotSort),
    progress: isFestival ? oneOf(params.get('progress'), PROGRESSES, 'ALL') : 'ALL',
    startDate: isFestival ? dateOrEmpty(params.get('from')) : '',
    endDate: isFestival ? dateOrEmpty(params.get('to')) : '',
  };
}

/** 기본값은 적지 않는다. 조건이 없으면 주소가 `/spots` 그대로다. 보고 있는 탭의 조건만 담는다. */
export function toExploreSearch(query: ExploreQuery): string {
  const params = new URLSearchParams();
  const set = (key: string, value: string, fallback = '') => {
    if (value !== fallback) params.set(key, value);
  };
  set('tab', query.segment, DEFAULT_EXPLORE_QUERY.segment);
  set('q', query.keyword);
  if (query.segment === 'festival') {
    set('region', query.sigunguCode);
    set('sort', query.festivalSort, DEFAULT_EXPLORE_QUERY.festivalSort);
    set('progress', query.progress, DEFAULT_EXPLORE_QUERY.progress);
    set('from', query.startDate);
    set('to', query.endDate);
  } else {
    set('type', query.contentTypeId);
    set('region', query.sigunguCode);
    set('sort', query.spotSort, DEFAULT_EXPLORE_QUERY.spotSort);
  }
  return params.toString();
}
