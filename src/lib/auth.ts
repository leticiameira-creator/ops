export const OPS_SESSION_COOKIE = "ops_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 dias

const HostUint8Array = new TextEncoder().encode("").constructor as new (
  length: number,
) => Uint8Array;

export interface OpsSessionPayload {
  email: string;
  iat: number;
  exp: number;
}

function getAuthSecret(): string {
  return process.env.OPS_AUTH_SECRET?.trim() ?? "";
}

function toHostBytes(bytes: Uint8Array): Uint8Array {
  const copy = new HostUint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodeBase64Url(input: string): Uint8Array | null {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new HostUint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyBytes = encoder.encode(secret);
  return crypto.subtle.importKey(
    "raw",
    toHostBytes(keyBytes) as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(email: string): Promise<string> {
  const secret = getAuthSecret();
  if (!secret) {
    throw new Error("OPS_AUTH_SECRET não configurada no servidor.");
  }

  const now = Date.now();
  const payload: OpsSessionPayload = {
    email: email.trim().toLowerCase(),
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS * 1000,
  };

  const encoder = new TextEncoder();
  const payloadB64 = encodeBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    toHostBytes(encoder.encode(payloadB64)) as BufferSource,
  );
  const sigB64 = encodeBase64Url(new Uint8Array(sigBuffer));

  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
): Promise<OpsSessionPayload | null> {
  if (!token) return null;

  const secret = getAuthSecret();
  if (!secret) return null;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (sigB64.includes(".")) return null;

  const sigBytes = decodeBase64Url(sigB64);
  const payloadBytes = decodeBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return null;

  try {
    const encoder = new TextEncoder();
    const key = await importHmacKey(secret);
    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      toHostBytes(sigBytes) as BufferSource,
      toHostBytes(encoder.encode(payloadB64)) as BufferSource,
    );
    if (!isValid) return null;

    const decodedText = new TextDecoder().decode(payloadBytes);
    const parsed = JSON.parse(decodedText) as Partial<OpsSessionPayload>;

    if (
      typeof parsed.email !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.iat !== "number"
    ) {
      return null;
    }

    if (Date.now() >= parsed.exp) {
      return null;
    }

    return {
      email: parsed.email,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto) {
    return forwardedProto === "https";
  }
  return request.url.startsWith("https://");
}
