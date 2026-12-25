// Added to the service worker (vite.config.ts): shows the reminders, even when the app is closed.

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    // Not ours, or unreadable. A notification must be shown anyway, or the browser removes the permission.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Life OS', {
      body: message.body || '',
      // The same reminder never appears twice.
      tag: message.id || 'life-os',
      icon: 'icon-192.png',
      data: { url: message.url || '' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { scope } = self.registration;
  const wanted = new URL(event.notification.data?.url || '', scope).href;
  const target = wanted.startsWith(scope) ? wanted : scope;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => client.url.startsWith(scope));
      if (!open) return self.clients.openWindow(target);
      try {
        await open.focus();
        return await open.navigate(target);
      } catch {
        return self.clients.openWindow(target);
      }
    })(),
  );
});
