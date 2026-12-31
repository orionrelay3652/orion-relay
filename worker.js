// ORION Relay 精简版（注释已删，功能与完整版一致）
// 部署：Workers 里粘这段 -> Deploy -> 在 Settings 里加 GROQ_KEY 等变量
// App 里填：https://<你的worker>.workers.dev/v1 ，模型写 groq/llama-3.1-8b-instant

const PROVIDERS = {
  groq:        { base: 'https://api.groq.com/openai/v1',                          env: 'GROQ_KEY',        style: 'openai' },
  openai:      { base: 'https://api.openai.com/v1',                               env: 'OPENAI_KEY',      style: 'openai' },
  deepseek:    { base: 'https://api.deepseek.com/v1',                             env: 'DEEPSEEK_KEY',    style: 'openai' },
  zhipu:       { base: 'https://open.bigmodel.cn/api/paas/v4',                    env: 'ZHIPU_KEY',       style: 'openai' },
  moonshot:    { base: 'https://api.moonshot.cn/v1',                              env: 'MOONSHOT_KEY',    style: 'openai' },
  kimi:        { base: 'https://api.moonshot.cn/v1',                              env: 'MOONSHOT_KEY',    style: 'openai' },
  openrouter:  { base: 'https://openrouter.ai/api/v1',                            env: 'OPENROUTER_KEY',  style: 'openai' },
  siliconflow: { base: 'https://api.siliconflow.cn/v1',                           env: 'SILICONFLOW_KEY', style: 'openai' },
  gemini:      { base: 'https://generativelanguage.googleapis.com/v1beta/openai',  env: 'GEMINI_KEY',      style: 'gemini' },
  xai:         { base: 'https://api.x.ai/v1',                                     env: 'XAI_KEY',         style: 'openai' },
  grok:        { base: 'https://api.x.ai/v1',                                     env: 'XAI_KEY',         style: 'openai' },
  dashscope:   { base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',        env: 'DASHSCOPE_KEY',   style: 'openai' },
  qwen:        { base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',        env: 'DASHSCOPE_KEY',   style: 'openai' },
  ark:         { base: 'https://ark.cn-beijing.volces.com/api/v3',                 env: 'ARK_KEY',         style: 'openai' },
  doubao:      { base: 'https://ark.cn-beijing.volces.com/api/v3',                 env: 'ARK_KEY',         style: 'openai' },
  minimax:     { base: 'https://api.minimax.chat/v1',                             env: 'MINIMAX_KEY',     style: 'openai' },
  stepfun:     { base: 'https://api.stepfun.com/v1',                              env: 'STEPFUN_KEY',     style: 'openai' },
  cerebras:    { base: 'https://api.cerebras.ai/v1',                              env: 'CEREBRAS_KEY',    style: 'openai' },
  mistral:     { base: 'https://api.mistral.ai/v1',                               env: 'MISTRAL_KEY',     style: 'openai' },
  together:    { base: 'https://api.together.xyz/v1',                             env: 'TOGETHER_KEY',    style: 'openai' },
  perplexity:  { base: 'https://api.perplexity.ai',                               env: 'PERPLEXITY_KEY',  style: 'openai' },
  hunyuan:     { base: 'https://api.hunyuan.cloud.tencent.com/v1',                env: 'HUNYUAN_KEY',     style: 'openai' },
  baichuan:    { base: 'https://api.baichuan-ai.com/v1',                          env: 'BAICHUAN_KEY',    style: 'openai' },
  anthropic:   { base: 'https://api.anthropic.com/v1/messages',                   env: 'ANTHROPIC_KEY',   style: 'anthropic' },
  claude:      { base: 'https://api.anthropic.com/v1/messages',                   env: 'ANTHROPIC_KEY',   style: 'anthropic' },
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === '/' || url.pathname === '/status') {
      const ready = Object.entries(PROVIDERS)
        .filter(([k], i, a) => a.findIndex(([k2]) => PROVIDERS[k2].env === PROVIDERS[k].env) === i)
        .map(([k, p]) => `${k} → ${env[p.env] ? '✅ 已有 Key' : '—'}`).join('\n');
      return new Response(
        'ORION Relay 活着。\n\n各家 Key 状态：\n' + ready +
        '\n\nApp 里这样填：\nBase URL: ' + url.origin + '/v1\n模型: groq/llama-3.1-8b-instant\n',
        { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...CORS } }
      );
    }

    if (url.pathname === '/v1/models') {
      const list = Object.entries(PROVIDERS).map(([k, p]) => ({
        id: k + '/', object: 'model', owned_by: k, ready: !!env[p.env],
      }));
      return json({ object: 'list', data: list });
    }

    if (url.pathname === '/v1/chat/completions') {
      return handleChat(request, env);
    }

    return json({ error: { message: '这个网关只有 /v1/chat/completions 和 /v1/models', type: 'not_found' } }, 404);
  },
};

async function handleChat(request, env) {
  if (env.ORION_TOKEN) {
    const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (got !== env.ORION_TOKEN) return json({ error: { message: '网关口令不对（检查 App 里填的 Key == ORION_TOKEN）', type: 'unauthorized' } }, 401);
  }

  let body;
  try { body = await request.json(); } catch (e) {
    return json({ error: { message: '请求不是合法 JSON', type: 'bad_request' } }, 400);
  }

  const asked = String(body.model || '');
  const slash = asked.indexOf('/');
  const prefix = slash > 0 ? asked.slice(0, slash).toLowerCase() : '';
  const realModel = slash > 0 ? asked.slice(slash + 1) : asked;
  const prov = PROVIDERS[prefix];

  if (!prov) {
    return json({
      error: {
        message: '模型名要写成「服务商/模型」：比如 groq/llama-3.1-8b-instant、deepseek/deepseek-chat、openai/gpt-4o-mini。可用服务商：' + Object.keys(PROVIDERS).join(', '),
        type: 'bad_model',
      },
    }, 400);
  }

  const key = env[prov.env];
  if (!key) {
    return json({ error: { message: '网关里还没配置 ' + prov.env + '（去 Worker 的 Variables and Secrets 加一条就好）', type: 'no_key' } }, 400);
  }

  try {
    if (prov.style === 'anthropic') return await callAnthropic(prov, key, body, realModel);
    return await callOpenAICompatible(prov, key, body, realModel);
  } catch (e) {
    return json({ error: { message: '网关转发失败：' + (e && e.message ? e.message : String(e)), type: 'relay_error' } }, 502);
  }
}

async function callOpenAICompatible(prov, key, body, model) {
  const payload = { ...body, model };
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + key,
  };
  if (prov.style === 'gemini') headers['x-goog-api-key'] = key;
  if (prov.base.indexOf('openrouter') >= 0) {
    headers['HTTP-Referer'] = 'https://orion.local';
    headers['X-Title'] = 'ORION';
  }

  const up = await fetch(prov.base + '/chat/completions', {
    method: 'POST', headers, body: JSON.stringify(payload),
  });

  const out = new Headers(CORS);
  const ct = up.headers.get('content-type') || 'application/json';
  out.set('Content-Type', ct);
  out.set('Cache-Control', 'no-cache');
  return new Response(up.body, { status: up.status, headers: out });
}

async function callAnthropic(prov, key, body, model) {
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  const sys = msgs.filter((m) => m.role === 'system').map((m) => textOf(m.content)).join('\n\n');
  const rest = msgs.filter((m) => m.role !== 'system').map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: textOf(m.content),
  }));

  const up = await fetch(prov.base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      system: sys || undefined,
      messages: rest,
      max_tokens: body.max_tokens || 2048,
      temperature: body.temperature == null ? 0.7 : body.temperature,
      stream: false,
    }),
  });

  const raw = await up.text();
  if (!up.ok) return new Response(raw, { status: up.status, headers: { 'Content-Type': 'application/json', ...CORS } });

  let data;
  try { data = JSON.parse(raw); } catch (e) { return new Response(raw, { headers: { 'Content-Type': 'application/json', ...CORS } }); }
  const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  const usage = data.usage || {};

  if (body.stream) {
    const chunk = {
      id: 'chatcmpl-relay', object: 'chat.completion.chunk', model,
      choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: 'stop' }],
    };
    const sse = 'data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n';
    return new Response(sse, { headers: { 'Content-Type': 'text/event-stream', ...CORS } });
  }

  return json({
    id: 'chatcmpl-relay', object: 'chat.completion', model,
    choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
    usage: { prompt_tokens: usage.input_tokens || 0, completion_tokens: usage.output_tokens || 0, total_tokens: (usage.input_tokens || 0) + (usage.output_tokens || 0) },
  });
}

function textOf(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((x) => (typeof x === 'string' ? x : (x && x.text) || '')).join('');
  return c == null ? '' : String(c);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}
