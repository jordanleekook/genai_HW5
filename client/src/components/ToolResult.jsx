import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export default function ToolResult({ payload }) {
  const [enlarged, setEnlarged] = useState(false);

  if (!payload) return null;

  if (payload.type === 'generateImage') {
    return (
      <div style={styles.card}>
        <span style={styles.label}>Generated image</span>
        <div style={styles.imgWrap} onClick={() => setEnlarged(true)}>
          <img src={payload.imageUrl} alt={payload.prompt} style={styles.img} />
        </div>
        <div style={styles.actions}>
          <a href={payload.imageUrl} download="generated-image.png" target="_blank" rel="noopener noreferrer" style={styles.link}>
            Download image
          </a>
        </div>
        {enlarged && (
          <div style={styles.modal} onClick={() => setEnlarged(false)}>
            <img src={payload.imageUrl} alt={payload.prompt} style={styles.modalImg} onClick={(e) => e.stopPropagation()} />
          </div>
        )}
      </div>
    );
  }

  if (payload.type === 'plot_metric_vs_time') {
    const { data = [], metric, title } = payload;
    const chartData = data.map((d) => ({ ...d, dateStr: d.date ? new Date(d.date).toLocaleDateString() : d.date }));

    const chart = (
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <XAxis dataKey="dateStr" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Line type="monotone" dataKey="value" stroke="#3ea6ff" strokeWidth={2} dot={{ r: 3 }} name={metric} />
        </LineChart>
      </ResponsiveContainer>
    );

    return (
      <div style={styles.card}>
        <span style={styles.label}>{title || `${metric} vs time`}</span>
        <div style={styles.plotWrap} onClick={() => setEnlarged(true)}>
          {chart}
        </div>
        <div style={styles.actions}>
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([JSON.stringify({ title: title || metric, metric, data: chartData }, null, 2)], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `plot-${metric}-vs-time.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            }}
            style={styles.linkBtn}
          >
            Download plot data
          </button>
        </div>
        {enlarged && (
          <div style={styles.modal} onClick={() => setEnlarged(false)}>
            <div style={styles.modalPlot} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ margin: '0 0 16px' }}>{title || metric}</h3>
              <ResponsiveContainer width="90%" height={400}>
                <LineChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                  <XAxis dataKey="dateStr" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" stroke="#3ea6ff" strokeWidth={2} dot={{ r: 4 }} name={metric} />
                </LineChart>
              </ResponsiveContainer>
              <button type="button" onClick={() => setEnlarged(false)} style={styles.closeBtn}>Close</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (payload.type === 'play_video') {
    const { title, videoUrl, thumbnail } = payload;
    return (
      <div style={styles.card}>
        <span style={styles.label}>Video</span>
        <a
          href={videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={styles.videoCard}
        >
          {thumbnail && <img src={thumbnail} alt="" style={styles.thumb} />}
          <span style={styles.videoTitle}>{title || 'Watch on YouTube'}</span>
        </a>
      </div>
    );
  }

  if (payload.type === 'compute_stats_json') {
    const { field, stats } = payload;
    if (!stats) return null;
    return (
      <div style={styles.card}>
        <span style={styles.label}>Statistics: {field}</span>
        <ul style={styles.statsList}>
          <li>mean: {Number(stats.mean).toLocaleString(undefined, { maximumFractionDigits: 2 })}</li>
          <li>median: {Number(stats.median).toLocaleString(undefined, { maximumFractionDigits: 2 })}</li>
          <li>std: {Number(stats.std).toLocaleString(undefined, { maximumFractionDigits: 2 })}</li>
          <li>min: {Number(stats.min).toLocaleString()}</li>
          <li>max: {Number(stats.max).toLocaleString()}</li>
          <li>count: {stats.count}</li>
        </ul>
      </div>
    );
  }

  return null;
}

const styles = {
  card: { background: '#1a1a1a', padding: 12, borderRadius: 8, border: '1px solid #333' },
  label: { fontSize: 12, color: '#888', display: 'block', marginBottom: 8 },
  imgWrap: { cursor: 'pointer', borderRadius: 8, overflow: 'hidden', maxWidth: 320 },
  img: { maxWidth: '100%', height: 'auto', display: 'block' },
  actions: { marginTop: 8 },
  link: { color: '#3ea6ff', fontSize: 14 },
  modal: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalImg: { maxWidth: '95%', maxHeight: '95%', objectFit: 'contain' },
  plotWrap: { cursor: 'pointer', background: '#0f0f0f', borderRadius: 8, padding: 8 },
  linkBtn: { background: 'none', border: 'none', color: '#3ea6ff', cursor: 'pointer', padding: 0, fontSize: 14 },
  modalPlot: { background: '#1a1a1a', padding: 24, borderRadius: 12, maxWidth: '90%', maxHeight: '90%' },
  closeBtn: { marginTop: 16, padding: '8px 20px', border: 'none', background: '#333', color: '#fff', borderRadius: 6, cursor: 'pointer' },
  videoCard: { display: 'flex', alignItems: 'center', gap: 12, padding: 8, background: '#252525', borderRadius: 8, textDecoration: 'none', color: '#fff', border: '1px solid #444' },
  thumb: { width: 120, height: 68, objectFit: 'cover', borderRadius: 4 },
  videoTitle: { flex: 1 },
  statsList: { margin: 0, paddingLeft: 20, lineHeight: 1.8 }
};
