import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import OpenAI from 'openai';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dataDir = join(__dirname, 'data');
if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });

const usersPath = join(dataDir, 'users.json');

function readUsers() {
  if (!existsSync(usersPath)) return [];
  try {
    return JSON.parse(readFileSync(usersPath, 'utf8'));
  } catch {
    return [];
  }
}

function writeUsers(users) {
  writeFileSync(usersPath, JSON.stringify(users, null, 2));
}

function parseDurationISO8601(dur) {
  if (!dur || typeof dur !== 'string') return 0;
  const match = dur.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const h = parseInt(match[1] || '0', 10);
  const m = parseInt(match[2] || '0', 10);
  const s = parseInt(match[3] || '0', 10);
  return h * 3600 + m * 60 + s;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '' });

// Serve static files from client build and public
const publicPath = join(__dirname, '..', 'client', 'public');
app.use(express.static(publicPath));

// ---------- Auth (JSON file store; no native modules) ----------
app.post('/api/register', (req, res) => {
  const { email, password, firstName, lastName } = req.body;
  if (!email || !password || !firstName || !lastName) {
    return res.status(400).json({ error: 'Email, password, first name, and last name required' });
  }
  const password_hash = Buffer.from(password).toString('base64'); // demo only; use bcrypt in production
  const users = readUsers();
  if (users.some((u) => u.email === email)) {
    return res.status(400).json({ error: 'Email already registered' });
  }
  const id = users.length ? Math.max(...users.map((u) => u.id)) + 1 : 1;
  const user = {
    id,
    email,
    password_hash,
    first_name: firstName.trim(),
    last_name: lastName.trim(),
    created_at: new Date().toISOString()
  };
  users.push(user);
  writeUsers(users);
  res.json({ user: { id: user.id, email: user.email, first_name: user.first_name, last_name: user.last_name } });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const password_hash = Buffer.from(password).toString('base64');
  const users = readUsers();
  const row = users.find((u) => u.email === email && u.password_hash === password_hash);
  if (!row) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ user: { id: row.id, email: row.email, first_name: row.first_name, last_name: row.last_name } });
});

// ---------- System prompt ----------
function getSystemPrompt(firstName, lastName, hasJsonContext, jsonSummary) {
  const promptPath = join(publicPath, 'prompt_chat.txt');
  let base = '';
  if (existsSync(promptPath)) {
    base = readFileSync(promptPath, 'utf8');
  } else {
    base = `You are a helpful YouTube analyze assistant. You help users analyze YouTube channel data loaded as JSON. You have access to tools: generateImage, plot_metric_vs_time, play_video, compute_stats_json. Address the user by name in your first message.`;
  }
  const namePart = [firstName, lastName].filter(Boolean).join(' ');
  base = base.replace(/\{firstName\}/g, firstName || '');
  base = base.replace(/\{lastName\}/g, lastName || '');
  base = base.replace(/\{fullName\}/g, namePart || 'User');
  if (hasJsonContext && jsonSummary) {
    base += `\n\nCurrent channel data context (summary): ${jsonSummary}`;
  }
  return base;
}

// ---------- Chat with tools ----------
const toolDefinitions = [
  {
    type: 'function',
    function: {
      name: 'generateImage',
      description: 'Generate an image from a text prompt and an optional anchor/reference image. Use when the user wants to create an image from a description or modify an image.',
      parameters: {
        type: 'object',
        properties: {
          prompt: { type: 'string', description: 'Text description of the image to generate' },
          anchor_image_base64: { type: 'string', description: 'Optional base64-encoded reference image' }
        },
        required: ['prompt']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'plot_metric_vs_time',
      description: 'Plot a numeric field (e.g. view_count, like_count, comment_count, duration_seconds) from the channel JSON vs time (release date). Requires channel JSON to be loaded.',
      parameters: {
        type: 'object',
        properties: {
          metric: { type: 'string', description: 'Field name: view_count, like_count, comment_count, duration_seconds, etc.' },
          title: { type: 'string', description: 'Chart title' }
        },
        required: ['metric']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'play_video',
      description: 'Open a YouTube video from the loaded channel data. User can specify by title (e.g. "asbestos video"), ordinal (e.g. "first video"), or "most viewed".',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'How to find the video: title fragment, "first", "second", "last", or "most viewed"' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'compute_stats_json',
      description: 'Compute mean, median, std, min, max for a numeric field in the channel JSON (e.g. view_count, like_count, comment_count, duration_seconds).',
      parameters: {
        type: 'object',
        properties: {
          field: { type: 'string', description: 'Numeric field name in the channel data' }
        },
        required: ['field']
      }
    }
  }
];

app.post('/api/chat', async (req, res) => {
  const { messages, user, channelJson, channelJsonSummary, anchorImageBase64 } = req.body;
  const firstName = user?.first_name || '';
  const lastName = user?.last_name || '';
  const hasJson = !!channelJson && Array.isArray(channelJson) && channelJson.length > 0;
  const systemContent = getSystemPrompt(firstName, lastName, hasJson, channelJsonSummary || '');

  const apiMessages = [
    { role: 'system', content: systemContent },
    ...(messages || [])
  ];

  const stream = req.headers.accept?.includes('text/event-stream');
  if (stream) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
  }

  const runTurn = async (currentMessages) => {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: currentMessages,
      tools: toolDefinitions,
      tool_choice: 'auto',
      stream: false
    });

    const choice = response.choices?.[0];
    if (!choice) return { done: true, content: '', toolCalls: [], toolResultPayloads: [] };

    if (choice.finish_reason === 'tool_calls' && choice.message.tool_calls?.length) {
      const toolCalls = choice.message.tool_calls;
      const toolResultPayloads = [];
      const toolResponses = [];
      for (const tc of toolCalls) {
        const name = tc.function?.name;
        let args = {};
        try {
          args = JSON.parse(tc.function?.arguments || '{}');
        } catch (_) {}
        let output = '';
        let toolResultPayload = null;

        if (name === 'generateImage') {
          const prompt = args.prompt || 'a beautiful image';
          const anchorB64 = args.anchor_image_base64 || anchorImageBase64;
          try {
            const imageUrl = await generateImageWithOpenAI(prompt, anchorB64);
            toolResultPayload = { type: 'generateImage', prompt, imageUrl };
            output = `Generated image. URL: ${imageUrl}`;
          } catch (e) {
            output = `Image generation failed: ${e.message}`;
          }
        } else if (name === 'plot_metric_vs_time') {
          const metric = args.metric || 'view_count';
          const title = args.title || `${metric} vs time`;
          const payload = computePlotData(channelJson, metric, title);
          toolResultPayload = { type: 'plot_metric_vs_time', ...payload };
          output = `Plotted ${metric} vs time.`;
        } else if (name === 'play_video') {
          const query = args.query || 'first';
          const payload = findVideoToPlay(channelJson, query);
          toolResultPayload = { type: 'play_video', ...payload };
          output = payload.videoUrl ? `Video: ${payload.title} - ${payload.videoUrl}` : `No video found for: ${query}`;
        } else if (name === 'compute_stats_json') {
          const field = args.field || 'view_count';
          const stats = computeStats(channelJson, field);
          toolResultPayload = { type: 'compute_stats_json', field, stats };
          output = JSON.stringify(stats);
        } else {
          output = 'Unknown tool';
        }

        if (toolResultPayload) toolResultPayloads.push(toolResultPayload);
        toolResponses.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: output,
          ...(toolResultPayload && { toolResultPayload })
        });
      }
      return {
        done: false,
        content: '',
        toolCalls,
        assistantMessage: choice.message,
        toolResponses,
        toolResultPayloads
      };
    }

    return { done: true, content: choice.message?.content || '', toolCalls: [], toolResultPayloads: [] };
  };

  try {
    let currentMessages = [...apiMessages];
    let round = 0;
    const maxRounds = 5;
    const allToolResultPayloads = [];

    while (round < maxRounds) {
      const result = await runTurn(currentMessages);
      result.toolResultPayloads?.forEach(p => allToolResultPayloads.push(p));

      if (!result.done && result.assistantMessage && result.toolResponses) {
        currentMessages = [
          ...currentMessages,
          { role: 'assistant', content: result.assistantMessage.content, tool_calls: result.assistantMessage.tool_calls },
          ...result.toolResponses
        ];
        round++;
        continue;
      }

      if (result.done) {
        if (stream) {
          res.write(`data: ${JSON.stringify({ content: result.content, toolResultPayloads: allToolResultPayloads })}\n\n`);
          res.end();
        } else {
          res.json({ content: result.content, toolResultPayloads: allToolResultPayloads });
        }
        return;
      }
      round++;
    }
    if (stream) {
      res.write(`data: ${JSON.stringify({ content: 'Done.', toolResultPayloads: allToolResultPayloads })}\n\n`);
      res.end();
    } else {
      res.json({ content: 'Done.', toolResultPayloads: allToolResultPayloads });
    }
  } catch (err) {
    console.error(err);
    if (stream) {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

async function generateImageWithOpenAI(prompt, anchorBase64) {
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey) throw new Error('OPENAI_API_KEY not set');
  // DALL-E 3 is text-to-image only; anchor image is passed for context but we generate from prompt
  const resp = await openai.images.generate({
    model: 'dall-e-3',
    size: '1024x1024',
    n: 1,
    response_format: 'url',
    quality: 'standard',
    prompt
  });
  const url = resp.data?.[0]?.url;
  if (!url) throw new Error('No image URL returned');
  return url;
}

function computePlotData(channelJson, metric, title) {
  const data = (channelJson || [])
    .map(v => {
      const x = v.published_at || v.release_date || v.publishedAt;
      const y = v[metric] ?? v[metric.replace(/_/g, '')];
      if (x == null || y == null) return null;
      return { date: x, value: Number(y), title: v.title };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  return { data, metric, title };
}

function findVideoToPlay(channelJson, query) {
  const list = channelJson || [];
  if (list.length === 0) return { title: '', videoUrl: '', thumbnail: '' };
  const q = (query || '').toLowerCase();
  if (q.includes('most viewed')) {
    const sorted = [...list].sort((a, b) => (b.view_count ?? b.viewCount ?? 0) - (a.view_count ?? a.viewCount ?? 0));
    const v = sorted[0];
    return { title: v.title, videoUrl: v.video_url || v.videoUrl || v.url || '', thumbnail: v.thumbnail || v.thumbnail_url || '' };
  }
  if (q.includes('first')) {
    const v = list[0];
    return { title: v.title, videoUrl: v.video_url || v.videoUrl || v.url || '', thumbnail: v.thumbnail || v.thumbnail_url || '' };
  }
  if (q.includes('last')) {
    const v = list[list.length - 1];
    return { title: v.title, videoUrl: v.video_url || v.videoUrl || v.url || '', thumbnail: v.thumbnail || v.thumbnail_url || '' };
  }
  const ord = ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'].findIndex(w => q.includes(w));
  if (ord >= 0 && list[ord + 1]) {
    const v = list[ord + 1];
    return { title: v.title, videoUrl: v.video_url || v.videoUrl || v.url || '', thumbnail: v.thumbnail || v.thumbnail_url || '' };
  }
  const byTitle = list.find(v => (v.title || '').toLowerCase().includes(q));
  if (byTitle) return { title: byTitle.title, videoUrl: byTitle.video_url || byTitle.videoUrl || byTitle.url || '', thumbnail: byTitle.thumbnail || byTitle.thumbnail_url || '' };
  const v = list[0];
  return { title: v.title, videoUrl: v.video_url || v.videoUrl || v.url || '', thumbnail: v.thumbnail || v.thumbnail_url || '' };
}

function computeStats(channelJson, field) {
  const list = channelJson || [];
  const values = list.map(v => v[field] ?? v[field?.replace(/_/g, '')]).filter(n => n != null).map(Number);
  if (values.length === 0) return { mean: 0, median: 0, std: 0, min: 0, max: 0, count: 0 };
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const variance = values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length;
  const std = Math.sqrt(variance);
  return { mean, median, std, min: Math.min(...values), max: Math.max(...values), count: values.length };
}

// ---------- YouTube channel download ----------
app.get('/api/youtube/channel', async (req, res) => {
  const channelUrl = req.query.url || '';
  const maxVideos = Math.min(100, Math.max(1, parseInt(req.query.max || '10', 10)));
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'YOUTUBE_API_KEY not set. Add it to server/.env' });

  try {
    const handleMatch = channelUrl.match(/@([\w.-]+)/);
    const channelIdMatch = channelUrl.match(/channel\/([\w-]+)/);
    let channelId = channelIdMatch ? channelIdMatch[1] : null;

    if (!channelId && handleMatch) {
      const searchRes = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(handleMatch[1])}&key=${apiKey}`
      );
      const searchData = await searchRes.json();
      channelId = searchData.items?.[0]?.snippet?.channelId || searchData.items?.[0]?.id?.channelId;
    }
    if (!channelId) return res.status(400).json({ error: 'Could not resolve channel ID from URL' });

    const channelRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=contentDetails,snippet&id=${channelId}&key=${apiKey}`
    );
    const channelData = await channelRes.json();
    const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) return res.status(400).json({ error: 'Channel has no uploads playlist' });

    let pageToken = '';
    const videoIds = [];
    while (videoIds.length < maxVideos) {
      const listRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${uploadsId}&maxResults=${Math.min(50, maxVideos - videoIds.length)}&pageToken=${pageToken}&key=${apiKey}`
      );
      const listData = await listRes.json();
      const items = listData.items || [];
      for (const it of items) {
        const id = it.snippet?.resourceId?.videoId;
        if (id) videoIds.push(id);
      }
      pageToken = listData.nextPageToken || '';
      if (!pageToken || videoIds.length >= maxVideos) break;
    }

    const ids = videoIds.slice(0, maxVideos);
    const detailsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${ids.join(',')}&key=${apiKey}`
    );
    const detailsData = await detailsRes.json();
    const videos = (detailsData.items || []).map(v => {
      const durationStr = v.contentDetails?.duration || '';
      return {
        id: v.id,
        title: v.snippet?.title || '',
        description: v.snippet?.description || '',
        duration: durationStr,
        duration_seconds: parseDurationISO8601(durationStr),
        published_at: v.snippet?.publishedAt || '',
        view_count: parseInt(v.statistics?.viewCount || '0', 10),
        like_count: parseInt(v.statistics?.likeCount || '0', 10),
        comment_count: parseInt(v.statistics?.commentCount || '0', 10),
        video_url: `https://www.youtube.com/watch?v=${v.id}`,
        thumbnail: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.default?.url || '',
        transcript: null
      };
    });

    res.json({ channelId, videos, total: videos.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------- Optional: persist uploaded JSON (by id) ----------
const uploadsDir = join(__dirname, 'uploads');
if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });

app.post('/api/chat/upload-json', (req, res) => {
  const id = uuidv4();
  const path = join(uploadsDir, `${id}.json`);
  writeFileSync(path, JSON.stringify(req.body));
  res.json({ id, ok: true });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
