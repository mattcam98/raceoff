import { useEffect, useState } from 'react';

/**
 * Keep the screen on until the returned function is called. The browser lets go whenever the page is hidden, so
 * it is asked again on coming back. `heard` learns whether it worked: browsers only allow this on a secure
 * (https) page, and may refuse on low battery.
 */
export function keepAwake(heard: (ok: boolean) => void, nav: Navigator = navigator, doc: Document = document): () => void {
  let lock: { release(): Promise<void> } | null = null;
  let done = false;
  const ask = async () => {
    if (doc.visibilityState !== 'visible') return;
    try {
      const got = await nav.wakeLock.request('screen');
      if (done) return void got.release().catch(() => undefined);
      lock = got;
      heard(true);
    } catch {
      if (!done) heard(false);
    }
  };
  void ask();
  doc.addEventListener('visibilitychange', ask);
  return () => {
    done = true;
    doc.removeEventListener('visibilitychange', ask);
    void lock?.release().catch(() => undefined);
  };
}

/** Keep the screen on while this component is shown. False once the browser has said it cannot. */
export function useWakeLock(): boolean {
  const [ok, setOk] = useState(true);
  useEffect(() => keepAwake(setOk), []);
  return ok;
}
