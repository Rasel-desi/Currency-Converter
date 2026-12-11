self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {
    title: 'আজকের এক্সচেঞ্জ রেট যাচাই করুন',
    body: 'সর্বশেষ কেনা ও বিক্রি রেট দেখে নিন।',
  };
  try {
    const parsed = event.data.json();
    if (parsed && typeof parsed.title === 'string') payload.title = parsed.title;
    if (parsed && typeof parsed.body === 'string') payload.body = parsed.body;
  } catch {
    const text = event.data.text();
    if (text) payload.body = text;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: 'daily-rate-reminder',
      renotify: true,
      data: { url: '/' },
    })
  );
});
