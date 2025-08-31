// Poker Ranking PWA Service Worker
const CACHE_NAME = 'poker-ranking-v1.0';
const urlsToCache = [
  '/',
  '/static/js/bundle.js',
  '/static/css/main.css',
  '/manifest.json',
  'https://fonts.googleapis.com/css2?family=Bebas+Neue:wght@400&family=Roboto:wght@300;400;500;700&display=swap'
];

// Install Event - Cache resources
self.addEventListener('install', function(event) {
  console.log('🎰 Service Worker: Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        console.log('🎰 Service Worker: Caching app shell');
        return cache.addAll(urlsToCache);
      })
  );
});

// Fetch Event - Serve cached content when offline
self.addEventListener('fetch', function(event) {
  event.respondWith(
    caches.match(event.request)
      .then(function(response) {
        // Return cached version or fetch from network
        if (response) {
          console.log('🎰 Service Worker: Serving from cache:', event.request.url);
          return response;
        }
        
        // Clone the request because it's a stream
        const fetchRequest = event.request.clone();
        
        return fetch(fetchRequest).then(function(response) {
          // Check if valid response
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }
          
          // Clone the response because it's a stream
          const responseToCache = response.clone();
          
          caches.open(CACHE_NAME)
            .then(function(cache) {
              cache.put(event.request, responseToCache);
            });
          
          return response;
        }).catch(function() {
          // Return offline fallback for navigation requests
          if (event.request.destination === 'document') {
            return caches.match('/');
          }
        });
      })
  );
});

// Activate Event - Clean up old caches
self.addEventListener('activate', function(event) {
  console.log('🎰 Service Worker: Activating...');
  event.waitUntil(
    caches.keys().then(function(cacheNames) {
      return Promise.all(
        cacheNames.map(function(cacheName) {
          if (cacheName !== CACHE_NAME) {
            console.log('🎰 Service Worker: Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

// Background Sync for saving data when offline
self.addEventListener('sync', function(event) {
  if (event.tag === 'background-sync-save') {
    console.log('🎰 Service Worker: Background sync triggered');
    event.waitUntil(
      // Try to sync any pending saves
      syncPendingData()
    );
  }
});

// Push notifications for timer alerts
self.addEventListener('push', function(event) {
  console.log('🎰 Service Worker: Push received');
  
  const options = {
    body: event.data ? event.data.text() : 'Poker Timer Update',
    icon: '/manifest.json',
    badge: '/manifest.json',
    vibrate: [200, 100, 200],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'open-app',
        title: 'App öffnen',
        icon: '/manifest.json'
      },
      {
        action: 'close',
        title: 'Schließen'
      }
    ]
  };
  
  event.waitUntil(
    self.registration.showNotification('🃏 Poker Ranking', options)
  );
});

// Handle notification clicks
self.addEventListener('notificationclick', function(event) {
  console.log('🎰 Service Worker: Notification clicked');
  event.notification.close();
  
  if (event.action === 'open-app') {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});

// Function to sync pending data
async function syncPendingData() {
  try {
    // Get any pending data from IndexedDB or localStorage
    const pendingData = localStorage.getItem('pendingPokerData');
    
    if (pendingData) {
      const data = JSON.parse(pendingData);
      
      // Try to send to server
      const response = await fetch('/api/blindtimer/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });
      
      if (response.ok) {
        // Remove from pending if successful
        localStorage.removeItem('pendingPokerData');
        console.log('🎰 Service Worker: Synced pending data successfully');
      }
    }
  } catch (error) {
    console.error('🎰 Service Worker: Sync failed:', error);
  }
}

// Message handling from main thread
self.addEventListener('message', function(event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'SAVE_OFFLINE') {
    // Store data for later sync
    localStorage.setItem('pendingPokerData', JSON.stringify(event.data.payload));
    
    // Register for background sync
    self.registration.sync.register('background-sync-save');
  }
});

console.log('🎰 Poker Ranking Service Worker loaded successfully!');