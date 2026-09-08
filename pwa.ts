import { registerSW } from 'virtual:pwa-register';

// The generated registration script only checks for a new build on window load,
// and browsers otherwise re-check roughly once a day. An installed AWY window can
// stay open for far longer than that without ever navigating, so poll instead.
const UPDATE_INTERVAL_MS = 60 * 60 * 1000;

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;

    setInterval(() => {
      // update() throws while offline; there is nothing to do until we are back.
      if (!navigator.onLine) return;
      registration.update().catch(() => {
        /* transient network failure — the next tick will retry */
      });
    }, UPDATE_INTERVAL_MS);
  },
});
