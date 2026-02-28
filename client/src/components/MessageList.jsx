import { useEffect, useRef } from 'react';
import ToolResult from './ToolResult';

export default function MessageList({ messages, loading }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  return (
    <div style={styles.container}>
      {messages.length === 0 && (
        <div style={styles.placeholder}>
          Start a conversation or drag a channel JSON file here to analyze it.
        </div>
      )}
      {messages.map((msg, i) => (
        <div key={i} style={{ ...styles.bubble, ...(msg.role === 'user' ? styles.userBubble : styles.assistantBubble) }}>
          <span style={styles.role}>{msg.role === 'user' ? 'You' : 'Assistant'}</span>
          {msg.content && <p style={styles.text}>{msg.content}</p>}
          {msg.toolResultPayloads?.length > 0 && (
            <div style={styles.toolResults}>
              {msg.toolResultPayloads.map((payload, j) => (
                <ToolResult key={j} payload={payload} />
              ))}
            </div>
          )}
        </div>
      ))}
      {loading && (
        <div style={{ ...styles.bubble, ...styles.assistantBubble }}>
          <span style={styles.role}>Assistant</span>
          <p style={styles.text}>Thinking…</p>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}

const styles = {
  container: { flex: 1, overflow: 'auto', padding: 16 },
  placeholder: { color: '#666', textAlign: 'center', padding: 48 },
  bubble: { marginBottom: 16, padding: 14, borderRadius: 12, maxWidth: '85%' },
  userBubble: { background: '#1a3a5c', marginLeft: 'auto' },
  assistantBubble: { background: '#252525' },
  role: { fontSize: 12, color: '#888', display: 'block', marginBottom: 6 },
  text: { margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
  toolResults: { marginTop: 12, display: 'flex', flexDirection: 'column', gap: 12 }
};
