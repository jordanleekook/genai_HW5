import { useState } from 'react';

export default function YouTubeChannelDownload() {
  const [url, setUrl] = useState('https://www.youtube.com/@veritasium');
  const [maxVideos, setMaxVideos] = useState(10);
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleDownload = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    setProgress(10);
    try {
      const res = await fetch(`/api/youtube/channel?url=${encodeURIComponent(url)}&max=${Math.min(100, Math.max(1, maxVideos))}`);
      setProgress(80);
      const data = await res.json();
      setProgress(100);
      if (!res.ok) throw new Error(data.error || 'Download failed');
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  const downloadJson = () => {
    if (!result?.videos) return;
    const blob = new Blob([JSON.stringify({ channelId: result.channelId, videos: result.videos }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `channel-${result.channelId}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <h2 style={styles.title}>Download Channel Data</h2>
        <p style={styles.hint}>Enter a YouTube channel page URL (e.g. https://www.youtube.com/@veritasium)</p>
        <input
          type="url"
          placeholder="https://www.youtube.com/@channel"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          style={styles.input}
        />
        <div style={styles.row}>
          <label style={styles.label}>Max videos (1–100):</label>
          <input
            type="number"
            min={1}
            max={100}
            value={maxVideos}
            onChange={(e) => setMaxVideos(Number(e.target.value) || 10)}
            style={styles.numInput}
          />
        </div>
        <button onClick={handleDownload} disabled={loading} style={styles.button}>
          {loading ? 'Downloading…' : 'Download Channel Data'}
        </button>
        {loading && (
          <div style={styles.progressWrap}>
            <div style={styles.progressBar}>
              <div style={{ ...styles.progressFill, width: `${progress}%` }} />
            </div>
          </div>
        )}
        {error && <p style={styles.error}>{error}</p>}
        {result && (
          <div style={styles.result}>
            <p style={styles.success}>Downloaded {result.videos?.length || 0} videos.</p>
            <button onClick={downloadJson} style={styles.downloadBtn}>Download JSON file</button>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  container: { flex: 1, overflow: 'auto', padding: 24 },
  card: { maxWidth: 520, background: '#1a1a1a', padding: 24, borderRadius: 12 },
  title: { margin: '0 0 8px' },
  hint: { color: '#888', margin: '0 0 16px', fontSize: 14 },
  input: { width: '100%', padding: '12px 14px', borderRadius: 8, border: '1px solid #333', background: '#0f0f0f', color: '#fff', marginBottom: 16 },
  row: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 },
  label: { color: '#aaa' },
  numInput: { width: 80, padding: '8px 12px', borderRadius: 6, border: '1px solid #333', background: '#0f0f0f', color: '#fff' },
  button: { padding: '12px 24px', borderRadius: 8, border: 'none', background: '#c00', color: '#fff', fontWeight: 600, cursor: 'pointer' },
  progressWrap: { marginTop: 16 },
  progressBar: { height: 8, background: '#333', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', background: '#3ea6ff', transition: 'width 0.2s' },
  error: { color: '#e74c3c', marginTop: 16 },
  result: { marginTop: 16 },
  success: { color: '#2ecc71', marginBottom: 8 },
  downloadBtn: { padding: '8px 16px', borderRadius: 6, border: 'none', background: '#333', color: '#fff', cursor: 'pointer' }
};
