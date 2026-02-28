import { useState, useRef } from 'react';
import MessageList from './MessageList';
import ToolResult from './ToolResult';

const API = '/api';

export default function Chat({ user }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [channelJson, setChannelJson] = useState(null);
  const [channelJsonSummary, setChannelJsonSummary] = useState('');
  const [anchorImageBase64, setAnchorImageBase64] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  const sendMessage = async (text, appendedJson = null) => {
    const content = text?.trim() || input.trim();
    if (!content && !appendedJson) return;

    const userMsg = { role: 'user', content };
    setMessages((m) => [...m, userMsg]);
    setInput('');
    setLoading(true);

    let jsonToSend = channelJson;
    let summary = channelJsonSummary;
    if (appendedJson && Array.isArray(appendedJson)) {
      jsonToSend = appendedJson;
      const count = appendedJson.length;
      const first = appendedJson[0];
      const fields = first ? Object.keys(first).slice(0, 8).join(', ') : '';
      summary = `${count} videos. Sample fields: ${fields}`;
      setChannelJson(appendedJson);
      setChannelJsonSummary(summary);
    }

    try {
      const res = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg].map(({ role, content }) => ({ role, content })),
          user: { first_name: user?.first_name, last_name: user?.last_name },
          channelJson: jsonToSend,
          channelJsonSummary: summary,
          anchorImageBase64: anchorImageBase64 || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');

      const assistantContent = data.content || '';
      const toolPayloads = data.toolResultPayloads || [];
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: assistantContent,
          toolResultPayloads: toolPayloads
        }
      ]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `Error: ${err.message}`, toolResultPayloads: [] }]);
    } finally {
      setLoading(false);
      setAnchorImageBase64(null);
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target?.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const b64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      setAnchorImageBase64(b64);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        const b64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
        setAnchorImageBase64(b64);
      };
      reader.readAsDataURL(file);
      return;
    }
    if (!file.name.endsWith('.json')) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const arr = Array.isArray(data) ? data : data.videos ? data.videos : [data];
        if (arr.length) {
          setChannelJson(arr);
          setChannelJsonSummary(`${arr.length} videos loaded.`);
          sendMessage('I loaded the channel JSON file. What would you like to know?', arr);
        }
      } catch (_) {
        setMessages((m) => [...m, { role: 'assistant', content: 'Could not parse JSON file.', toolResultPayloads: [] }]);
      }
    };
    reader.readAsText(file);
  };

  const handleFileSelect = (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const arr = Array.isArray(data) ? data : data.videos ? data.videos : [data];
        if (arr.length) {
          setChannelJson(arr);
          setChannelJsonSummary(`${arr.length} videos loaded.`);
          sendMessage('I loaded the channel JSON file. What would you like to know?', arr);
        }
      } catch (_) {
        setMessages((m) => [...m, { role: 'assistant', content: 'Could not parse JSON file.', toolResultPayloads: [] }]);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      style={styles.wrapper}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {dragOver && (
        <div style={styles.dropOverlay}>
          Drop JSON file to load channel data
        </div>
      )}
      <div style={styles.area}>
        <MessageList messages={messages} loading={loading} />
        <div style={styles.footer}>
          <input type="file" ref={fileInputRef} accept=".json" onChange={handleFileSelect} style={{ display: 'none' }} />
          <input type="file" ref={imageInputRef} accept="image/*" onChange={handleImageSelect} style={{ display: 'none' }} />
          <button type="button" style={styles.attachBtn} onClick={() => fileInputRef.current?.click()} title="Load channel JSON">📎 JSON</button>
          <button type="button" style={styles.attachBtn} onClick={() => imageInputRef.current?.click()} title="Anchor image for generation">🖼 Image</button>
          {anchorImageBase64 && (
            <span style={styles.anchorHint}>Image attached</span>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
            placeholder={channelJson ? 'Ask about the channel data…' : 'Type a message or drag a channel JSON file here…'}
            style={styles.input}
          />
          <button onClick={() => sendMessage()} disabled={loading} style={styles.sendBtn}>
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  wrapper: { flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' },
  dropOverlay: { position: 'absolute', inset: 0, background: 'rgba(62,166,255,0.15)', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, border: '2px dashed #3ea6ff', borderRadius: 8 },
  area: { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 },
  footer: { display: 'flex', gap: 8, padding: 12, background: '#1a1a1a', borderTop: '1px solid #333' },
  attachBtn: { padding: '10px 14px', border: '1px solid #444', background: '#252525', color: '#ccc', borderRadius: 8, cursor: 'pointer' },
  anchorHint: { fontSize: 12, color: '#3ea6ff' },
  input: { flex: 1, padding: '12px 16px', borderRadius: 8, border: '1px solid #333', background: '#0f0f0f', color: '#fff', fontSize: 16 },
  sendBtn: { padding: '12px 20px', border: 'none', background: '#c00', color: '#fff', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }
};
