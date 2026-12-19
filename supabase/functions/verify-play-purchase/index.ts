import "jsr:@supabase/functions-js/edge-runtime.d.ts";
/**
 * Supabase Edge Function: verify-play-purchase
 *
 * Receives purchase data from the Android app after a Google Play purchase.
 * Validates the purchase token with Google Play Developer API, then:
 *   - For `listing_extra_upload`: grants 1 extra listing unlock
 *   - For `highlight_48h`/`highlight_7d`: purchases highlight credits + activates
 *   - For `pro_monthly`/`pro_yearly_cc`: activates PRO subscription + grants 800 highlight credits
 *   - Acknowledges the purchase with Google Play
 *
 * Requires:
 *   - GOOGLE_SERVICE_ACCOUNT_KEY secret (JSON key for Play Developer API)
 *   - SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (auto-provided)
 */

import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Product → action mapping
type ProductAction =
  | { type: "listing_unlock" }
  | { type: "highlight"; duration: "48_hours" | "7_days" }
  | { type: "credit_pack"; credits: number }
  | { type: "subscription"; plan: "monthly" | "yearly" };

const PRODUCT_ACTIONS: Record<string, ProductAction> = {
  listing_extra_upload: { type: "listing_unlock" },
  highlight_48h: { type: "highlight", duration: "48_hours" },
  highlight_7d: { type: "highlight", duration: "7_days" },
  credits_350: { type: "credit_pack", credits: 350 },
  credits_900: { type: "credit_pack", credits: 900 },
  pro_monthly: { type: "subscription", plan: "monthly" },
  pro_yearly_cc: { type: "subscription", plan: "yearly" },
};

// ---------------------------------------------------------------------------
// Google Play Developer API — verify & acknowledge
// ---------------------------------------------------------------------------

interface GoogleAuthToken {
  access_token: string;
  expires_at: number;
}

let cachedToken: GoogleAuthToken | null = null;

async function getGoogleAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expires_at - 60_000) {
    return cachedToken.access_token;
  }

  const keyJson = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
  if (!keyJson) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not configured");

  const key = JSON.parse(keyJson);
  const now = Math.floor(Date.now() / 1000);

  // Build JWT for Google OAuth2
  const header = btoa(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const signInput = `${header}.${payload}`;

  // Import the private key for RS256 signing
  const pemContent = key.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\n/g, "");
  const binaryKey = Uint8Array.from(atob(pemContent), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    binaryKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signInput)
  );

  const base64Sig = btoa(
    String.fromCharCode(...new Uint8Array(signature))
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const jwt = `${header}.${payload}.${base64Sig}`;

  // Exchange JWT for access token
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    throw new Error(`Google OAuth failed: ${err}`);
  }

  const tokenData = await tokenRes.json();
  cachedToken = {
    access_token: tokenData.access_token,
    expires_at: Date.now() + tokenData.expires_in * 1000,
  };

  return cachedToken.access_token;
}

async function verifyPurchase(
  productId: string,
  purchaseToken: string
): Promise<{ valid: boolean; orderId?: string; error?: string }> {
  try {
    const accessToken = await getGoogleAccessToken();
    const packageName = "com.cambiocromos.app";

    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/products/${productId}/tokens/${purchaseToken}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`[verify-play-purchase] Google API error: ${errBody}`);
      return { valid: false, error: `Google API: ${res.status}` };
    }

    const data = await res.json();

    // purchaseState: 0 = purchased, 1 = cancelled, 2 = pending
    if (data.purchaseState !== 0) {
      return { valid: false, error: `Purchase state: ${data.purchaseState}` };
    }

    return { valid: true, orderId: data.orderId };
  } catch (err: any) {
    console.error("[verify-play-purchase] Verification error:", err);
    return { valid: false, error: err.message };
  }
}

async function acknowledgePurchase(
  productId: string,
  purchaseToken: string
): Promise<void> {
  try {
    const accessToken = await getGoogleAccessToken();
    const packageName = "com.cambiocromos.app";

    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/products/${productId}/tokens/${purchaseToken}:acknowledge`;

    await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    console.error("[verify-play-purchase] Acknowledge error:", err);
  }
}

async function verifySubscription(
  subscriptionId: string,
  purchaseToken: string
): Promise<{ valid: boolean; orderId?: string; expiryTimeMillis?: string; error?: string }> {
  try {
    const accessToken = await getGoogleAccessToken();
    const packageName = "com.cambiocromos.app";

    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${subscriptionId}/tokens/${purchaseToken}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`[verify-play-purchase] Google Subscription API error: ${errBody}`);
      return { valid: false, error: `Google Subscription API: ${res.status}` };
    }

    const data = await res.json();
    const expiry = Number(data.expiryTimeMillis || 0);
    const now = Date.now();

    // paymentState: 1 = Payment received, 2 = Free trial
    if (expiry > 0 && expiry < now && data.paymentState !== 1 && data.paymentState !== 2) {
      return { valid: false, error: "Subscription is not active" };
    }

    return {
      valid: true,
      orderId: data.orderId || purchaseToken,
      expiryTimeMillis: data.expiryTimeMillis,
    };
  } catch (err: any) {
    console.error("[verify-play-purchase] Subscription verification error:", err);
    return { valid: false, error: err.message };
  }
}

async function acknowledgeSubscription(
  subscriptionId: string,
  purchaseToken: string
): Promise<void> {
  try {
    const accessToken = await getGoogleAccessToken();
    const packageName = "com.cambiocromos.app";

    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${subscriptionId}/tokens/${purchaseToken}:acknowledge`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ developerPayload: "acknowledged_by_cambiocromos" }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`[verify-play-purchase] Google Subscription Acknowledge failed (${res.status}): ${errBody}`);
    } else {
      console.log(`[verify-play-purchase] Google Subscription acknowledged successfully (${subscriptionId})`);
    }
  } catch (err) {
    console.error("[verify-play-purchase] Acknowledge subscription error:", err);
  }
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    // Authenticate the user via Supabase JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing authorization" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const {
      data: { user },
      error: authError,
    } = await supabaseUser.auth.getUser();

    if (authError || !user) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Parse request body — support both camelCase and snake_case
    const body = await req.json();
    const productId = body.productId || body.product_id;
    const purchaseToken = body.purchaseToken || body.purchase_token;
    const transactionId = body.transactionId || body.transaction_id;

    if (!productId || !purchaseToken) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing productId or purchaseToken" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const action = PRODUCT_ACTIONS[productId];
    if (!action) {
      return new Response(
        JSON.stringify({ ok: false, error: `Unknown product: ${productId}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Subscription handler ────────────────────────────────────────────────
    if (action.type === "subscription") {
      const { data: existingSub } = await supabaseAdmin
        .from("pro_subscriptions")
        .select("id, expires_at")
        .eq("google_purchase_token", purchaseToken)
        .limit(1);

      if (existingSub && existingSub.length > 0) {
        await supabaseAdmin.from("profiles").update({
          is_pro: true,
          pro_expires_at: existingSub[0].expires_at,
        }).eq("id", user.id);

        await acknowledgeSubscription(productId, purchaseToken);

        return new Response(
          JSON.stringify({ ok: true, message: "Already processed" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const subVerification = await verifySubscription(productId, purchaseToken);
      if (!subVerification.valid) {
        return new Response(
          JSON.stringify({ ok: false, error: subVerification.error }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const plan = action.plan || "monthly";
      const defaultDurationDays = plan === "yearly" ? 365 : 30;
      const expiryMs = Number(subVerification.expiryTimeMillis) || (Date.now() + defaultDurationDays * 86400000);
      const expiresAt = new Date(expiryMs).toISOString();
      const paymentId = transactionId || subVerification.orderId || purchaseToken;

      // Upsert pro_subscriptions
      const { error: subError } = await supabaseAdmin
        .from("pro_subscriptions")
        .upsert({
          user_id: user.id,
          plan: plan,
          status: "active",
          payment_provider: "google_play",
          google_purchase_token: purchaseToken,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        }, { onConflict: "google_purchase_token" });

      if (subError) {
        console.error("[verify-play-purchase] Sub insert error:", subError);
        // Fallback: try inserting without onConflict
        await supabaseAdmin.from("pro_subscriptions").insert({
          user_id: user.id,
          plan: plan,
          status: "active",
          payment_provider: "google_play",
          google_purchase_token: purchaseToken,
          expires_at: expiresAt,
        });
      }

      // Update profiles.is_pro
      await supabaseAdmin.from("profiles").update({
        is_pro: true,
        pro_expires_at: expiresAt,
      }).eq("id", user.id);

      // Grant monthly PRO credits (idempotent via payment_events.ls_event_id)
      const subEventKey = `gplay_sub_${paymentId}`;
      const { error: subEventErr } = await supabaseAdmin
        .from("payment_events")
        .insert({
          user_id: user.id,
          event_type: "google_play_subscription",
          ls_event_id: subEventKey,
          payload: { productId, plan, paymentId, expiresAt },
        });

      const subAlreadyCredited = subEventErr?.code === "23505";
      if (!subAlreadyCredited) {
        const { data: monthlyCfg } = await supabaseAdmin
          .from("pro_config")
          .select("value")
          .eq("key", "highlight_credits_monthly")
          .maybeSingle();
        const monthlyCredits = Number((monthlyCfg?.value as any)?.total_credits) || 800;

        await supabaseAdmin.rpc("purchase_highlight_credits" as any, {
          p_user_id: user.id,
          p_amount: monthlyCredits,
          p_source: "pro_grant",
          p_ls_order_id: subEventKey,
        });
      }

      // Acknowledge subscription with Google Play
      await acknowledgeSubscription(productId, purchaseToken);

      // Send confirmation email (non-blocking)
      try {
        const { data: profile } = await supabaseAdmin.from("profiles").select("nickname").eq("id", user.id).single();
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-pro-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            type: "welcome_subscription",
            user_id: user.id,
            email: user.email,
            nickname: profile?.nickname || "",
            plan,
            expires_at: expiresAt,
          }),
        });
      } catch (emailErr) {
        console.warn("[verify-play-purchase] Email error (non-fatal):", emailErr);
      }

      console.info(`[verify-play-purchase] ✓ PRO subscription ${plan} for user ${user.id} (${paymentId})`);

      return new Response(
        JSON.stringify({ ok: true, paymentId, expiresAt }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── In-App Consumable products handler ───────────────────────────────────
    const rawTxnKey = transactionId || purchaseToken;
    const preCheckEventKey = `gplay_${productId}_${rawTxnKey}`;

    // Idempotency check 1: listing_unlock_transactions (for legacy listing_extra_upload)
    if (action.type === "listing_unlock") {
      const { data: existing } = await supabaseAdmin
        .from("listing_unlock_transactions")
        .select("id")
        .eq("payment_id", rawTxnKey)
        .limit(1);

      if (existing && existing.length > 0) {
        return new Response(
          JSON.stringify({ ok: true, message: "Already processed" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Idempotency check 2: payment_events.ls_event_id (covers credit packs, highlights & unlocks)
    const { data: existingPayment } = await supabaseAdmin
      .from("payment_events")
      .select("id")
      .eq("ls_event_id", preCheckEventKey)
      .limit(1);

    if (existingPayment && existingPayment.length > 0) {
      return new Response(
        JSON.stringify({ ok: true, message: "Already processed" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify with Google Play Developer API
    const verification = await verifyPurchase(productId, purchaseToken);
    if (!verification.valid) {
      return new Response(
        JSON.stringify({ ok: false, error: verification.error }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const paymentId = verification.orderId || transactionId || purchaseToken;
    const finalEventKey = `gplay_${productId}_${paymentId}`;

    // Atomic idempotency claim via payment_events UNIQUE(ls_event_id)
    const { error: eventInsertError } = await supabaseAdmin
      .from("payment_events")
      .insert({
        user_id: user.id,
        event_type: `google_play_${action.type}`,
        ls_event_id: finalEventKey,
        payload: {
          productId,
          orderId: verification.orderId || null,
          transactionId: transactionId || null,
          paymentId,
        },
      });

    if (eventInsertError) {
      if (eventInsertError.code === "23505") {
        await acknowledgePurchase(productId, purchaseToken);
        return new Response(
          JSON.stringify({ ok: true, message: "Already processed", paymentId }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      console.error("[verify-play-purchase] payment_events insert error:", eventInsertError);
      return new Response(
        JSON.stringify({ ok: false, error: "Failed to record payment event" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let creditsGranted: number | undefined;
    let newBalance: number | undefined;

    // Grant the product
    if (action.type === "listing_unlock") {
      // Grant 1 extra listing upload
      const { error: grantError } = await supabaseAdmin
        .from("listing_unlock_transactions")
        .insert({
          user_id: user.id,
          unlock_source: "purchase",
          amount: 1,
          payment_id: paymentId,
        });

      if (grantError) {
        console.error("[verify-play-purchase] Grant error:", grantError);
        await supabaseAdmin.from("payment_events").delete().eq("ls_event_id", finalEventKey);
        return new Response(
          JSON.stringify({ ok: false, error: "Failed to grant unlock" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (action.type === "credit_pack") {
      const { data: updatedBalance, error: creditError } = await supabaseAdmin.rpc(
        "purchase_highlight_credits" as any,
        {
          p_user_id: user.id,
          p_amount: action.credits,
          p_source: "google_play",
          p_ls_order_id: paymentId,
        }
      );

      if (creditError) {
        console.error("[verify-play-purchase] Credit pack grant error:", creditError);
        await supabaseAdmin.from("payment_events").delete().eq("ls_event_id", finalEventKey);
        return new Response(
          JSON.stringify({ ok: false, error: "Failed to grant credit pack" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      creditsGranted = action.credits;
      newBalance = typeof updatedBalance === "number" ? updatedBalance : undefined;
    } else if (action.type === "highlight" && action.duration) {
      // Read configured highlight cost from pro_config.credit_economy (aligned with activate_highlight)
      const { data: econCfg } = await supabaseAdmin
        .from("pro_config")
        .select("value")
        .eq("key", "credit_economy")
        .maybeSingle();
      const econVal = (econCfg?.value as Record<string, unknown>) || {};
      const creditAmount =
        action.duration === "48_hours"
          ? Number(econVal.highlight_48h_credits) || 75
          : Number(econVal.highlight_7d_credits) || 200;

      const { data: updatedBalance, error: creditError } = await supabaseAdmin.rpc(
        "purchase_highlight_credits" as any,
        {
          p_user_id: user.id,
          p_amount: creditAmount,
          p_source: "google_play",
          p_ls_order_id: paymentId,
        }
      );

      if (creditError) {
        console.error("[verify-play-purchase] Credit grant error:", creditError);
        await supabaseAdmin.from("payment_events").delete().eq("ls_event_id", finalEventKey);
        return new Response(
          JSON.stringify({ ok: false, error: "Failed to grant highlight credits" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      creditsGranted = creditAmount;
      newBalance = typeof updatedBalance === "number" ? updatedBalance : undefined;
    }

    // Acknowledge the purchase with Google
    await acknowledgePurchase(productId, purchaseToken);

    console.info(
      `[verify-play-purchase] ✓ ${productId} for user ${user.id} (${paymentId})`
    );

    return new Response(
      JSON.stringify({
        ok: true,
        paymentId,
        ...(creditsGranted !== undefined ? { credits_granted: creditsGranted } : {}),
        ...(newBalance !== undefined ? { new_balance: newBalance } : {}),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[verify-play-purchase] Unhandled error:", err);
    return new Response(
      JSON.stringify({ ok: false, error: err.message || "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
