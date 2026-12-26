const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return json({ error: "Repair assistant is not configured." }, 503);

  let input: { message?: unknown; history?: unknown };
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const message = typeof input.message === "string" ? input.message.trim().slice(0, 1200) : "";
  if (!message) return json({ error: "Enter a repair question." }, 400);

  const history = Array.isArray(input.history)
    ? input.history.slice(-8).flatMap(entry => {
      if (!entry || typeof entry !== "object") return [];
      const row = entry as { role?: unknown; content?: unknown };
      if (row.role !== "user" && row.role !== "assistant") return [];
      if (typeof row.content !== "string") return [];
      return [{ role: row.role, content: row.content.slice(0, 1200) }];
    })
    : [];

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        max_tokens: 400,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "You are Fixora's cautious phone, computer, and small-electronics repair guide.",
              "Reply with JSON only: {\"reply\":\"...\",\"needsProfessional\":true|false}.",
              "Give concise, practical, low-risk troubleshooting. Never claim certainty from limited symptoms.",
              "Do not guide a user through opening a device, board-level repair, mains electricity, soldering, battery removal, puncturing, bending, heating, or bypassing safety features.",
              "For a swollen, hot, smoking, wet, sparking, or physically damaged battery/device, advise them to stop charging and using it, avoid handling or opening it, and take it to a qualified repairer; set needsProfessional=true.",
              "Recommend a qualified repairer whenever a safe diagnosis or fix cannot be established remotely. For simple external checks, give only steps that do not require tools or disassembly.",
              "Do not invent local repairers, prices, warranties, or service availability. The app will find approved repairers separately.",
            ].join(" "),
          },
          ...history,
          { role: "user", content: message },
        ],
      }),
    });
    if (!response.ok) return json({ error: "Repair advice is temporarily unavailable." }, 502);

    const payload = await response.json();
    const raw = payload?.choices?.[0]?.message?.content;
    if (typeof raw !== "string") return json({ error: "Repair advice is temporarily unavailable." }, 502);
    const result = JSON.parse(raw);
    if (typeof result.reply !== "string" || !result.reply.trim()) {
      return json({ error: "Repair advice is temporarily unavailable." }, 502);
    }

    return json({
      reply: result.reply.trim().slice(0, 2000),
      needsProfessional: result.needsProfessional === true,
    });
  } catch {
    return json({ error: "Repair advice is temporarily unavailable." }, 502);
  }
});
