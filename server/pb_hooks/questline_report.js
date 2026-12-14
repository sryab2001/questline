/// <reference path="../pb_data/types.d.ts" />

// Weekly summary: the app computes a week of numbers per habit and med (kept days,
// change from the week before, streaks, usual check times) and an OpenAI-compatible
// model (Groq by default) turns them into a short plain-language summary. The
// journal text is included only if the user's settings allow it.
//
// Configured by environment variables (set in /opt/questline/questline.env):
//   GROQ_API_KEY   required
//   GROQ_MODEL     default llama-3.3-70b-versatile
//   AI_API_URL     default https://api.groq.com/openai/v1/chat/completions

const DEFAULT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'llama-3.3-70b-versatile';
const MANUAL_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_INPUT_CHARS = 30000;

function env(name, fallback) {
  const v = $os.getenv(name);
  return v ? v : fallback;
}

function list(collection, filter, sort, limit, params) {
  return $app.findRecordsByFilter(collection, filter, sort, limit, 0, params);
}

const PROMPTS = {
  week: [
    'You write a short weekly summary for a personal habit and medication tracker. The data is the last 7 full days, per item: kept days (or weeks) against the week before, current and longest streak, checks per day and usual check times; sometimes average mood/energy (1-5) and journal notes. It may also have a done list ("log"): how many things the person did this week against the week before, counts and totals per tag, what they did most often and their busiest day. Acknowledge what they got done, warmly and specifically. If there are no items, write about the done list only.',
    'Voice: plain, warm, direct, like a good coach. No emojis, no hype, no guilt.',
    'Structure, in Markdown-free plain text with short paragraphs:',
    '1. One or two sentences on the week overall.',
    '2. What went well: the strongest items, with numbers.',
    '3. What slipped: items that dropped or were missed most, with numbers, and a likely pattern if the data shows one (for example late first checks, weekends).',
    '4. Two concrete suggestions for next week, each tied to a specific item.',
    'Use only the data given; never invent numbers. For medication items, describe adherence only: never give medical advice or suggest changing a dose; if adherence is low, suggest a reminder or routine change, or asking their doctor or pharmacist. Keep it under 220 words.',
  ].join(' '),
};

/** The user's journal text goes to the AI only if their settings allow it. */
function allowsWriting(userId) {
  try {
    return !!$app.findRecordById('settings', 'settings-' + userId).get('ai_reads_writing');
  } catch (_) {
    return false;
  }
}

/** Validates the numbers the app sent; returns a clean copy, or null if unusable. */
function cleanInput(userId, input) {
  if (!input || typeof input !== 'object' || input.period !== 'week' || !input.to || !Array.isArray(input.items)) return null;
  if (!input.items.length && !input.log) return null;
  const copy = JSON.parse(JSON.stringify(input));
  if (!allowsWriting(userId)) delete copy.playerWriting;
  if (JSON.stringify(copy).length > MAX_INPUT_CHARS) {
    delete copy.playerWriting;
    if (JSON.stringify(copy).length > MAX_INPUT_CHARS) return null;
  }
  return copy;
}

/** Preferred general chat models, best first; used when the configured one isn't available. */
const PREFERRED = [/gpt-oss-120b/, /llama-3\.3-70b/, /llama-4/, /qwen/, /gpt-oss/, /llama/, /mistral|gemma|kimi|deepseek/];
const NOT_CHAT = /whisper|tts|guard|playai|orpheus|embed|vision-only|distil/i;

/** Picks a chat model this key can use, from the provider's model list. */
function pickModel(key) {
  const res = $http.send({
    url: env('AI_API_URL', DEFAULT_URL).replace(/\/chat\/completions$/, '/models'),
    method: 'GET',
    timeout: 20,
    headers: { authorization: 'Bearer ' + key },
  });
  if (res.statusCode !== 200 || !res.json || !res.json.data) return null;
  const ids = res.json.data.filter((m) => m.active !== false && !NOT_CHAT.test(m.id)).map((m) => m.id);
  for (const re of PREFERRED) {
    const hit = ids.find((id) => re.test(id));
    if (hit) return hit;
  }
  return ids[0] || null;
}

/** Keep reasoning models brief, so the token budget goes to the report itself. */
function reasoningParams(model) {
  if (/gpt-oss/.test(model)) return { reasoning_effort: 'low' };
  if (/qwen/.test(model)) return { reasoning_format: 'hidden' };
  return {};
}

function chat(key, model, prompt, data) {
  return $http.send({
    url: env('AI_API_URL', DEFAULT_URL),
    method: 'POST',
    timeout: 60,
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify(
      Object.assign(
        {
          model: model,
          temperature: 0.6,
          // Reasoning models spend tokens thinking before they answer; leave room for both.
          max_tokens: 2000,
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: 'Data:' + String.fromCharCode(10) + JSON.stringify(data) },
          ],
        },
        reasoningParams(model),
      ),
    ),
  });
}

const errorText = (res) => (res.json && res.json.error && res.json.error.message ? res.json.error.message : 'HTTP ' + res.statusCode);

function writeReport(data, promptName) {
  const prompt = PROMPTS[promptName];
  const key = env('GROQ_API_KEY', '');
  if (!key) throw new BadRequestError('The AI report is not set up on this server yet (GROQ_API_KEY is missing).');
  let model = env('GROQ_MODEL', DEFAULT_MODEL);
  let res = chat(key, model, prompt, data);
  // The configured model isn't offered to this key (providers retire and rename models):
  // pick one that is, so the report keeps working without a config change.
  if (res.statusCode === 404 || (res.statusCode === 400 && /model/i.test(errorText(res)))) {
    const fallback = pickModel(key);
    if (fallback && fallback !== model) {
      model = fallback;
      res = chat(key, model, prompt, data);
    }
  }
  if (res.statusCode !== 200) throw new BadRequestError('The AI service refused the request: ' + errorText(res));
  const raw = String(res.json.choices[0].message.content || '');
  // Some models (e.g. Qwen) put their hidden reasoning in <think> tags before the answer.
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!text) throw new BadRequestError('The AI service returned an empty report. Try again, or set GROQ_MODEL to another model.');
  return { model: model, text: text };
}

function save(userId, through, report) {
  const record = new Record($app.findCollectionByNameOrId('reports'));
  record.set('owner', userId);
  record.set('period', 'week');
  record.set('through', through);
  record.set('body', report.text);
  record.set('model', report.model);
  $app.save(record);
  return { through: through, body: report.text, model: report.model, created: record.getString('created') };
}

/** Writes this week's summary for one user from the numbers the app sent. */
function summaryFor(userId, body) {
  const input = cleanInput(userId, body && body.input);
  if (!input) throw new BadRequestError('The app sent no usable numbers. Update the app and try again.');
  if (!input.items.length) throw new BadRequestError('Nothing tracked for a full day yet.');
  const last = list('reports', 'owner = {:o}', '-created', 1, { o: userId });
  if (last.length) {
    const created = new Date(last[0].getString('created').replace(' ', 'T')).getTime();
    if (Date.now() - created < MANUAL_COOLDOWN_MS) throw new TooManyRequestsError('A summary was just written. Try again in a few minutes.');
  }
  return save(userId, input.to, writeReport(input, 'week'));
}

module.exports = { summaryFor: summaryFor };
