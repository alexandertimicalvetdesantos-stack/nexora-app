/* NEXORA Firebase Cloud Messaging Background Service Worker */
const PREFS_CACHE = 'nexora-prefs-v1';

async function readCachedPrefs() {
  try {
    const cache = await caches.open(PREFS_CACHE);
    const res = await cache.match('/_nexora_notif_prefs.json');
    if (!res) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function isWithinDnd(prefs) {
  if (!prefs || !prefs.dndEnabled) return false;
  const h = new Date().getHours();
  const start = Number(prefs.dndStartHour ?? 22);
  const end = Number(prefs.dndEndHour ?? 7);
  if (start === end) return false;
  return start < end ? h >= start && h < end : h >= start || h < end;
}

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'NEXORA', body: event.data.text() } };
  }

  event.waitUntil(
    (async () => {
      const prefs = await readCachedPrefs();
      const notif = payload.notification || {};
      const data = payload.data || {};
      const category = data.category || 'messages';
      const catPrefs = prefs?.categories?.[category];

      if (catPrefs && catPrefs.enabled === false) {
        return;
      }

      const rawTitle = notif.title || data.title || data.actorName || data.senderName || 'NEXORA';
      const rawBody = notif.body || data.body || 'You have a new update on NEXORA.';
      const actorName = data.actorName || data.senderName || '';
      const privacy = prefs?.lockScreenPrivacy || 'full';
      const richPreviews = prefs?.richPreviews !== false;

      let title = rawTitle;
      let body = rawBody;
      if (privacy === 'hidden') {
        title = 'NEXORA Notification';
        body = 'Open NEXORA to view this notification';
      } else if (privacy === 'hide_content' || !richPreviews) {
        title = actorName || rawTitle;
        body = 'Tap to open notification';
      }

      const dnd = isWithinDnd(prefs) || Boolean(prefs?.quietMode) || prefs?.masterEnabled === false;
      const silent = dnd || Boolean(catPrefs?.silent);
      const vibrateEnabled = !silent && prefs?.vibrationEnabled !== false && catPrefs?.vibrate !== false;
      const senderIcon = privacy === 'hidden' ? '/pwa-192x192.png' : data.senderPhoto || data.actorPhoto || notif.icon || '/pwa-192x192.png';
      const actionUrl =
        data.actionUrl ||
        (data.conversationId ? `/?view=message&convId=${encodeURIComponent(data.conversationId)}` : '/?view=notifications');

      const tag = data.dedupeKey
        ? `nexora-${data.dedupeKey}`
        : data.conversationId
        ? `nexora-conv-${data.conversationId}`
        : `nexora-${category}`;

      const options = {
        body,
        icon: senderIcon,
        badge: '/pwa-192x192.png',
        ...(privacy === 'full' && notif.image ? { image: notif.image } : {}),
        tag,
        renotify: false,
        silent,
        ...(vibrateEnabled ? { vibrate: [110, 50, 110] } : {}),
        actions: [
          { action: 'open', title: 'Open' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
        data: { ...data, actionUrl },
      };

      await self.registration.showNotification(title, options);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = event.notification?.data?.actionUrl || '/?view=notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({ type: 'NEXORA_NAVIGATE', actionUrl: targetUrl });
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
