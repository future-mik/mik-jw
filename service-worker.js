
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

const CACHE_NAME = "gjw-mik-v2";
const APP_FILES = ["./", "./index.html", "./manifest.json", "./mik+jw.svg"];

firebase.initializeApp({
  apiKey: "AIzaSyAu75dP3W4y0n2TtnslkHF9XC7keum8Q5E",
  authDomain: "mik-jw.firebaseapp.com",
  projectId: "mik-jw",
  storageBucket: "mik-jw.firebasestorage.app",
  messagingSenderId: "1055951292171",
  appId: "1:1055951292171:web:125629d574c2e2f2ee440e"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(payload => {
  if (!payload.data) return;
  self.registration.showNotification("GJW+MIK", {
    body: "You have a new private message.",
    icon: "./mik+jw.svg",
    badge: "./mik+jw.svg",
    tag: "gjw-mik-message",
    renotify: true,
    data: { url: "./" }
  });
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = new URL("./", self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ("focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request).then(response => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => caches.match(event.request))
  );
});
