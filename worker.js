
const FIREBASE_PROJECT = "mik-jw";
const FIREBASE_API_KEY = "AIzaSyAu75dP3W4y0n2TtnslkHF9XC7keum8Q5E";
const ROOM = "gjw-mik-private";
const MEMBERS = [
  "2OMOAYBKH7QzELdLxgiaol28WCl2",
  "aNadPDJmDudfOl8juMe2TmelqG93"
];
const APP_URL = "https://future-mik.github.io/mik-jw/";

const cors = {
  "Access-Control-Allow-Origin": "https://future-mik.github.io",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Vary": "Origin"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" }
  });
}

function base64url(data) {
  const bytes = typeof data === "string"
    ? new TextEncoder().encode(data)
    : new Uint8Array(data);
  let binary = "";
  bytes.forEach(b => binary += String.fromCharCode(b));
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodePem(pem) {
  return Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s/g, "")),
    c => c.charCodeAt(0)
  );
}

async function verifyUser(request) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) throw new Error("Authentication required.");

  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
    FIREBASE_API_KEY,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token })
    }
  );

  if (!response.ok) throw new Error("Invalid login session.");

  const result = await response.json();
  const uid = result.users?.[0]?.localId;

  if (!MEMBERS.includes(uid)) {
    throw new Error("This account is not authorised.");
  }

  return uid;
}

async function googleAccessToken(env) {
  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);

  const header = base64url(JSON.stringify({
    alg: "RS256",
    typ: "JWT"
  }));

  const claim = base64url(JSON.stringify({
    iss: account.client_email,
    scope: [
      "https://www.googleapis.com/auth/firebase.messaging",
      "https://www.googleapis.com/auth/datastore"
    ].join(" "),
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3500
  }));

  const unsigned = header + "." + claim;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    decodePem(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );

  const assertion = unsigned + "." + base64url(signature);

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    }
  );

  if (!response.ok) throw new Error("Google service authentication failed.");

  return (await response.json()).access_token;
}

async function firestore(env, path, token) {
  const url =
    "https://firestore.googleapis.com/v1/projects/" +
    FIREBASE_PROJECT + "/databases/(default)/documents/" + path;

  return fetch(url, {
    headers: { Authorization: "Bearer " + token }
  });
}

async function deleteFirestoreMessage(env, messageId, token) {
  const path =
    "privateRooms/" + ROOM + "/messages/" +
    encodeURIComponent(messageId);

  await fetch(
    "https://firestore.googleapis.com/v1/projects/" +
    FIREBASE_PROJECT + "/databases/(default)/documents/" + path,
    {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token }
    }
  );
}

async function uploadMedia(request, env, uid) {
  const form = await request.formData();
  const file = form.get("file");
  const messageId = String(form.get("messageId") || "");
  const hours = Number(form.get("expiresHours"));

  if (!(file instanceof File)) return json({ error: "No file supplied." }, 400);
  if (!/^[a-zA-Z0-9_-]{10,100}$/.test(messageId)) {
    return json({ error: "Invalid message reference." }, 400);
  }
  if (![24, 48].includes(hours)) {
    return json({ error: "Choose 24 or 48 hours." }, 400);
  }

  const type = file.type || "application/octet-stream";
  const allowed =
    type.startsWith("image/") ||
    type.startsWith("video/") ||
    type.startsWith("audio/");

  if (!allowed) return json({ error: "Unsupported media type." }, 400);

  const limit = type.startsWith("image/")
    ? 12 * 1024 * 1024
    : type.startsWith("video/")
      ? 50 * 1024 * 1024
      : 20 * 1024 * 1024;

  if (file.size > limit) {
    return json({ error: "File exceeds the allowed size." }, 413);
  }

  const mediaId = "media/" + crypto.randomUUID();
  const expiresAt = Date.now() + hours * 60 * 60 * 1000;

  await env.MEDIA.put(mediaId, file.stream(), {
    httpMetadata: { contentType: type },
    customMetadata: {
      owner: uid,
      messageId,
      expiresAt: String(expiresAt),
      expiresHours: String(hours)
    }
  });

  return json({
    success: true,
    mediaId,
    expiresAt: new Date(expiresAt).toISOString()
  });
}


async function downloadMedia(request, env, uid, mediaId) {
  if (!mediaId.startsWith("media/")) return json({ error: "Not found." }, 404);

  const object = await env.MEDIA.get(mediaId);
  if (!object) return json({ error: "Media not found." }, 404);

  const metadata = object.customMetadata || {};

  if (!MEMBERS.includes(uid) || !MEMBERS.includes(metadata.owner)) {
    return json({ error: "Access denied." }, 403);
  }

  const expiresAt = Number(metadata.expiresAt);
  if (!expiresAt || Date.now() >= expiresAt) {
    await env.MEDIA.delete(mediaId);
    return json({ error: "This media has expired." }, 410);
  }

  if (!metadata.messageId) {
    return json({ error: "Media reference missing." }, 404);
  }

  const accessToken = await googleAccessToken(env);
  const messagePath = "privateRooms/" + ROOM + "/messages/" + metadata.messageId;
  const messageResponse = await firestore(env, messagePath, accessToken);

  if (!messageResponse.ok) {
    return json({ error: "Associated message not found." }, 404);
  }

  const message = await messageResponse.json();
  const sender = message.fields?.uid?.stringValue;
  const storedMediaId = message.fields?.mediaId?.stringValue;

  if (sender !== metadata.owner || storedMediaId !== mediaId) {
    return json({ error: "Media ownership could not be verified." }, 403);
  }

  const headers = new Headers(cors);
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(object.body, { headers });
}
async function sendNotification(request, env, uid) {
  const body = await request.json();
  const messageId = String(body.messageId || "");

  if (!/^[a-zA-Z0-9_-]{10,100}$/.test(messageId)) {
    return json({ error: "Invalid message reference." }, 400);
  }

  const accessToken = await googleAccessToken(env);

  const messagePath =
    "privateRooms/" + ROOM + "/messages/" + messageId;

  const messageResponse = await firestore(env, messagePath, accessToken);

  if (!messageResponse.ok) {
    return json({ error: "Message not found." }, 404);
  }

  const message = await messageResponse.json();
  const sender = message.fields?.uid?.stringValue;

  if (sender !== uid) {
    return json({ error: "Not your message." }, 403);
  }

  const recipient = MEMBERS.find(member => member !== uid);

  const deviceResponse = await firestore(
    env,
    "privateRooms/" + ROOM + "/devices/" + recipient,
    accessToken
  );

  if (!deviceResponse.ok) {
    return json({ success: true, notification: "No registered device." });
  }

  const device = await deviceResponse.json();
  const tokens = device.fields?.tokens?.arrayValue?.values || [];
  const validTokens = tokens
    .map(item => item.stringValue)
    .filter(Boolean);

  if (!validTokens.length) {
    return json({ success: true, notification: "No registered device." });
  }

  const results = await Promise.allSettled(
    validTokens.map(token =>
      fetch(
        "https://fcm.googleapis.com/v1/projects/" +
        FIREBASE_PROJECT + "/messages:send",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + accessToken,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message: {
              token,
              data: { kind: "new_message" },
              webpush: {
                headers: { TTL: "3600" },
                fcmOptions: { link: APP_URL }
              }
            }
          })
        }
      )
    )
  );

  const sent = results.filter(
    result => result.status === "fulfilled" && result.value.ok
  ).length;

  return json({ success: true, notificationsSent: sent });
}

async function cleanup(env) {
  const token = await googleAccessToken(env);
  let cursor;
  let deleted = 0;

  for (let page = 0; page < 5; page++) {
  
const listing = await env.MEDIA.list({
  prefix: "media/",
  limit: 1000,
  cursor,
  include: ["customMetadata"]
});


    for (const item of listing.objects) {
      const metadata = item.customMetadata || {};
      const expiry = Number(metadata.expiresAt);

      if (expiry && Date.now() >= expiry) {
        await env.MEDIA.delete(item.key);

        if (metadata.messageId) {
          await deleteFirestoreMessage(env, metadata.messageId, token);
        }

        deleted++;
      }
    }

    if (!listing.truncated) break;
    cursor = listing.cursor;
  }

  return deleted;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    const url = new URL(request.url);

    try {
      if (url.pathname === "/") {
        return json({ platform: "GJW+MIK", status: "running" });
      }

      const uid = await verifyUser(request);

      if (request.method === "POST" && url.pathname === "/media") {
        return await uploadMedia(request, env, uid);
      }

      if (request.method === "GET" && url.pathname.startsWith("/media/")) {
        const mediaId = decodeURIComponent(url.pathname.slice("/media/".length));
        return await downloadMedia(request, env, uid, mediaId);
      }

      if (request.method === "POST" && url.pathname === "/notify") {
        return await sendNotification(request, env, uid);
      }

      return json({ error: "Endpoint not found." }, 404);

    } catch (error) {
      return json({ error: error.message || "Request failed." }, 401);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(cleanup(env));
  }
};
