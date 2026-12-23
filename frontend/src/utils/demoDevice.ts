/**
 * 체험 계정의 기기 식별값(docs/33 5.1).
 *
 * 같은 기기에서 다시 [체험하기]를 누르면 같은 체험 계정으로 들어가게 하는 무작위 값이다.
 * MAC 주소나 IP는 쓰지 않는다. 웹은 MAC을 읽을 수 없고, IP는 같은 와이파이에서 겹치고
 * 모바일에서 바뀐다.
 *
 * 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 새 값을 만든다. 그 경우 다시 누를
 * 때마다 새 체험 계정이 생기지만 체험 자체는 된다.
 */
const STORAGE_KEY = 'meetorsolo.demoDeviceId';

export function getOrCreateDemoDeviceId(storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()): string {
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    if (stored && /^[A-Za-z0-9-]{16,64}$/.test(stored)) return stored;
  } catch {
    // 읽기가 막혀도 새 값으로 진행한다.
  }
  const created = randomId();
  try {
    storage?.setItem(STORAGE_KEY, created);
  } catch {
    // 저장하지 못하면 이번 입장에만 쓴다.
  }
  return created;
}

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
