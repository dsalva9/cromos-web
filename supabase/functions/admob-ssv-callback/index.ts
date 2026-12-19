import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ── Google AdMob key cache ──────────────────────────────────────────
interface AdMobKey {
  keyId: number;
  pem: string;
  base64: string;
}

let cachedKeys: AdMobKey[] = [];
let cachedAt = 0;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

async function fetchGoogleKeys(forceRefresh = false): Promise<AdMobKey[]> {
  if (!forceRefresh && cachedKeys.length > 0 && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedKeys;
  }
  const res = await fetch(
    "https://www.gstatic.com/admob/reward/verifier-keys.json"
  );
  if (!res.ok) throw new Error(`Failed to fetch AdMob keys: ${res.status}`);
  const json = await res.json();
  cachedKeys = json.keys as AdMobKey[];
  cachedAt = Date.now();
  return cachedKeys;
}

// ── Helpers ─────────────────────────────────────────────────────────
function base64UrlDecode(input: string): Uint8Array {
  // Convert base64url → standard base64
  let b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  // Pad
  while (b64.length % 4 !== 0) b64 += "=";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Convert an ASN.1 DER-encoded ECDSA signature to IEEE P1363 format.
 * Google AdMob sends DER but crypto.subtle.verify expects P1363 (raw r||s).
 * For P-256: output is exactly 64 bytes (32 for r + 32 for s).
 */
function derToP1363(der: Uint8Array, byteLength = 32): Uint8Array {
  // DER structure: 0x30 [total-len] 0x02 [r-len] [r-bytes] 0x02 [s-len] [s-bytes]
  let offset = 0;
  if (der[offset++] !== 0x30) throw new Error("Invalid DER: missing SEQUENCE");
  // Read sequence length (may be 1 or 2 bytes)
  let seqLen = der[offset++];
  if (seqLen & 0x80) {
    // Long form — skip length bytes (very rare for P-256)
    const lenBytes = seqLen & 0x7f;
    offset += lenBytes;
  }

  function readInteger(): Uint8Array {
    if (der[offset++] !== 0x02) throw new Error("Invalid DER: missing INTEGER");
    const len = der[offset++];
    const value = der.slice(offset, offset + len);
    offset += len;
    return value;
  }

  const r = readInteger();
  const s = readInteger();

  // Pad or trim r and s to exactly byteLength bytes
  function padOrTrim(value: Uint8Array): Uint8Array {
    if (value.length === byteLength) return value;
    if (value.length > byteLength) {
      // Leading zero byte from DER (positive integer padding) — trim
      return value.slice(value.length - byteLength);
    }
    // Pad with leading zeros
    const padded = new Uint8Array(byteLength);
    padded.set(value, byteLength - value.length);
    return padded;
  }

  const result = new Uint8Array(byteLength * 2);
  result.set(padOrTrim(r), 0);
  result.set(padOrTrim(s), byteLength);
  return result;
}

async function verifySignature(
  reqUrl: string,
  url: URL,
): Promise<boolean> {
  const keyIdStr = url.searchParams.get("key_id");
  const signatureParam = url.searchParams.get("signature");

  if (!keyIdStr || !signatureParam) {
    console.error("[SSV] Missing key_id or signature");
    return false;
  }

  const keyId = Number(keyIdStr);

  // CRITICAL: Use the RAW query string from the request URL, NOT url.search.
  // The WHATWG URL parser may normalize percent-encoding (e.g., %C3%A9 → %c3%a9)
  // which would change the message content and invalidate the signature.
  const qsStart = reqUrl.indexOf("?");
  if (qsStart === -1) {
    console.error("[SSV] No query string found in raw URL");
    return false;
  }
  const rawQs = reqUrl.substring(qsStart + 1);
  const sigIndex = rawQs.indexOf("&signature=");
  if (sigIndex === -1) {
    console.error("[SSV] Could not find &signature= in query string");
    return false;
  }
  const message = rawQs.substring(0, sigIndex);
  console.log(`[SSV] key_id=${keyId}, message length=${message.length}`);

  const encodedMessage = new TextEncoder().encode(message);
  const derSignature = base64UrlDecode(signatureParam);

  let signatureBytes: Uint8Array;
  try {
    signatureBytes = derToP1363(derSignature);
  } catch (derErr) {
    console.error(`[SSV] DER conversion failed: ${derErr}`);
    return false;
  }

  // Try to verify, refreshing keys once if key_id is unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    const keys = await fetchGoogleKeys(attempt > 0);
    const keyData = keys.find((k) => k.keyId === keyId);

    if (!keyData) {
      if (attempt === 0) {
        console.warn(`[SSV] Unknown key_id ${keyId}, refreshing keys…`);
        continue;
      }
      console.error(`[SSV] Unknown key_id ${keyId} after refresh`);
      return false;
    }

    // Import the SPKI DER key
    const derBytes = base64UrlDecode(keyData.base64);
    const cryptoKey = await crypto.subtle.importKey(
      "spki",
      derBytes,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      signatureBytes,
      encodedMessage
    );

    console.log(`[SSV] Verification result: ${valid} (key_id=${keyId}, attempt=${attempt})`);
    return valid;
  }

  return false;
}

// ── Main handler ────────────────────────────────────────────────────
Deno.serve(async (req) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Only GET allowed (Google sends GET callbacks)
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    const url = new URL(req.url);

    // AdMob console "Verify" button sends test callbacks with placeholder data.
    // These may not carry a verifiable signature, so we return 200 to pass the check.
    // Real callbacks have real ad_unit IDs (not "1234567890").
    const adUnit = url.searchParams.get("ad_unit");
    const txnId = url.searchParams.get("transaction_id");
    if (adUnit === "1234567890" || txnId === "123456789") {
      console.log("[SSV] AdMob console test callback detected — returning 200");
      return new Response("OK (test)", { status: 200, headers: corsHeaders });
    }

    // 1. Verify ECDSA signature (pass raw URL to preserve percent-encoding)
    const valid = await verifySignature(req.url, url);
    if (!valid) {
      console.error("[SSV] Signature verification failed");
      return new Response("Signature verification failed", {
        status: 403,
        headers: corsHeaders,
      });
    }

    // 2. Extract params
    const userId =
      url.searchParams.get("user_id") ??
      url.searchParams.get("custom_data") ??
      null;
    const transactionId = url.searchParams.get("transaction_id") ?? null;

    if (!userId) {
      // AdMob test callbacks don't include user_id — return 200 so the test passes
      console.warn("[SSV] No user_id / custom_data — likely a test callback");
      return new Response("OK (no user)", { status: 200, headers: corsHeaders });
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(userId)) {
      console.warn(`[SSV] Non-UUID user_id (${userId}) — ignoring cleanly`);
      return new Response("OK (ignored)", { status: 200, headers: corsHeaders });
    }

    console.log(
      `[SSV] Verified callback for user=${userId}, txn=${transactionId}`
    );

    // 3. Call RPC with service role
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data, error } = await supabase.rpc("earn_rewarded_ad_credits", {
      p_user_id: userId,
      p_transaction_id: transactionId,
    });

    if (error) {
      const msg = error.message ?? "";
      if (
        msg.includes("rate_limited") ||
        msg.includes("daily_limit_reached") ||
        msg.includes("max_ad_balance_reached")
      ) {
        console.warn(`[SSV] Limit hit for user=${userId}: ${msg}`);
        return new Response("OK", { status: 200, headers: corsHeaders });
      }
      console.error(`[SSV] RPC error: ${JSON.stringify(error)}`);
      return new Response("Internal Server Error", {
        status: 500,
        headers: corsHeaders,
      });
    }

    console.log(`[SSV] Success for user=${userId}: ${JSON.stringify(data)}`);
    return new Response("OK", { status: 200, headers: corsHeaders });
  } catch (err) {
    console.error(`[SSV] Unexpected error: ${err}`);
    return new Response("Internal Server Error", {
      status: 500,
      headers: corsHeaders,
    });
  }
});
