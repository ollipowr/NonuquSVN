import type { AppUpdateState } from '@nonu/host/appUpdate';
import { useCallback, useEffect, useState } from 'react';

export function useAppUpdate() {
  const [state, setState] = useState<AppUpdateState>({ status: 'idle' });
  const [toastDismissed, setToastDismissed] = useState(false);

  useEffect(() => {
    void window.svnHost.appUpdateState().then(setState);
    return window.svnHost.onAppUpdateState(setState);
  }, []);

  const install = useCallback(() => void window.svnHost.appUpdateInstall(), []);
  const dismissToast = useCallback(() => setToastDismissed(true), []);

  return {
    state,
    toastOpen: state.status === 'ready' && !toastDismissed,
    dismissToast,
    install,
  };
}
