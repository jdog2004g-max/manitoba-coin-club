import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "moderator",
  "root",
  "support",
  "system",
  "webmaster",
  "president",
  "treasurer",
  "secretary",
  "mcc",
  "manitobacoinclub",
]);

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration missing." }, 500);
    }

    const payload = await req.json().catch(() => null);
    const action = typeof payload?.action === "string" ? payload.action : "";

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const supabaseAnon = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // =========================================================================
    // SIGN UP (Creates individual member account with status = 'pending')
    // =========================================================================
    if (action === "signup") {
      // Anti-spam honeypot & minimum interaction check
      const honeypot = typeof payload?.website === "string" ? payload.website.trim() : "";
      const elapsedMs = typeof payload?.elapsedMs === "number" ? payload.elapsedMs : 5000;
      if (honeypot.length > 0 || elapsedMs < 1500) {
        return jsonResponse(
          { error: "Please take a moment before submitting your registration." },
          400
        );
      }

      const username =
        typeof payload?.username === "string" ? normalizeUsername(payload.username) : "";
      const displayName =
        typeof payload?.displayName === "string" ? payload.displayName.trim() : "";
      const contactEmail =
        typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
      const password = typeof payload?.password === "string" ? payload.password : "";

      if (!USERNAME_RE.test(username)) {
        return jsonResponse(
          {
            error:
              "Username must be 3–30 characters, start with a letter or number, and use only lowercase letters, numbers, dots, hyphens, or underscores.",
          },
          400
        );
      }

      if (RESERVED_USERNAMES.has(username)) {
        return jsonResponse(
          { error: "That username is reserved. Please choose another username." },
          400
        );
      }

      if (displayName.length < 2 || displayName.length > 80) {
        return jsonResponse(
          { error: "Please enter your full name or display name (2–80 characters)." },
          400
        );
      }

      if (contactEmail && !EMAIL_RE.test(contactEmail)) {
        return jsonResponse({ error: "Please enter a valid email address (or leave it blank)." }, 400);
      }

      if (password.length < 8 || password.length > 128) {
        return jsonResponse(
          { error: "Password must be between 8 and 128 characters long." },
          400
        );
      }

      // Check username availability
      const { data: existingUsername } = await supabaseAdmin
        .from("member_profiles")
        .select("user_id")
        .ilike("username", username)
        .maybeSingle();

      if (existingUsername) {
        return jsonResponse(
          { error: "That username is already taken. Please choose a different username." },
          409
        );
      }

      // Generate a collision-free internal auth email so member usernames & contact emails can change freely
      const uniqueSuffix = crypto.randomUUID().slice(0, 8);
      const internalAuthEmail = `u.${username}.${uniqueSuffix}@members.manitobacoinclub.org`;

      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: internalAuthEmail,
        password,
        email_confirm: true,
        user_metadata: {
          username,
          display_name: displayName,
        },
      });

      if (createError || !created.user) {
        return jsonResponse(
          { error: createError?.message || "Could not create account right now." },
          500
        );
      }

      const newUserId = created.user.id;

      const { error: roleErr } = await supabaseAdmin.from("user_roles").insert({
        user_id: newUserId,
        role: "member",
        display_name: displayName,
      });

      if (roleErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: "Could not initialize member role." }, 500);
      }

      const { error: profileErr } = await supabaseAdmin.from("member_profiles").insert({
        user_id: newUserId,
        username,
        display_name: displayName,
        contact_email: contactEmail || null,
        status: "pending",
      });

      if (profileErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        const dupMsg = profileErr.code === "23505"
          ? "That username is already taken. Please choose another."
          : "Could not create member profile.";
        return jsonResponse({ error: dupMsg }, profileErr.code === "23505" ? 409 : 500);
      }

      // Sign in so the member sees their pending approval status screen right away
      const { data: signInData } = await supabaseAnon.auth.signInWithPassword({
        email: internalAuthEmail,
        password,
      });

      return jsonResponse(
        {
          success: true,
          status: "pending",
          username,
          displayName,
          session: signInData.session
            ? {
                access_token: signInData.session.access_token,
                refresh_token: signInData.session.refresh_token,
              }
            : null,
        },
        201
      );
    }

    // =========================================================================
    // LOGIN (By username OR email + password)
    // =========================================================================
    if (action === "login") {
      const identifierRaw =
        typeof payload?.identifier === "string" ? payload.identifier.trim() : "";
      const password = typeof payload?.password === "string" ? payload.password : "";

      if (!identifierRaw || !password) {
        return jsonResponse({ error: "Please enter both your username and password." }, 400);
      }

      let resolvedAuthEmail: string | null = null;
      let profileStatus: string | null = null;
      let resolvedUsername: string | null = null;

      if (identifierRaw.includes("@")) {
        const lowerEmail = identifierRaw.toLowerCase();
        const { data: profileByEmail } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, status")
          .ilike("contact_email", lowerEmail)
          .limit(1)
          .maybeSingle();

        if (profileByEmail?.user_id) {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
            profileByEmail.user_id
          );
          resolvedAuthEmail = authUser?.user?.email ?? null;
          profileStatus = profileByEmail.status;
          resolvedUsername = profileByEmail.username;
        } else {
          // Fallback to direct Supabase Auth email (e.g., Executive Admin email)
          resolvedAuthEmail = lowerEmail;
        }
      } else {
        const normalized = normalizeUsername(identifierRaw);
        const { data: profileByUsername } = await supabaseAdmin
          .from("member_profiles")
          .select("user_id, username, status")
          .ilike("username", normalized)
          .maybeSingle();

        if (profileByUsername?.user_id) {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(
            profileByUsername.user_id
          );
          resolvedAuthEmail = authUser?.user?.email ?? null;
          profileStatus = profileByUsername.status;
          resolvedUsername = profileByUsername.username;
        }
      }

      if (!resolvedAuthEmail) {
        return jsonResponse({ error: "Invalid username or password." }, 401);
      }

      const { data: authData, error: signInError } = await supabaseAnon.auth.signInWithPassword({
        email: resolvedAuthEmail,
        password,
      });

      if (signInError || !authData.session) {
        return jsonResponse({ error: "Invalid username or password." }, 401);
      }

      return jsonResponse(
        {
          success: true,
          username: resolvedUsername,
          status: profileStatus,
          session: {
            access_token: authData.session.access_token,
            refresh_token: authData.session.refresh_token,
          },
        },
        200
      );
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
