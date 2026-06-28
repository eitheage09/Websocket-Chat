// ========== 全局状态 ==========
const Store = {
    user: null,
    username: localStorage.getItem('chat_username') || '',
    password: localStorage.getItem('chat_password') || '',
    
    sessions: [],
    currentSessionId: null,
    currentSession: null,
    
    // ⭐ 核心：按 sessionId 存储消息
    messagesMap: {},
    
    onlineUsers: [],
    onlineCount: 0,
    onlineNames: [],
    
    isConnected: false,
    ws: null,
    
    listeners: {},

    // ================================================================
    // 用户相关
    // ================================================================
    
    setUser(user) {
        this.user = user;
        this.notify('user', user);
    },

    async loadUserInfo() {
        if (!this.username) return;
        try {
            const response = await fetch(`/api/users/${this.username}`);
            if (!response.ok) throw new Error('加载用户信息失败');
            const data = await response.json();
            this.setUser(data);
            return data;
        } catch (error) {
            console.error('加载用户信息失败:', error);
            return null;
        }
    },

    // ================================================================
    // 会话相关
    // ================================================================
    
    setSessions(sessions) {
        this.sessions = sessions;
        this.notify('sessions', sessions);
    },

    async loadSessions() {
        if (!this.user || !this.user.id) {
            await this.loadUserInfo();
            if (!this.user || !this.user.id) return;
        }
        
        try {
            const response = await fetch(`/api/sessions/${this.user.id}`);
            if (!response.ok) throw new Error('加载会话失败');
            const data = await response.json();
            this.setSessions(data);
            
            if (data.length > 0 && !this.currentSessionId) {
                this.setCurrentSession(data[0].id);
            }
            return data;
        } catch (error) {
            console.error('加载会话失败:', error);
            return [];
        }
    },

    // ================================================================
    // 当前会话管理
    // ================================================================
    
    setCurrentSession(sessionId) {
        const id = Number(sessionId);
        this.currentSessionId = id;
        this.currentSession = this.sessions.find(s => s.id === id) || null;
        
        this.notify('currentSession', this.currentSession);
        
        const messages = this.getMessages(id);
        this.notify('messages', {
            sessionId: id,
            messages: messages
        });
        
        if (messages.length === 0) {
            this.loadMessages(id);
        }
    },

    // ================================================================
    // 消息管理（核心）
    // ================================================================
    
    getMessages(sessionId) {
        const id = Number(sessionId);
        return this.messagesMap[id] || [];
    },

    setMessagesForSession(sessionId, messages) {
        const id = Number(sessionId);
        const sorted = (messages || []).slice().sort((a, b) => {
            return new Date(a.created_at) - new Date(b.created_at);
        });
        this.messagesMap[id] = sorted;
        this.notify('messages', {
            sessionId: id,
            messages: sorted
        });
    },

    // ⭐ 添加消息到指定会话（按时间排序）
    addMessageToSession(sessionId, message) {
        const id = Number(sessionId);
        if (!this.messagesMap[id]) {
            this.messagesMap[id] = [];
        }
        
        // 去重
        const exists = this.messagesMap[id].some(m => m.id === message.id);
        if (!exists) {
            if (!message.created_at) {
                message.created_at = new Date().toISOString();
            }
            this.messagesMap[id].push(message);
            
            // 按时间排序
            this.messagesMap[id].sort((a, b) => {
                return new Date(a.created_at) - new Date(b.created_at);
            });
            
            // 通知更新
            this.notify('messages', {
                sessionId: id,
                messages: this.messagesMap[id]
            });
            this.notify('sessionUpdate', { sessionId: id });
        }
    },

    addMessage(message) {
        const sessionId = message.session_id;
        if (sessionId) {
            this.addMessageToSession(sessionId, message);
        }
    },

    async loadMessages(sessionId) {
        const id = Number(sessionId);
        try {
            const response = await fetch(`/api/messages/${id}?limit=100`);
            if (!response.ok) throw new Error('加载消息失败');
            const data = await response.json();
            this.setMessagesForSession(id, data);
            this._saveToLocal(id, data);
            return data;
        } catch (error) {
            console.warn('加载消息失败，使用本地缓存:', error);
            const localData = this._loadFromLocal(id);
            if (localData.length > 0) {
                this.setMessagesForSession(id, localData);
            }
            return localData;
        }
    },

    // ================================================================
    // localStorage 持久化
    // ================================================================
    
    _saveToLocal(sessionId, messages) {
        try {
            const key = `chat_history_${this.username}_${sessionId}`;
            localStorage.setItem(key, JSON.stringify(messages));
        } catch (e) {
            console.warn('保存失败:', e);
        }
    },

    _loadFromLocal(sessionId) {
        try {
            const key = `chat_history_${this.username}_${sessionId}`;
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : [];
        } catch (e) {
            return [];
        }
    },

    saveMessageToLocal(message) {
        try {
            const sessionId = message.session_id;
            if (!sessionId) return;
            const key = `chat_history_${this.username}_${sessionId}`;
            let history = JSON.parse(localStorage.getItem(key) || '[]');
            const exists = history.some(m => m.id === message.id);
            if (!exists) {
                history.push(message);
                if (history.length > 200) history = history.slice(-200);
                localStorage.setItem(key, JSON.stringify(history));
            }
        } catch (e) {
            console.warn('保存失败:', e);
        }
    },

    // ================================================================
    // 在线用户
    // ================================================================
    
    setOnlineUsers(users, count) {
        this.onlineUsers = users || [];
        this.onlineCount = count || 0;
        this.notify('onlineUsers', { 
            users: this.onlineUsers, 
            count: this.onlineCount,
            online_names: this.onlineNames 
        });
    },

    // ================================================================
    // 连接状态
    // ================================================================
    
    setConnected(status) {
        this.isConnected = status;
        this.notify('connection', status);
    },

    // ================================================================
    // 事件系统
    // ================================================================
    
    on(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    },

    off(event, callback) {
        if (!this.listeners[event]) return;
        if (callback) {
            this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
        } else {
            delete this.listeners[event];
        }
    },

    notify(event, data) {
        if (this.listeners[event]) {
            this.listeners[event].forEach(cb => {
                try { cb(data); } catch (e) { console.error('事件回调失败:', e); }
            });
        }
    },

    // ================================================================
    // 调试
    // ================================================================
    
    debug() {
        console.log('===== Store Debug =====');
        console.log('username:', this.username);
        console.log('user:', this.user);
        console.log('sessions:', this.sessions.length);
        console.log('currentSessionId:', this.currentSessionId);
        console.log('messagesMap keys:', Object.keys(this.messagesMap));
        console.log('isConnected:', this.isConnected);
        console.log('=======================');
        for (const [key, messages] of Object.entries(this.messagesMap)) {
            console.log(`  会话 ${key}: ${messages.length} 条消息`);
        }
    }
};

if (Store.username) {
    Store.loadUserInfo();
}

window.Store = Store;
console.log('📦 Store 已初始化');