exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: 'Method Not Allowed' };
  }

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }

  const { coachName, niche, clientName, clientGoal, sessionNotes, extraContext } = body;

  const prompt = `You are an expert coaching assistant. Based on the session notes below, generate 5 post-session outputs for the coach.

COACH: ${coachName || 'the coach'}
NICHE: ${niche || 'coaching'}
CLIENT: ${clientName || 'the client'}
CLIENT GOAL: ${clientGoal || 'not specified'}
SESSION NOTES: ${sessionNotes}
${extraContext ? `EXTRA CONTEXT: ${extraContext}` : ''}

Generate exactly these 5 outputs. Return ONLY valid JSON — no markdown, no explanation, no extra text.

{
  "recap_email": "A warm, professional session recap email from the coach to ${clientName || 'the client'}. Subject line on first line prefixed with 'Subject: '. Then blank line, then the full email body. 3-4 paragraphs. End with a clear action item and next session reminder. Sign off as ${coachName || 'the coach'}.",
  "day2_checkin": "A short, personal check-in message (WhatsApp/text style). 3-5 sentences max. Reference something specific from the session. Warm but not over the top. No subject line needed.",
  "presession_brief": "A pre-session briefing note the coach reads 30 min before the NEXT call. Format: '--- PRE-SESSION BRIEF ---' then sections: WHERE WE LEFT OFF (2-3 sentences), OPEN ACTION ITEMS (bullet list), WHAT TO WATCH FOR (1-2 sentences based on patterns from notes), RECOMMENDED OPENING QUESTION (one specific question to ask). Keep it punchy — this is for the coach to scan quickly.",
  "action_items": ["action item 1", "action item 2", "action item 3"],
  "internal_notes": "Private coach notes. What the coach observed. Patterns, blockers, emotional state, what's working, what's not. 3-5 bullet points. Honest and direct — this is never shared with the client."
}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return { statusCode: 500, headers, body: JSON.stringify({ error: `API error: ${err}` }) };
    }

    const data = await response.json();
    const text = data.content[0].text.trim();

    // Parse and validate JSON
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Try to extract JSON from response
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        return { statusCode: 500, headers, body: JSON.stringify({ error: 'Failed to parse AI response' }) };
      }
    }

    return { statusCode: 200, headers, body: JSON.stringify(parsed) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) };
  }
};
