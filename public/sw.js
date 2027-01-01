// Yalnızca bildirimler için. Sayfa önbelleklenmez (fetch dinleyicisi bilerek yok): site hep güncel açılır.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data.json()
  } catch {
    // boş bildirim: aşağıdaki varsayılan yazı gösterilir
  }
  e.waitUntil(
    self.registration.showNotification(d.title || 'Newyear Traitors', {
      body: d.body || '',
      tag: d.tag,
      renotify: !!d.tag,
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      data: { url: d.url || '/' },
    }),
  )
})

// Açık bir sekme varsa ona haber ver (sayfa yenilenmez, müzik kesilmez), yoksa siteyi aç.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const { url } = e.notification.data
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (tabs) => {
      if (!tabs.length) return self.clients.openWindow(url)
      const tab = tabs.find((t) => t.visibilityState === 'visible') || tabs[0]
      tab.postMessage({ go: url })
      return tab.focus()
    }),
  )
})
