/**
 * Minimal DeepSeek chat-completions client.
 *
 * The endpoint is OpenAI-compatible, so this is deliberately thin: one POST,
 * bounded retries, and usage accounting. No SDK dependency.
 *
 * Note the model IDs: `deepseek-chat` and `deepseek-reasoner` were retired on
 * 2026-07-24. Current IDs are `deepseek-v4-pro`, `deepseek-v4-flash` and
 * `deepseek-v4-flash-vision-exp`.
 */

const DEFAULT_BASE_URL = 'https://api.deepseek.com';

/** USD per 1M tokens, {offPeak, peak}. Source: DeepSeek models & pricing. */
const PRICES = {
  'deepseek-v4-pro': {
    cacheHit: { off: 0.022, peak: 0.044 },
    cacheMiss: { off: 0.66, peak: 1.32 },
    output: { off: 1.98, peak: 3.96 }
  },
  'deepseek-v4-flash': {
    cacheHit: { off: 0.007, peak: 0.014 },
    cacheMiss: { off: 0.22, peak: 0.44 },
    output: { off: 0.66, peak: 1.32 }
  }
};

/** Peak hours are 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday. */
export function isPeak(date = new Date()) {
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  const h = date.getUTCHours();
  return (h >= 1 && h < 4) || (h >= 6 && h < 10);
}

export function priceOf(model, usage, at = new Date()) {
  const table = PRICES[model];
  if (!table) return 0;
  const band = isPeak(at) ? 'peak' : 'off';
  const hit = usage.prompt_cache_hit_tokens || 0;
  const miss = usage.prompt_cache_miss_tokens != null
    ? usage.prompt_cache_miss_tokens
    : Math.max(0, (usage.prompt_tokens || 0) - hit);
  const out = usage.completion_tokens || 0;
  return (
    (hit / 1e6) * table.cacheHit[band] +
    (miss / 1e6) * table.cacheMiss[band] +
    (out / 1e6) * table.output[band]
  );
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class DeepSeek {
  constructor({ apiKey, model = 'deepseek-v4-pro', baseUrl, timeoutMs = 180000, maxRetries = 4, log = () => {} }) {
    if (!apiKey) throw new Error('DEEPSEEK_API_KEY is not set');
    this.apiKey = apiKey;
    this.model = model;
    this.endpoint = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '') + '/chat/completions';
    this.timeoutMs = timeoutMs;
    this.maxRetries = maxRetries;
    this.log = log;
    // `thinking` is optional and unnecessary for translation. If the model
    // rejects the field we drop it for the rest of the run rather than
    // failing every request.
    this.sendThinking = true;
    this.usage = { prompt_tokens: 0, completion_tokens: 0, prompt_cache_hit_tokens: 0, requests: 0, cost: 0 };
  }

  async complete({ system, user, maxTokens = 8192, temperature = 0.2 }) {
    let lastErr;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const body = {
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ],
        temperature,
        max_tokens: maxTokens,
        stream: false
      };
      if (this.sendThinking) body.thinking = { type: 'disabled' };

      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), this.timeoutMs);

      let res;
      try {
        res = await fetch(this.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`
          },
          body: JSON.stringify(body),
          signal: ac.signal
        });
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        if (attempt < this.maxRetries) {
          await sleep(backoff(attempt));
          continue;
        }
        throw new Error(`network error after ${attempt + 1} attempts: ${err.message}`);
      }
      clearTimeout(timer);

      const text = await res.text();

      if (res.status === 400 && this.sendThinking && /thinking/i.test(text)) {
        // The field is not accepted by this model; retire it and retry now.
        this.log('note: model rejected `thinking`; continuing without it');
        this.sendThinking = false;
        attempt--;
        continue;
      }

      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
        if (attempt < this.maxRetries) {
          const wait = Number(res.headers.get('retry-after')) * 1000 || backoff(attempt);
          this.log(`HTTP ${res.status}, retrying in ${Math.round(wait / 1000)}s`);
          await sleep(wait);
          continue;
        }
        throw lastErr;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 400)}`);
      }

      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`unparseable response: ${text.slice(0, 200)}`);
      }

      const choice = json.choices && json.choices[0];
      if (!choice) throw new Error('response had no choices');
      if (choice.finish_reason === 'length') {
        throw new Error('response hit max_tokens — chunk too large, lower --max-chars');
      }

      const usage = json.usage || {};
      this.usage.prompt_tokens += usage.prompt_tokens || 0;
      this.usage.completion_tokens += usage.completion_tokens || 0;
      this.usage.prompt_cache_hit_tokens += usage.prompt_cache_hit_tokens || 0;
      this.usage.requests += 1;
      this.usage.cost += priceOf(this.model, usage);

      return (choice.message && choice.message.content) || '';
    }

    throw lastErr || new Error('request failed');
  }
}

function backoff(attempt) {
  return Math.min(30000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 500);
}
