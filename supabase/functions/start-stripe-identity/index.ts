import { withSupabase } from "npm:@supabase/server@1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const handler = withSupabase({ auth: "user" }, async (_request, ctx) => {
  const userId = ctx.userClaims?.id;
  const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");

  if (!userId) {
    return Response.json({ error: "Authentication required." }, {
      status: 401,
      headers: corsHeaders,
    });
  }

  if (!stripeSecretKey) {
    console.error("STRIPE_SECRET_KEY is not configured.");
    return Response.json(
      { error: "Identity verification is not configured." },
      { status: 503, headers: corsHeaders },
    );
  }

  const { data: existing, error: existingError } = await ctx.supabaseAdmin
    .from("identity_verifications")
    .select(
      "stripe_session_id, identity_status, session_created_at, updated_at",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (existingError) {
    console.error("Could not read identity verification state.");
    return Response.json({ error: "Could not start verification." }, {
      status: 500,
      headers: corsHeaders,
    });
  }

  if (existing?.identity_status === "verified") {
    return Response.json({ identityStatus: "verified" }, {
      headers: corsHeaders,
    });
  }

  if (
    existing?.identity_status === "needs_retry" &&
    Date.now() - Date.parse(existing.updated_at) < 15 * 60 * 1000
  ) {
    return Response.json(
      {
        error: "Please wait 15 minutes before retrying identity verification.",
      },
      { status: 429, headers: corsHeaders },
    );
  }

  if (
    existing?.identity_status === "pending" &&
    existing.stripe_session_id &&
    existing.session_created_at &&
    Date.now() - Date.parse(existing.session_created_at) < 47 * 60 * 60 * 1000
  ) {
    const existingResponse = await fetch(
      `https://api.stripe.com/v1/identity/verification_sessions/${
        encodeURIComponent(existing.stripe_session_id)
      }`,
      { headers: { Authorization: `Bearer ${stripeSecretKey}` } },
    );

    if (!existingResponse.ok) {
      console.error(
        "Could not retrieve the existing Stripe verification session.",
        existingResponse.status,
      );
      return Response.json({ error: "Could not resume verification." }, {
        status: 502,
        headers: corsHeaders,
      });
    }

    const existingSession = await existingResponse.json();
    if (
      typeof existingSession.url === "string" && existingSession.url.length > 0
    ) {
      return Response.json(
        { url: existingSession.url, identityStatus: "pending" },
        { headers: corsHeaders },
      );
    }

    return Response.json({ identityStatus: "pending" }, {
      headers: corsHeaders,
    });
  }

  const form = new URLSearchParams();
  form.set("type", "document");
  form.set("options[document][require_matching_selfie]", "true");

  const stripeResponse = await fetch(
    "https://api.stripe.com/v1/identity/verification_sessions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `${userId}-${crypto.randomUUID()}`,
      },
      body: form,
    },
  );

  if (!stripeResponse.ok) {
    console.error(
      "Stripe could not create an identity verification session.",
      stripeResponse.status,
    );
    return Response.json({ error: "Could not start verification." }, {
      status: 502,
      headers: corsHeaders,
    });
  }

  const stripeSession = await stripeResponse.json();
  if (
    typeof stripeSession.id !== "string" ||
    typeof stripeSession.url !== "string"
  ) {
    console.error(
      "Stripe returned an incomplete identity verification session.",
    );
    return Response.json({ error: "Could not start verification." }, {
      status: 502,
      headers: corsHeaders,
    });
  }

  const { error: saveError } = await ctx.supabaseAdmin.from(
    "identity_verifications",
  ).upsert(
    {
      user_id: userId,
      stripe_session_id: stripeSession.id,
      identity_status: "pending",
      session_created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  if (saveError) {
    console.error("Could not save identity verification session state.");
    return Response.json({ error: "Could not start verification." }, {
      status: 500,
      headers: corsHeaders,
    });
  }

  return Response.json({ url: stripeSession.url, identityStatus: "pending" }, {
    headers: corsHeaders,
  });
});

Deno.serve((request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, {
      status: 405,
      headers: corsHeaders,
    });
  }

  return handler(request);
});
