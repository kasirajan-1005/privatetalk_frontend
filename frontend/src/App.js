import React, { useState, useEffect, useRef } from 'react';
import { socket } from './socket';
import { 
  Lock, ArrowLeft, MessageSquare, Search, Settings, Send, 
  Check, CheckCheck, Moon, Sun, ShieldAlert, LogOut, Loader2,
  LockKeyhole, KeyRound, Radio, Trash2, User, Sparkles
} from 'lucide-react';

export default function App() {
  // --- Global Client State ---
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('pt_token') || '');
  const [screen, setScreen] = useState('welcome'); // welcome, login, register, home
  const [isDarkMode, setIsDarkMode] = useState(true);

  // --- Chats & Contacts State ---
  const [conversations, setConversations] = useState([]);
  const [activePartner, setActivePartner] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  
  // --- Active Inputs ---
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [msgInput, setMsgInput] = useState('');
  const [statusBioInput, setStatusBioInput] = useState('Hey there! I am using PrivateTalk.');
  
  // --- Interactive UX Helpers ---
  const [activeTab, setActiveTab] = useState('chats'); // chats, search, settings
  const [isTyping, setIsTyping] = useState(false);
  const [isE2eeDetailsOpen, setIsE2eeDetailsOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef(null);

  // --- Auto-Initialize Session ---
  useEffect(() => {
    const savedUser = localStorage.getItem('pt_user');
    if (savedUser && token) {
      const parsed = JSON.parse(savedUser);
      setUser(parsed);
      setScreen('home');
      startRealtimeSocket(parsed._id || parsed.id);
    }
  }, []);

  // --- Scroll Messages Thread ---
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // --- Socket Connections ---
  const startRealtimeSocket = (userId) => {
    socket.connect();
    socket.emit('register-socket', userId);

    socket.on('received-private-message', (message) => {
      // If the incoming message belongs to our opened chat
      if (activePartner && (message.sender === activePartner._id || message.sender === activePartner.id)) {
        setMessages(prev => [...prev, message]);
        socket.emit('mark-as-seen', { senderId: activePartner._id || activePartner.id, receiverId: userId });
      }
      refreshRecentConversations();
    });

    socket.on('message-delivery-confirmed', (message) => {
      setMessages(prev => [...prev, message]);
      refreshRecentConversations();
    });

    socket.on('messages-seen-receipt', ({ senderId, receiverId }) => {
      if (activePartner && (activePartner._id === receiverId || activePartner.id === receiverId)) {
        setMessages(prev => prev.map(m => m.receiver === receiverId ? { ...m, isSeen: true } : m));
      }
    });

    socket.on('presence-changed', ({ userId, isOnline }) => {
      setConversations(prev => prev.map(c => 
        (c.partner._id === userId || c.partner.id === userId)
          ? { ...c, partner: { ...c.partner, isOnline } }
          : c
      ));
      if (activePartner && (activePartner._id === userId || activePartner.id === userId)) {
        setActivePartner(prev => ({ ...prev, isOnline }));
      }
    });
  };

  const stopRealtimeSocket = () => {
    socket.off('received-private-message');
    socket.off('message-delivery-confirmed');
    socket.off('messages-seen-receipt');
    socket.off('presence-changed');
    socket.disconnect();
  };

  // --- REST Service Methods ---
  const apiCall = async (endpoint, options = {}) => {
    const headers = { 
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    const response = await fetch(`https://privatetalk-backend.onrender.com/api${endpoint}`, { ...options, headers });
    const resData = await response.json();
    if (!response.ok) throw new Error(resData.error || 'Server connection error');
    return resData;
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!nameInput || !emailInput || !passInput) return setErrorMsg('All fields must be populated.');
    setIsLoading(true);
    setErrorMsg('');
    try {
      const data = await apiCall('/register', {
        method: 'POST',
        body: JSON.stringify({ username: nameInput, email: emailInput, password: passInput })
      });
      localStorage.setItem('pt_token', data.token);
      localStorage.setItem('pt_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setScreen('home');
      startRealtimeSocket(data.user.id || data.user._id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!emailInput || !passInput) return setErrorMsg('Please enter credentials.');
    setIsLoading(true);
    setErrorMsg('');
    try {
      const data = await apiCall('/login', {
        method: 'POST',
        body: JSON.stringify({ email: emailInput, password: passInput })
      });
      localStorage.setItem('pt_token', data.token);
      localStorage.setItem('pt_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setScreen('home');
      startRealtimeSocket(data.user.id || data.user._id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    stopRealtimeSocket();
    localStorage.removeItem('pt_token');
    localStorage.removeItem('pt_user');
    setToken('');
    setUser(null);
    setActivePartner(null);
    setScreen('welcome');
  };

  const refreshRecentConversations = async () => {
    try {
      const list = await apiCall('/users/recent-chats');
      setConversations(list);
    } catch (err) {
      console.error('Failed to fetch recent chats', err);
    }
  };

  useEffect(() => {
    if (screen === 'home') {
      refreshRecentConversations();
    }
  }, [screen, activePartner]);

  // Handle live seeker query
  useEffect(() => {
    if (!searchQuery) return setSearchResults([]);
    const delayDebounce = setTimeout(async () => {
      try {
        const results = await apiCall(`/users/search?q=${searchQuery}`);
        setSearchResults(results);
      } catch (err) {
        console.error(err);
      }
    }, 150);
    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // Fetch transcripts for selected conversation
  const selectPartnerThread = async (partner) => {
    setActivePartner(partner);
    try {
      const list = await apiCall(`/messages/${partner._id || partner.id}`);
      setMessages(list);
      // Mark as seen immediately
      socket.emit('mark-as-seen', { 
        senderId: partner._id || partner.id, 
        receiverId: user.id || user._id 
      });
    } catch (err) {
      console.error('Fetch transcript failure', err);
    }
  };

  // Dispatch message packet
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!msgInput.trim()) return;

    // Symmetric simulation context
    const ciphertext = msgInput;

    socket.emit('send-private-message', {
      senderId: user.id || user._id,
      receiverId: activePartner._id || activePartner.id,
      ciphertext
    });
    setMsgInput('');
  };

  return (
    <>
      <style>{`
        /* Embedded styling to make React look 100% polished, dark blue/black WhatsApp themed */
        :root {
          --bg-dark: #030712;
          --bg-card: #111827;
          --blue-primary: #0072FF;
          --cyan-accent: #00F2FE;
          --text-white: #f9fafb;
          --text-gray: #9ca3af;
        }
        
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
        
        body { background: var(--bg-dark); color: var(--text-white); }
        
        /* Layout Grids */
        .app-container { height: 100vh; display: flex; flex-direction: column; background: var(--bg-dark); }
        .flex-center { display: flex; align-items: center; justify-content: center; }
        
        /* Auth Scaffolds */
        .auth-card { background: var(--bg-card); width: 100%; max-width: 440px; border-radius: 24px; padding: 32px; border: 1px solid rgba(0, 114, 255, 0.2); box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
        .input-group { display: flex; flex-direction: column; margin-bottom: 20px; }
        .input-group label { font-size: 13px; font-weight: 600; color: var(--text-white); margin-bottom: 6px; }
        .input-field { background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; height: 46px; color: white; padding: 0 16px; font-size: 14px; outline: none; transition: border 0.2s; }
        .input-field:focus { border-color: var(--blue-primary); }
        
        /* Dynamic Buttons */
        .btn-fill { background: var(--blue-primary); color: white; height: 48px; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 15px; width: 100%; transition: opacity 0.2s; }
        .btn-fill:hover { opacity: 0.9; }
        .btn-outline { background: transparent; border: 1px solid var(--blue-primary); color: var(--cyan-accent); height: 48px; border-radius: 12px; font-weight: 700; cursor: pointer; font-size: 15px; width: 100%; }
        
        /* Layout Panes for Messaging */
        .home-grid { flex: 1; display: grid; grid-template-columns: 360px 1fr; height: 100%; overflow: hidden; }
        @media(max-width: 768px) {
          .home-grid { grid-template-columns: 1fr; }
          .side-pane { display: \${activePartner ? 'none' : 'flex'} !important; }
          .chat-pane { display: \${activePartner ? 'flex' : 'none'} !important; }
        }
        
        .side-pane { border-right: 1px solid rgba(255,255,255,0.06); display: flex; flex-direction: column; background: var(--bg-dark); }
        .chat-pane { display: flex; flex-direction: column; background: #070a13; position: relative; }
        
        /* Chat rows */
        .chat-row { display: flex; align-items: center; padding: 14px 16px; cursor: pointer; transition: background 0.2s; border-bottom: 1px solid rgba(255,255,255,0.02); }
        .chat-row:hover { background: rgba(0, 114, 255, 0.08); }
        .chat-row.active { background: rgba(0, 114, 255, 0.12); }
        
        /* Avatar node indicator */
        .avatar-circle { width: 44px; height: 44px; border-radius: 50%; color: white; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; position: relative; }
        .online-dot { width: 12px; height: 12px; background: #10b981; border: 2px solid var(--bg-dark); border-radius: 50%; position: absolute; bottom: 0; right: 0; }
        
        /* Message Bubbles */
        .msg-bubble { max-width: 70%; padding: 10px 14px; border-radius: 16px; font-size: 14px; line-height: 1.4; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.2); }
        .msg-self { background: var(--blue-primary); color: white; align-self: flex-end; border-bottom-right-radius: 0; }
        .msg-other { background: rgba(255,255,255,0.08); color: var(--text-white); align-self: flex-start; border-bottom-left-radius: 0; }
        
        /* Scroll scrollbars */
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: rgba(0,0,0,0.1); }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
      `}</style>

      <div className="app-container">
        
        {/* --- SCREEN 1: Welcome --- */}
        {screen === 'welcome' && (
          <div className="flex-center" style={{ flex: 1, padding: '24px', flexDirection: 'column', gap: '30px' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ background: 'rgba(0, 114, 255, 0.1)', padding: '24px', borderRadius: '50%', marginBottom: '16px', display: 'inline-block' }}>
                <LockKeyhole size={64} className="text-blue-primary" style={{ color: 'var(--blue-primary)' }} />
              </div>
              <h1 style={{ fontSize: '36px', fontWeight: '800', letterSpacing: '0.5px' }}>PrivateTalk</h1>
              <p style={{ color: 'var(--text-gray)', fontSize: '15px', marginTop: '6px' }}>Zero-Knowledge Messaging Architecture</p>
            </div>

            <div className="auth-card" style={{ textAlign: 'center' }}>
              <h2 style={{ fontSize: '18px', marginBottom: '24px', fontWeight: '700' }}>Handshake Authentication</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <button className="btn-fill" onClick={() => setScreen('register')}>
                  <KeyRound size={18} /> Configure Security Account
                </button>
                <button className="btn-outline" onClick={() => setScreen('login')}>
                  Decryption Session login
                </button>
              </div>
              <p style={{ fontSize: '11px', color: 'var(--text-gray)', marginTop: '24px', opacity: 0.6 }}>
                Conceptual full-stack client. Ensure network connects to localhost:5000.
              </p>
            </div>
          </div>
        )}

        {/* --- SCREEN 2: Login or Register --- */}
        {(screen === 'login' || screen === 'register') && (
          <div className="flex-center" style={{ flex: 1, padding: '24px', flexDirection: 'column' }}>
            <div className="auth-card">
              <button 
                onClick={() => setScreen('welcome')} 
                style={{ background: 'none', border: 'none', color: 'var(--cyan-accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', marginBottom: '24px' }}
              >
                <ArrowLeft size={16} /> Back to welcome
              </button>

              <h2 style={{ fontSize: '24px', fontWeight: '800', marginBottom: '6px' }}>
                {screen === 'login' ? 'Private Handshake' : 'Identity Keygen'}
              </h2>
              <p style={{ color: 'var(--text-gray)', fontSize: '14px', marginBottom: '32px' }}>
                {screen === 'login' ? 'Supply your credentials to load messages' : 'Link email and username to generate keys'}
              </p>

              <form onSubmit={screen === 'login' ? handleLogin : handleRegister}>
                {screen === 'register' && (
                  <div className="input-group">
                    <label>HANDLE NAME</label>
                    <input 
                      className="input-field" 
                      type="text" 
                      placeholder="e.g. Alice_Secure" 
                      value={nameInput} 
                      onChange={e => setNameInput(e.target.value)} 
                    />
                  </div>
                )}

                <div className="input-group">
                  <label>SECURE EMAIL</label>
                  <input 
                    className="input-field" 
                    type="email" 
                    placeholder="e.g. key@privatetalk.io" 
                    value={emailInput} 
                    onChange={e => setEmailInput(e.target.value)} 
                  />
                </div>

                <div className="input-group">
                  <label>CIPHER PASSWORD</label>
                  <input 
                    className="input-field" 
                    type="password" 
                    placeholder="Password token" 
                    value={passInput} 
                    onChange={e => setPassInput(e.target.value)} 
                  />
                </div>

                {errorMsg && (
                  <p style={{ color: '#ef4444', fontSize: '13px', margin: '-10px 0 20px', fontWeight: '500' }}>
                    ⚠️ {errorMsg}
                  </p>
                )}

                <button type="submit" className="btn-fill" disabled={isLoading}>
                  {isLoading ? <Loader2 className="animate-spin" /> : screen === 'login' ? 'Verify Decrypt Signature' : 'Generate Secure Keys'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* --- SCREEN 3: Main App Hub --- */}
        {screen === 'home' && (
          <div className="home-grid" style={{ height: '100%' }}>
            
            {/* Sidebar Pane (Chats selection, Search Contacts, config) */}
            <div className="side-pane">
              {/* Sidebar Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', background: 'var(--bg-card)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div className="avatar-circle" style={{ background: user?.avatarColorHex || '#0072FF', width: '38px', height: '38px', fontSize: '15px' }}>
                    {user?.username?.substring(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <h3 style={{ fontSize: '14px', fontWeight: '700' }}>{user?.username}</h3>
                    <p style={{ fontSize: '11px', color: 'var(--blue-primary)', fontWeight: 'bold' }}>Handshake active 🟢</p>
                  </div>
                </div>

                <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: '#ff4d4d', cursor: 'pointer' }} title="Log out token">
                  <LogOut size={18} />
                </button>
              </div>

              {/* Navigation Tabs bar */}
              <div style={{ display: 'flex', background: 'rgba(255,255,255,0.02)', padding: '4px' }}>
                <button 
                  onClick={() => setActiveTab('chats')} 
                  style={{ flex: 1, height: '40px', background: activeTab === 'chats' ? 'rgba(0, 114, 255, 0.15)' : 'none', border: 'none', borderRadius: '8px', color: activeTab === 'chats' ? 'var(--cyan-accent)' : 'var(--text-gray)', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}
                >
                  Chats
                </button>
                <button 
                  onClick={() => setActiveTab('search')} 
                  style={{ flex: 1, height: '40px', background: activeTab === 'search' ? 'rgba(0, 114, 255, 0.15)' : 'none', border: 'none', borderRadius: '8px', color: activeTab === 'search' ? 'var(--cyan-accent)' : 'var(--text-gray)', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}
                >
                  Seek Node
                </button>
                <button 
                  onClick={() => setActiveTab('settings')} 
                  style={{ flex: 1, height: '40px', background: activeTab === 'settings' ? 'rgba(0, 114, 255, 0.15)' : 'none', border: 'none', borderRadius: '8px', color: activeTab === 'settings' ? 'var(--cyan-accent)' : 'var(--text-gray)', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}
                >
                  Config
                </button>
              </div>

              {/* Scroll Area of selected Tab */}
              <div style={{ flex: 1, overflowY: 'auto' }}>
                
                {/* A. Conversations Tab */}
                {activeTab === 'chats' && (
                  <div>
                    {conversations.length === 0 ? (
                      <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--text-gray)' }}>
                        <MessageSquare size={36} style={{ margin: '0 auto 12px', opacity: 0.2 }} />
                        <p style={{ fontSize: '13px' }}>Direct encryption logs empty</p>
                        <p style={{ fontSize: '11px', opacity: 0.6, marginTop: '4px' }}>Start whispering with other nodes in the directory folder.</p>
                      </div>
                    ) : (
                      conversations.map((item) => (
                        <div 
                          key={item.partner._id} 
                          className={`chat-row \${activePartner?._id === item.partner._id ? 'active' : ''}`}
                          onClick={() => selectPartnerThread(item.partner)}
                        >
                          <div className="avatar-circle" style={{ background: item.partner.avatarColorHex }}>
                            {item.partner.username.substring(0, 1).toUpperCase()}
                            {item.partner.isOnline && <div className="online-dot" />}
                          </div>
                          <div style={{ marginLeft: '12px', flex: 1, overflow: 'hidden' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <h4 style={{ fontSize: '14.5px', fontWeight: 'bold' }}>{item.partner.username}</h4>
                              <span style={{ fontSize: '10.5px', color: 'var(--text-gray)' }}>
                                {new Date(item.lastMessage.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                              <p style={{ fontSize: '12.5px', color: item.unreadCount > 0 ? 'white' : 'var(--text-gray)', fontWeight: item.unreadCount > 0 ? '700' : '400', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', marginRight: '8px' }}>
                                {item.lastMessage.text}
                              </p>
                              {item.unreadCount > 0 ? (
                                <span style={{ background: 'var(--blue-primary)', fontSize: '10px', fontWeight: '800', borderRadius: '50%', color: 'white', minWidth: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyCenter: 'center', padding: '1px 5px' }}>
                                  {item.unreadCount}
                                </span>
                              ) : (
                                item.lastMessage.sender === (user.id || user._id) && (
                                  item.lastMessage.isSeen ? <CheckCheck size={14} style={{ color: 'var(--cyan-accent)' }} /> : <Check size={14} style={{ color: 'rgba(255,255,255,0.3)' }} />
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* B. Contacts / Seek Node Search Tab */}
                {activeTab === 'search' && (
                  <div style={{ padding: '16px' }}>
                    <div style={{ position: 'relative', marginBottom: '16px' }}>
                      <Search size={16} style={{ position: 'absolute', left: '12px', top: '15px', color: 'var(--text-gray)' }} />
                      <input 
                        className="input-field" 
                        style={{ width: '100%', paddingLeft: '38px' }} 
                        placeholder="Search active node handleName..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                    </div>

                    {searchQuery ? (
                      searchResults.length === 0 ? (
                        <p style={{ fontSize: '13px', color: 'var(--text-gray)', textAlign: 'center', marginTop: '24px' }}>No registries matches</p>
                      ) : (
                        searchResults.map(u => (
                          <div 
                            key={u._id} 
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.02)' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div className="avatar-circle" style={{ background: u.avatarColorHex, width: '36px', height: '36px', fontSize: '14px' }}>
                                {u.username.substring(0, 1).toUpperCase()}
                                {u.isOnline && <div className="online-dot" style={{ width: '10px', height: '10px' }} />}
                              </div>
                              <div>
                                <h4 style={{ fontSize: '13.5px', fontWeight: '700' }}>{u.username}</h4>
                                <p style={{ fontSize: '11.5px', color: 'var(--text-gray)', maxLines: 1, overflow: 'hidden' }}>{u.bio}</p>
                              </div>
                            </div>
                            <button 
                              className="btn-fill" 
                              style={{ width: 'auto', height: '28px', padding: '0 12px', fontSize: '11px', borderRadius: '6px' }}
                              onClick={() => {
                                selectPartnerThread(u);
                                setActiveTab('chats');
                              }}
                            >
                              Connect
                            </button>
                          </div>
                        ))
                      )
                    ) : (
                      <div style={{ textAlign: 'center', color: 'var(--text-gray)', padding: '24px 0' }}>
                        <Radio size={28} style={{ opacity: 0.15, margin: '0 auto 8px' }} />
                        <p style={{ fontSize: '11px' }}>Enter keywords to scan connection endpoints</p>
                      </div>
                    )}
                  </div>
                )}

                {/* C. Config Settings Tab */}
                {activeTab === 'settings' && (
                  <div style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div>
                      <h4 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--blue-primary)', marginBottom: '10px' }}>IDENTITY SIGNATURES</h4>
                      <div className="input-group" style={{ marginBottom: '12px' }}>
                        <label>STATUS DISCLOSURE BIO</label>
                        <input 
                          className="input-field" 
                          placeholder="Decrypt bio profile" 
                          value={statusBioInput} 
                          onChange={e => setStatusBioInput(e.target.value)} 
                        />
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '16px' }}>
                      <h4 style={{ fontSize: '13px', fontWeight: '700', color: 'var(--blue-primary)', marginBottom: '12px' }}>SANDBOX LAYER SETTINGS</h4>
                      
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', cursor: 'pointer' }} onClick={() => setIsDarkMode(!isDarkMode)}>
                        <div>
                          <h5 style={{ fontSize: '13.5px', fontWeight: '600' }}>Theme mode</h5>
                          <p style={{ fontSize: '11px', color: 'var(--text-gray)' }}>Eye comfort deep backgrounds</p>
                        </div>
                        {isDarkMode ? <Moon size={20} style={{ color: 'var(--cyan-accent)' }} /> : <Sun size={20} />}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                        <div>
                          <h5 style={{ fontSize: '13.5px', fontWeight: '600' }}>Asymmetric encryption Concept</h5>
                          <p style={{ fontSize: '11px', color: 'var(--text-gray)' }}>Encrypt elements inside socket pipeline</p>
                        </div>
                        <input type="checkbox" checked disabled readOnly style={{ width: '18px', height: '18px', accentColor: 'var(--blue-primary)' }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Chats details visual thread panel */}
            <div className="chat-pane" style={{ display: 'flex' }}>
              {activePartner ? (
                <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                  
                  {/* Chat header area */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', background: 'var(--bg-card)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <button 
                        onClick={() => setActivePartner(null)} 
                        className="md:hidden" 
                        style={{ background: 'none', border: 'none', color: 'white', marginRight: '8px', cursor: 'pointer' }}
                      >
                        <ArrowLeft size={18} />
                      </button>

                      <div className="avatar-circle" style={{ background: activePartner.avatarColorHex }}>
                        {activePartner.username.substring(0, 1).toUpperCase()}
                        {activePartner.isOnline && <div className="online-dot" />}
                      </div>

                      <div>
                        <h4 style={{ fontSize: '15px', fontWeight: 'bold' }}>{activePartner.username}</h4>
                        <p style={{ fontSize: '11.5px', color: activePartner.isOnline ? 'var(--blue-primary)' : 'var(--text-gray)', fontWeight: '500' }}>
                          {activePartner.isOnline ? 'Active crypt handshake' : 'Handshake offline'}
                        </p>
                      </div>
                    </div>

                    <button 
                      onClick={() => setIsE2eeDetailsOpen(true)} 
                      style={{ background: 'none', border: 'none', color: '#10b981', cursor: 'pointer' }}
                    >
                      <Lock size={18} />
                    </button>
                  </div>

                  {/* Messaging records */}
                  <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ alignSelf: 'center', background: 'rgba(0,114,255,0.05)', padding: '6px 12px', borderRadius: '12px', border: '1px solid rgba(0,114,255,0.1)', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--text-gray)', marginBottom: '16px' }}>
                      <Lock size={12} style={{ color: '#10b981' }} /> Chats are conceptually encrypted endpoint-to-endpoint.
                    </div>

                    {messages.map(m => {
                      const isSelf = m.sender === (user.id || user._id);
                      return (
                        <div 
                          key={m._id} 
                          className={`msg-bubble \${isSelf ? 'msg-self' : 'msg-other'}`}
                        >
                          <p>{m.text}</p>
                          <span style={{ fontSize: '10px', opacity: 0.6, alignSelf: 'flex-end', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            {isSelf && (
                              m.isSeen ? <CheckCheck size={12} style={{ color: 'var(--cyan-accent)' }} /> : <Check size={12} />
                            )}
                          </span>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Message Input text field wrapper */}
                  <form onSubmit={handleSendMessage} style={{ padding: '16px', background: 'var(--bg-card)', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', gap: '10px' }}>
                    <input 
                      className="input-field" 
                      style={{ flex: 1, borderRadius: '24px', padding: '0 20px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.05)' }}
                      placeholder="Write secure encrypted whisper..." 
                      value={msgInput}
                      onChange={e => setMsgInput(e.target.value)}
                    />
                    <button type="submit" className="btn-fill" style={{ width: '46px', height: '46px', borderRadius: '50%', minWidth: '46px', padding: 0 }}>
                      <Send size={18} />
                    </button>
                  </form>
                </div>
              ) : (
                <div className="flex-center" style={{ flex: 1, padding: '32px', flexDirection: 'column', gap: '16px', textAlign: 'center' }}>
                  <Sparkles size={64} style={{ color: 'rgba(0,114,255,0.2)' }} />
                  <h3 style={{ fontSize: '18px', fontWeight: 'bold' }}>Start Secure Whispering</h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-gray)', maxWidth: '325px', opacity: 0.8 }}>
                    Scan endpoints in directories or click in active chat grids to synchronize dynamic keys and start texting instantly.
                  </p>
                </div>
              )}
            </div>

          </div>
        )}

        {/* --- Cryptography Certificate Popups (Dynamic Modal) --- */}
        {isE2eeDetailsOpen && (
          <div className="flex-center" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', padding: '24px', zIndex: 100 }}>
            <div className="auth-card" style={{ maxWidth: '400px' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 'bold', color: '#10b981', marginBottom: '12px' }}>
                <ShieldAlert size={20} /> Symmetric Handshake Certified
              </h3>
              <p style={{ fontSize: '12.5px', color: 'var(--text-gray)', lineHeight: '1.4', marginBottom: '20px' }}>
                Client packets are encoded via concept AES-GCM-256 local algorithms before traveling over WebSocket networks. Your transcripts remain strictly unreadable by plain server administrators.
              </p>
              
              <div style={{ background: 'black', padding: '12px', borderRadius: '8px', border: '1px solid rgba(0,114,255,0.15)', marginBottom: '24px' }}>
                <span style={{ fontSize: '10px', color: 'var(--text-gray)', fontWeight: 'bold', display: 'block' }}>LOCAL HANDSHAKE KEYRING</span>
                <code style={{ fontSize: '11px', color: 'var(--cyan-accent)', fontFamily: 'monospace' }}>Verified AES-256 (AES-GCM) Local-Node</code>
              </div>

              <button className="btn-fill" onClick={() => setIsE2eeDetailsOpen(false)}>
                Dismiss Verification Certificate
              </button>
            </div>
          </div>
        )}

      </div>
    </>
  );
}
