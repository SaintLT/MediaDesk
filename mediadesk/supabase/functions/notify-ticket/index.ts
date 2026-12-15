// MediaDesk — notify-ticket Edge Function.
// Sends a department-scoped email to active administrators after a ticket is created.
// Required Supabase Function secrets: RESEND_API_KEY, NOTIFICATION_FROM_EMAIL.
// Optional secret: MEDIADESK_APP_URL.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("NOTIFICATION_FROM_EMAIL");

  if (!url || !anonKey || !serviceKey) return json({ error: "Notification service is not configured." }, 500);
  if (!resendKey || !fromEmail) return json({ error: "Email delivery is not configured. Add RESEND_API_KEY and NOTIFICATION_FROM_EMAIL." }, 503);

  const authorization = req.headers.get("Authorization") ?? "";
  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Not signed in." }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const ticketId = String(body.ticket_id ?? "");
  if (!UUID_RE.test(ticketId)) return json({ error: "A valid ticket ID is required." }, 400);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: ticket, error: ticketError } = await admin
    .from("tickets")
    .select("id, ticket_number, title, description, priority, due_date, event_date, requester_id, service_department_id, category_id")
    .eq("id", ticketId)
    .maybeSingle();

  if (ticketError || !ticket) return json({ error: "Ticket not found." }, 404);
  if (ticket.requester_id !== authData.user.id) return json({ error: "You can only request notifications for tickets you submitted." }, 403);

  const [requesterResult, departmentResult, categoryResult, adminsResult, sentResult] = await Promise.all([
    admin.from("profiles").select("full_name, email").eq("id", ticket.requester_id).maybeSingle(),
    admin.from("departments").select("name").eq("id", ticket.service_department_id).maybeSingle(),
    admin.from("ticket_categories").select("name").eq("id", ticket.category_id).maybeSingle(),
    admin.from("profiles").select("id, full_name, email").eq("department_id", ticket.service_department_id).eq("role", "administrator").eq("is_active", true),
    admin.from("ticket_notification_logs").select("recipient_email").eq("ticket_id", ticket.id).eq("delivery_status", "sent"),
  ]);

  if (adminsResult.error) return json({ error: "Could not identify the department administrators." }, 500);
  const departmentName = departmentResult.data?.name ?? "Support";
  const requesterName = requesterResult.data?.full_name ?? "A MediaDesk user";
  const requesterEmail = requesterResult.data?.email ?? authData.user.email ?? "Not available";
  const categoryName = categoryResult.data?.name ?? "General request";
  const appUrl = (Deno.env.get("MEDIADESK_APP_URL") ?? "https://media-desk-saint-e7e9.vercel.app").replace(/\/$/, "");
  const ticketUrl = `${appUrl}/tickets/${ticket.id}`;

  const alreadySent = new Set((sentResult.data ?? []).map((row: { recipient_email: string }) => row.recipient_email.toLowerCase()));
  const recipientMap = new Map<string, { id: string; full_name: string | null; email: string }>();
  for (const person of adminsResult.data ?? []) {
    if (person.email) recipientMap.set(person.email.toLowerCase(), person as { id: string; full_name: string | null; email: string });
  }
  const recipients = Array.from(recipientMap.values()).filter(
    (person) => !alreadySent.has(person.email.toLowerCase())
  );

  if (recipients.length === 0) {
    return json({ sent: 0, failed: 0, skipped: true, reason: "No new active department administrators to notify." });
  }

  const subject = `New ${departmentName} support ticket — ${ticket.ticket_number}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#172033">
      <div style="background:#101b33;color:#fff;padding:24px;border-radius:14px 14px 0 0">
        <p style="margin:0 0 8px;color:#9bbcff;font-size:12px;text-transform:uppercase;letter-spacing:2px">MediaDesk notification</p>
        <h1 style="margin:0;font-size:22px">New ${escapeHtml(departmentName)} support ticket</h1>
      </div>
      <div style="border:1px solid #e5e9f0;border-top:0;padding:24px;border-radius:0 0 14px 14px">
        <p>A new ticket has been submitted and is waiting for your department's review.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:8px 0;color:#667085">Ticket</td><td style="padding:8px 0;font-weight:bold">${escapeHtml(ticket.ticket_number)}</td></tr>
          <tr><td style="padding:8px 0;color:#667085">Subject</td><td style="padding:8px 0">${escapeHtml(ticket.title)}</td></tr>
          <tr><td style="padding:8px 0;color:#667085">Category</td><td style="padding:8px 0">${escapeHtml(categoryName)}</td></tr>
          <tr><td style="padding:8px 0;color:#667085">Priority</td><td style="padding:8px 0">${escapeHtml(ticket.priority)}</td></tr>
          <tr><td style="padding:8px 0;color:#667085">Requested by</td><td style="padding:8px 0">${escapeHtml(requesterName)} (${escapeHtml(requesterEmail)})</td></tr>
          <tr><td style="padding:8px 0;color:#667085">Due date</td><td style="padding:8px 0">${escapeHtml(ticket.due_date)}</td></tr>
          <tr><td style="padding:8px 0;color:#667085">Event date</td><td style="padding:8px 0">${escapeHtml(ticket.event_date)}</td></tr>
        </table>
        <p style="margin:20px 0;color:#475467;line-height:1.5">${escapeHtml(ticket.description).slice(0, 1200)}</p>
        <a href="${escapeHtml(ticketUrl)}" style="display:inline-block;background:#2864dc;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:bold">View ticket in MediaDesk</a>
        <p style="font-size:12px;color:#98a2b3;margin-top:24px">This is an automated notification. Please sign in to MediaDesk to manage the request.</p>
      </div>
    </div>`;

  let sent = 0;
  let failed = 0;
  for (const person of recipients as Array<{ id: string; full_name: string | null; email: string }>) {
    let status: "sent" | "failed" = "failed";
    let providerMessageId: string | null = null;
    let errorMessage: string | null = null;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [person.email],
          subject,
          html,
          text: [
            `New ${departmentName} support ticket: ${ticket.ticket_number}`,
            `Subject: ${ticket.title}`,
            `Category: ${categoryName}`,
            `Priority: ${ticket.priority}`,
            `Requested by: ${requesterName} (${requesterEmail})`,
            `Due date: ${ticket.due_date}`,
            `Event date: ${ticket.event_date}`,
            `Open ticket: ${ticketUrl}`,
          ].join("\n"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message ?? result.error ?? `Email provider returned ${response.status}.`);
      status = "sent";
      providerMessageId = result.id ?? null;
      sent += 1;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : "Email delivery failed.";
      failed += 1;
    }

    await admin.from("ticket_notification_logs").insert({
      ticket_id: ticket.id,
      service_department_id: ticket.service_department_id,
      recipient_email: person.email,
      delivery_status: status,
      provider_message_id: providerMessageId,
      error_message: errorMessage,
    });
  }

  return json({ sent, failed, skipped: false });
});
