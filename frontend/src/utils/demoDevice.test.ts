import { describe, expect, it } from 'vitest';
import { getOrCreateDemoDeviceId } from './demoDevice';

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  };
}

describe('getOrCreateDemoDeviceId', () => {
  it('같은 기기에서는 저장된 값을 그대로 쓴다', () => {
    const storage = memoryStorage({ 'meetorsolo.demoDeviceId': '0f8fad5b-d9cb-469f-a165-70867728950e' });
    expect(getOrCreateDemoDeviceId(storage)).toBe('0f8fad5b-d9cb-469f-a165-70867728950e');
  });

  it('처음이면 서버 형식에 맞는 값을 만들어 저장한다', () => {
    const storage = memoryStorage();
    const created = getOrCreateDemoDeviceId(storage);
    expect(created).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(storage.store.get('meetorsolo.demoDeviceId')).toBe(created);
    expect(getOrCreateDemoDeviceId(storage)).toBe(created);
  });

  it('저장된 값이 형식에 맞지 않으면 새로 만든다', () => {
    const storage = memoryStorage({ 'meetorsolo.demoDeviceId': 'bad value' });
    expect(getOrCreateDemoDeviceId(storage)).toMatch(/^[A-Za-z0-9-]{16,64}$/);
  });

  it('저장소가 막혀 있어도 이번 입장에 쓸 값을 돌려준다', () => {
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(getOrCreateDemoDeviceId(blocked)).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(getOrCreateDemoDeviceId(null)).toMatch(/^[A-Za-z0-9-]{16,64}$/);
  });
});
