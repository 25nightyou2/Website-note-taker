const AI_KEY_STORAGE = 'claude-api-key';

async function callClaude(apiKey, messages, maxTokens) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: maxTokens,
      messages,
    }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson?.error?.message ?? `HTTP ${res.status}`);
  }

  const json = await res.json();
  return (json.content?.[0]?.text ?? '').trim();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'ASK_AI') {
    (async () => {
      try {
        const stored = await chrome.storage.local.get(AI_KEY_STORAGE);
        const apiKey = stored?.[AI_KEY_STORAGE];
        if (!apiKey) { sendResponse({ ok: false, error: 'NO_KEY' }); return; }

        const reply = await callClaude(apiKey, [{
          role: 'user',
          content: `Here is the text I highlighted:\n"${message.selectedText}"\n\n${message.prompt}`,
        }], 512);

        sendResponse({ ok: true, reply });
      } catch (e) {
        sendResponse({ ok: false, error: e.message });
      }
    })();
    return true;
  }

  if (message.type === 'GENERATE_SUMMARY') {
    (async () => {
      try {
        const stored = await chrome.storage.local.get(AI_KEY_STORAGE);
        const apiKey = stored?.[AI_KEY_STORAGE];
        if (!apiKey) { sendResponse({ ok: false, error: 'NO_KEY' }); return; }

        const summary = await callClaude(apiKey, [{
          role: 'user',
          content: `Summarize the following note in one short sentence (at most 18 words). Reply with ONLY the sentence, no extra text.\n\nHighlighted text: "${message.selectedText}"\nNote: ${message.note}`,
        }], 64);

        sendResponse({ ok: true, summary });
      } catch (e) {
        sendResponse({ ok: false, error: e.message });
      }
    })();
    return true;
  }

  return false;
});
