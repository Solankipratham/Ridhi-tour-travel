
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!resendApiKey) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const adminEmails = [...new Set(
      (Deno.env.get("ADMIN_EMAIL") ?? "")
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter((value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)),
    )];
    if (adminEmails.length === 0) {
      throw new Error("ADMIN_EMAIL is not configured");
    }

    const body = await req.json();

    const {
      name,
      email,
      phone,
      enquiryType,
      pickup,
      destination,
      travelDate,
      message,
    } = body;

    if (!name || !email) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Name and email are required",
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safePhone = escapeHtml(phone);
    const safeEnquiryType = escapeHtml(enquiryType);
    const safePickup = escapeHtml(pickup);
    const safeDestination = escapeHtml(destination);
    const safeTravelDate = escapeHtml(travelDate);
    const safeMessage = escapeHtml(message);

    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;color:#222">
        <h2 style="color:#0f766e">New Website Enquiry</h2>
        <p>You received a new enquiry from Riddhi Tour & Travels.</p>

        <table style="width:100%;border-collapse:collapse">
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Name</b></td><td style="padding:10px;border:1px solid #ddd">${safeName}</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Email</b></td><td style="padding:10px;border:1px solid #ddd">${safeEmail}</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Phone</b></td><td style="padding:10px;border:1px solid #ddd">${safePhone}</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Enquiry Type</b></td><td style="padding:10px;border:1px solid #ddd">${safeEnquiryType}</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Pickup</b></td><td style="padding:10px;border:1px solid #ddd">${safePickup}</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Destination</b></td><td style="padding:10px;border:1px solid #ddd">${safeDestination}</td></tr>
          <tr><td style="padding:10px;border:1px solid #ddd"><b>Travel Date</b></td><td style="padding:10px;border:1px solid #ddd">${safeTravelDate}</td></tr>
        </table>

        <h3>Message</h3>
        <p style="white-space:pre-wrap">${safeMessage}</p>
      </div>
    `;

    const resendResponse = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Riddhi Tour & Travels <notifications@gymsword.com>",
          to: adminEmails,
          reply_to: email,
          subject: `New Travel Enquiry - ${name}`,
          html: emailHtml,
        }),
      },
    );

    const resendResult = await resendResponse.json();

    if (!resendResponse.ok) {
      console.error("Resend error:", resendResult);

      return new Response(
        JSON.stringify({
          success: false,
          message: "Email delivery failed",
        }),
        {
          status: 502,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Email sent successfully",
        id: resendResult.id,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    console.error("Function error:", error);

    return new Response(
      JSON.stringify({
        success: false,
        message: "Internal server error",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }
});
