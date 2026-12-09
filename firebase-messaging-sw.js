
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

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
  // Avoid displaying message content on a locked screen.
  const notificationTitle = "GJW+MIK";
  const notificationOptions = {
    body: "You have a new private message.",
    icon: "./mik+jw.svg",
    badge: "./mik+jw.svg",
    tag: "gjw-mik-message",
    renotify: true,
    data: {
      url: "./"
    }
  };

  // The Worker sends data-only notifications.
  if (payload.data) {
    return self.registration.showNotification(
      notificationTitle,
      notificationOptions
    );
  }
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const targetUrl = new URL("./", self.location.origin).href;

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(windowClients => {
      for (const client of windowClients) {
        if ("focus" in client) {
          return client.focus();
        }
      }

      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
