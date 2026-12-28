import { useSyncExternalStore } from 'react';
import { isSoundEnabled, setSoundEnabled, subscribeSound } from './preference';

export function useSound(): { enabled: boolean; setEnabled: (enabled: boolean) => void } {
  const enabled = useSyncExternalStore(subscribeSound, isSoundEnabled);
  return { enabled, setEnabled: setSoundEnabled };
}
