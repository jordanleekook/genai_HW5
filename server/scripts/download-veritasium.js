/**
 * Downloads 10 videos from https://www.youtube.com/@veritasium and saves to client/public/veritasium-channel.json
 * Run from repo root: node server/scripts/download-veritasium.js
 * Requires: YOUTUBE_API_KEY in env (or .env in server/)
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '..', '.env') });

function parseDurationISO8601(dur) {
  if (!dur || typeof dur !== 'string') return 0;
  const match = dur.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const h = parseInt(match[1] || '0', 10);
  const m = parseInt(match[2] || '0', 10);
  const s = parseInt(match[3] || '0', 10);
  return h * 3600 + m * 60 + s;
}

async function main() {
  let apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey && existsSync(join(__dirname, '..', '.env'))) {
    const env = readFileSync(join(__dirname, '..', '.env'), 'utf8');
    const m = env.match(/YOUTUBE_API_KEY=(.+)/);
    if (m) apiKey = m[1].trim();
  }
  if (!apiKey) {
    console.error('Set YOUTUBE_API_KEY in env or server/.env');
    process.exit(1);
  }

  const channelUrl = 'https://www.youtube.com/@veritasium';
  const maxVideos = 10;

  const handleMatch = channelUrl.match(/@([\w.-]+)/);
  let channelId = null;
  if (handleMatch) {
    const searchRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(handleMatch[1])}&key=${apiKey}`
    );
    const searchData = await searchRes.json();
    channelId = searchData.items?.[0]?.snippet?.channelId || searchData.items?.[0]?.id?.channelId;
  }
  if (!channelId) {
    console.error('Could not resolve channel ID');
    process.exit(1);
  }

  const channelRes = await fetch(
    `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
  );
  const channelData = await channelRes.json();
  const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsId) {
    console.error('No uploads playlist');
    process.exit(1);
  }

  const listRes = await fetch(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${uploadsId}&maxResults=${maxVideos}&key=${apiKey}`
  );
  const listData = await listRes.json();
  const videoIds = (listData.items || []).map((it) => it.snippet?.resourceId?.videoId).filter(Boolean);

  const detailsRes = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoIds.join(',')}&key=${apiKey}`
  );
  const detailsData = await detailsRes.json();
  const videos = (detailsData.items || []).map((v) => {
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

  const outPath = join(__dirname, '..', '..', 'client', 'public', 'veritasium-channel.json');
  writeFileSync(outPath, JSON.stringify({ channelId, videos }, null, 2));
  console.log(`Saved ${videos.length} videos to ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
