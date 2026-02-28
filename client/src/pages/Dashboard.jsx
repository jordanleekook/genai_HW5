import { useState } from 'react';
import { Link } from 'react-router-dom';
import Chat from '../components/Chat';
import YouTubeChannelDownload from '../components/YouTubeChannelDownload';

export default function Dashboard({ user, onLogout }) {
  const [tab, setTab] = useState('chat');

  return (
    <div style={styles.layout}>
      <header style={styles.header}>
        <h1 style={styles.logo}>YouTube AI Chat Assistant</h1>
        <nav style={styles.nav}>
          <button
            style={{ ...styles.tab, ...(tab === 'chat' ? styles.tabActive : {}) }}
            onClick={() => setTab('chat')}
          >
            Chat
          </button>
          <button
            style={{ ...styles.tab, ...(tab === 'youtube' ? styles.tabActive : {}) }}
            onClick={() => setTab('youtube')}
          >
            YouTube Channel Download
          </button>
        </nav>
        <div style={styles.user}>
          <span style={styles.userName}>{user?.first_name} {user?.last_name}</span>
          <button onClick={onLogout} style={styles.logout}>Log out</button>
        </div>
      </header>
      <main style={styles.main}>
        {tab === 'chat' && <Chat user={user} />}
        {tab === 'youtube' && <YouTubeChannelDownload />}
      </main>
    </div>
  );
}

const styles = {
  layout: { display: 'flex', flexDirection: 'column', minHeight: '100vh' },
  header: { display: 'flex', alignItems: 'center', gap: 24, padding: '12px 24px', background: '#1a1a1a', borderBottom: '1px solid #333' },
  logo: { margin: 0, fontSize: 18, fontWeight: 600 },
  nav: { display: 'flex', gap: 8 },
  tab: { padding: '8px 16px', border: 'none', background: 'transparent', color: '#888', cursor: 'pointer', borderRadius: 6 },
  tabActive: { background: '#333', color: '#fff' },
  user: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 },
  userName: { color: '#aaa' },
  logout: { padding: '6px 12px', border: '1px solid #555', background: 'transparent', color: '#ccc', borderRadius: 6, cursor: 'pointer' },
  main: { flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }
};
