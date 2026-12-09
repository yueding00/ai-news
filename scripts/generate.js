// generate.js — 读当日候选清单，分三段让 API 输出 JSON，再由脚本渲染成统一格式的 md。
// 用法: node generate.js [--dry]
// 依赖: settings.json 的 ANTHROPIC_BASE_URL / ANTHROPIC_AUTH_TOKEN（不打印）；云端用 AI_PROVIDER=openai。
'use strict';
const fs = require('fs');
const path = require('path');

const pad = n => String(n).padStart(2, '0');
const dateArg = (process.argv.find(a => a.startsWith('--date=')) || '').slice(7);
if (dateArg && !/^\d{4}-\d{2}-\d{2}$/.test(dateArg)) { console.error('generate: bad --date, expect YYYY-MM-DD'); process.exit(1); }
const now = new Date();
const today = dateArg || `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const weekday = ['日', '一', '二', '三', '四', '五', '六'][new Date(today + 'T12:00:00').getDay()];
const genTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

const ROOT = process.env.AI_NEWS_DIR || 'D:\\ai-news';
const CAND = path.join(ROOT, 'tmp', `candidates-${today}.txt`);
if (!fs.existsSync(CAND)) { console.error(`generate: missing ${CAND} (run fetch-all.js first)`); process.exit(1); }
const candidates = fs.readFileSync(CAND, 'utf8');

// 前一天标题（去重基准）
let prevTitles = [];
try {
  const files = fs.readdirSync(ROOT)
    .filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f) && f.slice(0, 10) < today)
    .sort();
  if (files.length) {
    const prev = fs.readFileSync(path.join(ROOT, files[files.length - 1]), 'utf8');
    prevTitles = (prev.match(/^- \*\*(.+?)\*\*/gm) || []).map(s => s.replace(/^- \*\*|\*\*$/g, ''));
  }
} catch (e) { /* ignore */ }

const common = `你是资深 AI 资讯编辑。只使用下面「候选新闻清单」里的信息与链接，不得编造。
输出必须是**严格 JSON**（不要 Markdown、不要代码围栏、不要解释）。
去重：以下标题已在前一天日报发过，不要重复：${prevTitles.length ? prevTitles.join('；') : '（无）'}

JSON 中每个条目对象格式：{"title":"标题","desc":"3~4 句描述","source":"来源A/来源B","url":"候选清单里的链接"}

**desc 的硬性要求（精选感的来源）**：
1. 必须 3~4 句，不得少于 3 句；
2. 第 1 句：是什么（谁做了什么、什么产品/事件）；
3. 第 2~3 句：关键数字或细节（金额、参数量、跑分、日期、对比基准等），至少包含 1 个具体数字或专有名词；
4. 最后 1 句：影响判断——为什么值得关注、意味着什么、对哪类人有用；
5. 禁止空洞套话（如「值得关注」「意义重大」但不给出具体理由）；没有数字的条目要用细节替代（对标谁、取代什么、比什么快/便宜）。
示例（合格）：{"title":"OpenAI 发布 Decisions API","desc":"OpenAI 基于 GPT-6 Luna 推出 Decisions API，用于分类、路由、评分等有界答案问题。官方称速度最高比 Responses API 快 10 倍，定位低延迟、低成本的小决策场景。该接口可嵌入 Agent 工作流和产品后端，替代部分重推理调用。（⭐项目可用）","source":"OpenAI 官方博客","url":"https://openai.com/index/decisions-api"}

对「发品·商品分类·AI 产品开发」可直接落地的条目，在 desc 末尾加「（⭐项目可用）」。
GitHub 仓库 / Skills / MCP 类条目：desc 必须写清 ①★ 数或安装量 ②语言或最近更新日期（活跃度）③它解决什么问题、谁适合用；只报仓库名不写这三点 = 不合格。
🚫 不收以下类别：CEO 换任/人事八卦、纯文娱/电商/饮食新闻、非自动驾驶的车企动态；宁少勿水。
跨分区不得重复：同一事件只在最合适的一个分区出现一次。

候选新闻清单：
${candidates}`;

const segA = `生成今日《AI 资讯日报》的【前半部分】JSON，键为 hot / models / oss：
- hot：3 条头条
- models：11~12 条（模型 & 产品）
- oss：10~11 条（框架 · 开源 · MCP · Skills），板块构成必须满足：热门 Skills ≥2 条（带 installs 安装量）、热门 MCP server ≥3 条（带 ★ 数与用途）、GitHub 新星/开发者工具 ≥2 条；候选清单里有「skills.sh 榜」「GitHub 热门 MCP」「GitHub 热门 Skills」三个专类源，务必从中取；三者不足才用其他 GitHub 条目补
**条数必须写满上限，不足视为未完成。**

${common}`;

const segB = `接续今日《AI 资讯日报》的【中段】JSON，键为 papers / new：
- papers：7~8 条（技术方向 & 论文）
- new：2~3 条（新品速递 / Show HN）
**条数必须写满上限，不足视为未完成。**

${common}`;

const segC = `接续今日《AI 资讯日报》的【后段】JSON，键为 biz / cn / hn：
- biz：3 条（公司 & 融资）
- cn：3~4 条（国内动态）
- hn：5~6 条（社区热议）
**条数必须写满上限，不足视为未完成。**

${common}`;

const segD = `接续今日《AI 资讯日报》的【产业与市场段】JSON，键为 hw / fin / soc：
- hw：3~4 条（AI 硬件）：AI 芯片/GPU、AI 眼镜/耳机/终端、机器人硬件、智算中心/液冷、端侧设备、消费级 AI 硬件等新品与产业动态；优先用「快科技」「IT之家」候选
- fin：3~4 条（AI 财经 & A股）：
  ① 必须有 1 条 A股行情综述：用候选清单「A股行情」源里的三大指数点位/涨跌幅 + AI 概念板块强弱数据，写成「上一交易日收盘」回顾，并给一句大小盘/AI 板块情绪判断；
  ② 其余 2~3 条收 AI 相关财经新闻：财报、IPO、融资并购、股价异动、机构观点（TechFundingNews/TechCrunch 等来源）
- soc：2~3 条（社会热点）：从「百度热搜」「头条热榜」候选里挑与 AI/科技/产业政策/公共事件相关的热议话题；没有相关话题时宁可少写，不得拿纯娱乐八卦凑数
**条数必须写满上限，不足视为未完成。**

${common}`;

function loadAuth() {
  const provider = process.env.AI_PROVIDER || 'anthropic';
  if (provider === 'openai') {
    const base = (process.env.LLM_BASE_URL || '').replace(/\/$/, '');
    const key = process.env.LLM_API_KEY;
    const model = process.env.LLM_MODEL || 'deepseek-chat';
    if (!base || !key) throw new Error('missing LLM_BASE_URL / LLM_API_KEY for openai provider');
    return { provider, base, key, model };
  }
  if (process.env.ANTHROPIC_BASE_URL && process.env.ANTHROPIC_AUTH_TOKEN) {
    return { provider, base: process.env.ANTHROPIC_BASE_URL.replace(/\/$/, ''), token: process.env.ANTHROPIC_AUTH_TOKEN, model: process.env.ANTHROPIC_MODEL || 'deepseek-v4-flash[1M]' };
  }
  const s = JSON.parse(fs.readFileSync('C:/Users/huangyicheng/.claude/settings.json', 'utf8'));
  const base = (s.env && s.env.ANTHROPIC_BASE_URL || '').replace(/\/$/, '');
  const token = s.env && s.env.ANTHROPIC_AUTH_TOKEN;
  const model = (s.env && s.env.ANTHROPIC_MODEL) || 'deepseek-v4-flash[1M]';
  if (!base || !token) throw new Error('missing ANTHROPIC_BASE_URL / ANTHROPIC_AUTH_TOKEN');
  return { provider, base, token, model };
}

async function callAPI(auth, prompt, maxTokens, timeoutMs) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    if (auth.provider === 'openai') {
      const r = await fetch(auth.base + '/chat/completions', {
        method: 'POST', signal: ctl.signal,
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + auth.key },
        body: JSON.stringify({ model: auth.model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
      });
      const txt = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt.slice(0, 300)}`);
      const j = JSON.parse(txt);
      const text = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
      if (!text) throw new Error('empty completion');
      console.error(`segment done: ${text.length} chars, finish=${(j.choices && j.choices[0] && j.choices[0].finish_reason) || '?'}`);
      return text;
    }
    const r = await fetch(auth.base + '/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': auth.token, 'anthropic-version': '2023-06-01', accept: 'text/event-stream' },
      body: JSON.stringify({ model: auth.model, stream: true, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!r.ok) { const txt = await r.text(); throw new Error(`HTTP ${r.status}: ${txt.slice(0, 300)}`); }
    const ctype = r.headers.get('content-type') || '';
    if (!ctype.includes('text/event-stream')) {
      // gateway ignored stream:true — fall back to buffered JSON
      const j = JSON.parse(await r.text());
      const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
      if (!text) throw new Error('empty completion');
      console.error(`segment done (buffered): ${text.length} chars, stop=${j.stop_reason || '?'}`);
      return text;
    }
    // 2026-11-25: long non-stream requests 504 at the gateway (ALB timeout).
    // Stream and accumulate text deltas; thinking deltas are discarded.
    let text = '', stop = '?', buf = '';
    const dec = new TextDecoder();
    for await (const chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const dataLine = block.split('\n').find(l => l.startsWith('data: '));
        if (!dataLine) continue;
        let evt; try { evt = JSON.parse(dataLine.slice(6)); } catch (e) { continue; }
        if (evt.type === 'content_block_delta' && evt.delta && evt.delta.type === 'text_delta') text += evt.delta.text || '';
        else if (evt.type === 'message_delta' && evt.delta && evt.delta.stop_reason) stop = evt.delta.stop_reason;
        else if (evt.type === 'error') throw new Error('SSE error: ' + JSON.stringify(evt).slice(0, 300));
      }
    }
    if (!text) throw new Error('empty completion (stream)');
    console.error(`segment done (stream): ${text.length} chars, stop=${stop}`);
    return text;
  } finally { clearTimeout(t); }
}

async function callWithRetry(auth, prompt, maxTokens) {
  let lastErr = null;
  const modelFallbacks = [auth.model, 'deepseek-v4-flash', 'deepseek-v4-flash-vision-exp[1M]'];
  const delays = [0, 20000, 60000];
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (delays[attempt - 1]) await new Promise(r => setTimeout(r, delays[attempt - 1]));
    const model = modelFallbacks[Math.min(attempt - 1, modelFallbacks.length - 1)];
    try { return await callAPI({ ...auth, model }, prompt, maxTokens, 240000); }
    catch (e) { lastErr = e; console.error(`generate: attempt ${attempt} (${model}) failed: ${e.message}`); }
  }
  throw lastErr;
}

function parseJSON(text) {
  let s = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON object in completion');
  return JSON.parse(s.slice(a, b + 1));
}

const esc = s => String(s || '').replace(/\r?\n/g, ' ').trim();

function renderItems(list) {
  return (list || []).map(it => {
    const title = esc(it.title), desc = esc(it.desc), source = esc(it.source), url = esc(it.url) || '#';
    return `- **${title}** — ${desc}（${source}）[${url}](${url})`;
  }).join('\n');
}

const SECTIONS = [
  ['hot', '## 🔥 头条'],
  ['models', '### 模型 & 产品'],
  ['oss', '### 框架 · 开源 · MCP · Skills'],
  ['papers', '### 技术方向 & 论文'],
  ['new', '### 新品速递（Show HN）'],
  ['biz', '## 🏢 公司 & 融资'],
  ['cn', '## 🇨🇳 国内动态'],
  ['hw', '## 🖥️ AI 硬件'],
  ['fin', '## 📈 AI 财经 · A股'],
  ['soc', '## 🌐 社会热点'],
  ['hn', '## 💬 社区热议'],
];

(async () => {
  const auth = loadAuth();
  console.error('generate: segment A (hot/models/oss JSON)...');
  const a = parseJSON(await callWithRetry(auth, segA, 32000));
  console.error('generate: segment B (papers/new JSON)...');
  const b = parseJSON(await callWithRetry(auth, segB, 32000));
  console.error('generate: segment C (biz/cn/hn JSON)...');
  const c = parseJSON(await callWithRetry(auth, segC, 32000));
  console.error('generate: segment D (hw/fin/soc JSON)...');
  const d = parseJSON(await callWithRetry(auth, segD, 32000));
  const data = { ...a, ...b, ...c, ...d };

  // 跨分区去重：三段各自独立选题，同一事件可能被多个分区选中。
  // 判断条件 = 同一 URL 且标题 2-gram 相似度 >= 0.5（skills.sh/GitHub 列表页等
  // 共享主页链接的不同条目相似度低，不会被误删）。
  const normT = t => String(t || '').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
  const bigrams = s => { const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
  const sim = (x, y) => {
    const A = bigrams(normT(x)), B = bigrams(normT(y));
    if (!A.size || !B.size) return 0;
    let inter = 0;
    for (const g of A) if (B.has(g)) inter++;
    return inter / (A.size + B.size - inter);
  };
  const kept = [];
  for (const [key] of SECTIONS) {
    if (!Array.isArray(data[key])) continue;
    data[key] = data[key].filter(it => {
      const u = String((it && it.url) || '').trim();
      if (!u || u === '#') { kept.push(it); return true; }
      const dup = kept.find(k => String((k && k.url) || '').trim() === u && sim(it.title, k.title) >= 0.5);
      if (dup) return false;
      kept.push(it);
      return true;
    });
  }

  const lines = [`# AI 资讯日报 · ${today}（周${weekday}）`, ''];
  const TECH_KEYS = new Set(['models', 'oss', 'papers', 'new']);
  let techHeaderAdded = false;
  let total = 0;
  for (const [key, heading] of SECTIONS) {
    const list = data[key] || [];
    if (!list.length) continue;
    if (TECH_KEYS.has(key) && !techHeaderAdded) {
      lines.push('## 🧠 模型 · 产品 · 技术', '');
      techHeaderAdded = true;
    }
    lines.push(heading, '', renderItems(list), '');
    total += list.length;
  }
  const mdBody = lines.join('\n');

  let md = mdBody + `\n---\n*生成时间 ${genTime} · 来源数 N（脚本统计）*\n`;
  // 统计来源
  const srcSet = new Set();
  for (const m of md.matchAll(/（([^（）]+)）\[/g)) {
    const s = m[1].trim();
    if (/^[\d.,]+\s*分/.test(s)) continue;
    s.split('/').forEach(x => { const v = x.trim(); if (v) srcSet.add(v); });
  }
  md = md.replace(/\*生成时间 .*?\*/, `*生成时间 ${genTime} · 来源数 ${srcSet.size}（${[...srcSet].join('、')}）*`);

  if (md.includes('\uFFFD')) { console.error('generate: mojibake detected'); process.exit(1); }
  // 门槛按"去重后"计：11 个分区下限合计 49，跨分区去重通常再掉 3~6 条
  if (total < 42) { console.error(`generate: too few items (${total}) — target 48~54, retry`); process.exit(1); }

  if (process.argv.includes('--dry')) {
    console.log(md.slice(0, 2500));
    for (const [key] of SECTIONS) console.error(`[dry] ${key}: ${(data[key] || []).length}`);
    for (const k of ['oss', 'hw', 'fin', 'soc', 'cn']) console.error(`[dry] ${k}: ` + (data[k] || []).map(it => it.title).join(' | '));
    console.error(`[dry] ${total} items, ${md.length} chars`);
    return;
  }
  const outFile = path.join(ROOT, `${today}.md`);
  fs.writeFileSync(outFile, md, 'utf8');
  console.log(`generate: wrote ${outFile} (${total} items, ${srcSet.size} sources, ${md.length} chars)`);
})().catch(e => { console.error('generate fatal:', e.message); process.exit(1); });
