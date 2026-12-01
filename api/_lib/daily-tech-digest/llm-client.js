/**
 * ============================================================================
 * Multi-Provider LLM Client with Automatic Failover & Token Telemetry
 * Supports:
 *   1. Gemini API (GEMINI_API_KEY) — recommended primary
 *   2. OpenRouter / Vercel AI Gateway (OPENROUTER_API_KEY / AI_GATEWAY_API_KEY)
 *   3. OpenAI API (OPENAI_API_KEY)
 *   4. Anthropic API (ANTHROPIC_API_KEY)
 * ============================================================================
 */

function stripCodeFences(text) {
  const trimmed = String(text || '').trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function getConfiguredProviders() {
  const providers = [];

  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    const geminiKey = process.env.GEMINI_API_KEY.trim();
    const preferredModel = (process.env.GEMINI_MODEL || '').trim();
    const geminiModels = Array.from(
      new Set([
        preferredModel,
        'gemini-3.8-flash',
        'gemini-flash-latest',
        'gemini-flash-lite-latest',
        'gemini-3.5-flash-lite'
      ].filter(Boolean))
    );
    for (const model of geminiModels) {
      providers.push({
        name: 'gemini',
        model,
        apiKey: geminiKey
      });
    }
  }

  if (process.env.AI_GATEWAY_API_KEY && process.env.AI_GATEWAY_API_KEY.trim()) {
    providers.push({
      name: 'ai_gateway',
      model: (process.env.AI_GATEWAY_MODEL || 'google/gemini-2.5-flash').trim(),
      apiKey: process.env.AI_GATEWAY_API_KEY.trim(),
      baseUrl: (process.env.AI_GATEWAY_BASE_URL || 'https://ai-gateway.vercel.sh/v1').replace(/\/+$/, '')
    });
  }

  if (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY.trim()) {
    providers.push({
      name: 'openrouter',
      model: (process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash').trim(),
      apiKey: process.env.OPENROUTER_API_KEY.trim(),
      baseUrl: 'https://openrouter.ai/api/v1'
    });
  }

  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim()) {
    providers.push({
      name: 'openai',
      model: (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim(),
      apiKey: process.env.OPENAI_API_KEY.trim(),
      baseUrl: 'https://api.openai.com/v1'
    });
  }

  if (process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim()) {
    providers.push({
      name: 'anthropic',
      model: (process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514').trim(),
      apiKey: process.env.ANTHROPIC_API_KEY.trim()
    });
  }

  return providers;
}

async function callGemini({ apiKey, model, systemPrompt, userPrompt, temperature = 0.25, maxTokens = 8192 }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      responseMimeType: 'application/json'
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 50000);
  let resp;
  try {
    resp = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } finally {
    clearTimeout(timer);
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = (data.error && data.error.message) || `HTTP ${resp.status}`;
    const err = new Error(`Gemini (${model}) error: ${msg}`);
    err.httpStatus = resp.status;
    throw err;
  }

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text) throw new Error(`Gemini (${model}) returned empty content.`);

  return {
    text,
    model: `gemini:${model}`,
    tokensInput: Number(data.usageMetadata?.promptTokenCount || 0),
    tokensOutput: Number(data.usageMetadata?.candidatesTokenCount || 0)
  };
}

async function callOpenAICompatible({ name, apiKey, model, baseUrl, systemPrompt, userPrompt, temperature = 0.25, maxTokens = 8192 }) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`
  };
  if (name === 'openrouter') {
    headers['HTTP-Referer'] = 'https://sarojparajuli.com.np';
    headers['X-Title'] = 'Saroj Parajuli Daily Tech Desk';
  }

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = (data.error && data.error.message) || `HTTP ${resp.status}`;
    throw new Error(`${name} (${model}) error: ${msg}`);
  }

  const text = data.choices?.[0]?.message?.content || '';
  if (!text) throw new Error(`${name} (${model}) returned empty content.`);

  return {
    text,
    model: `${name}:${model}`,
    tokensInput: Number(data.usage?.prompt_tokens || 0),
    tokensOutput: Number(data.usage?.completion_tokens || 0)
  };
}

async function callAnthropic({ apiKey, model, systemPrompt, userPrompt, temperature = 0.25, maxTokens = 8192 }) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }]
    })
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = (data.error && data.error.message) || `HTTP ${resp.status}`;
    throw new Error(`Anthropic (${model}) error: ${msg}`);
  }

  const text = Array.isArray(data.content)
    ? data.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
    : '';
  if (!text) throw new Error(`Anthropic (${model}) returned empty content.`);

  return {
    text,
    model: `anthropic:${model}`,
    tokensInput: Number(data.usage?.input_tokens || 0),
    tokensOutput: Number(data.usage?.output_tokens || 0)
  };
}

/**
 * Generates strict JSON from configured LLM providers with automatic retry & failover.
 */
async function generateJson({ systemPrompt, userPrompt, temperature = 0.25, maxTokens = 8192 }) {
  const providers = getConfiguredProviders();
  if (providers.length === 0) {
    const err = new Error('No AI provider API key configured. Set GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, OPENROUTER_API_KEY, or AI_GATEWAY_API_KEY.');
    err.code = 'NO_LLM_KEY';
    throw err;
  }

  const errors = [];

  for (const provider of providers) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        let rawResult;
        if (provider.name === 'gemini') {
          rawResult = await callGemini({ ...provider, systemPrompt, userPrompt, temperature, maxTokens });
        } else if (provider.name === 'anthropic') {
          rawResult = await callAnthropic({ ...provider, systemPrompt, userPrompt, temperature, maxTokens });
        } else {
          rawResult = await callOpenAICompatible({ ...provider, systemPrompt, userPrompt, temperature, maxTokens });
        }

        const cleaned = stripCodeFences(rawResult.text);
        const parsed = JSON.parse(cleaned);

        return {
          json: parsed,
          model: rawResult.model,
          tokensInput: rawResult.tokensInput,
          tokensOutput: rawResult.tokensOutput
        };
      } catch (err) {
        errors.push(`[${provider.name}:${provider.model}#${attempt}] ${err.message}`);
        // Fast-failover to next model immediately on capacity (503), quota (429), or retired model (404)
        if (err.httpStatus === 503 || err.httpStatus === 429 || err.httpStatus === 404 || err.httpStatus === 400) {
          break;
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1200 * attempt));
        }
      }
    }
  }

  throw new Error(`All configured AI providers failed: ${errors.join(' | ')}`);
}

module.exports = {
  getConfiguredProviders,
  generateJson
};
