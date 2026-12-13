import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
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
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration missing." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Missing authorization token." }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Verify caller identity from JWT
    const {
      data: { user: caller },
      error: userError,
    } = await supabaseAdmin.auth.getUser(token);

    if (userError || !caller) {
      return jsonResponse({ error: "Invalid or expired session." }, 401);
    }

    // 2. Verify caller has 'admin' role in public.user_roles
    const { data: callerRole, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id)
      .maybeSingle();

    if (roleError || callerRole?.role !== "admin") {
      return jsonResponse({ error: "Forbidden: administrator privileges required." }, 403);
    }

    // 3. Validate requested new password
    const payload = await req.json().catch(() => null);
    const newPassword =
      typeof payload?.newPassword === "string" ? payload.newPassword.trim() : "";

    if (newPassword.length < 8 || newPassword.length > 128) {
      return jsonResponse(
        { error: "New password must be between 8 and 128 characters." },
        400
      );
    }

    // 4. Resolve shared member account UUID (from secret override or user_roles table)
    let memberUserId = Deno.env.get("MEMBER_ACCOUNT_USER_ID")?.trim() || "";

    if (!memberUserId) {
      const { data: memberRow, error: memberLookupError } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "member")
        .limit(1)
        .maybeSingle();

      if (memberLookupError || !memberRow?.user_id) {
        return jsonResponse(
          {
            error:
              "Shared member account not found. Create the member account in Supabase Auth and assign role='member' in public.user_roles.",
          },
          404
        );
      }

      memberUserId = memberRow.user_id;
    }

    // Safety guard: never allow updating an admin account through this endpoint
    if (memberUserId === caller.id) {
      return jsonResponse(
        { error: "Configuration error: target account matches current admin." },
        400
      );
    }

    // 5. Update shared member account password via Supabase Admin API
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      memberUserId,
      { password: newPassword }
    );

    if (updateError) {
      return jsonResponse({ error: updateError.message }, 500);
    }

    return jsonResponse(
      {
        success: true,
        message: "Shared member password updated successfully.",
        updatedAt: new Date().toISOString(),
      },
      200
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
