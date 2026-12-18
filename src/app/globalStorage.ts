import type { HostStorage } from '@nonu/host/types';
import type { KeyValueStorage } from 'uiuiui';

export const NAV_EXPANDED_KEY = 'nonuqu.navigation.expanded';

export function globalStorage(storage: HostStorage): KeyValueStorage {
  return {
    get: <T>(key: string) => storage.getGlobal<T>(key),
    set: (key, value) => storage.setGlobal(key, value),
  };
}
