// ========== UI 渲染管理器 ==========
class UIManager {
    constructor() {
        console.log('🔄 UIManager 构造函数执行');
        this.emojiList = [
            '😊', '😂', '🤣', '❤️', '💕', '👍', '👏', '🎉',
            '🔥', '✨', '💪', '🤔', '😎', '🥳', '😍', '🤗',
            '😅', '😭', '😱', '💀', '👀', '🙈', '💯', '🌟',
            '🍺', '🎊', '🌈', '💖', '😘', '💋', '🤞', '👌'
        ];
        this.emojiPickerVisible = false;
        this.initialized = false;
        this.isInputReady = false;
        this.username = Store.username || '';
        this.chatMode = 'group';
        this.privateTarget = null;
        this.currentSessionId = null;
        this.currentMessages = [];
        this.isCreatingPrivate = false;
    }

    init() {
        if (this.initialized) {
            console.log('⚠️ UIManager 已初始化，跳过');
            return;
        }

        this.username = Store.username;
        if (!this.username) {
            console.warn('⚠️ 未登录，跳转到登录页');
            window.location.href = '/static/login.html';
            return;
        }

        console.log('🚀 UIManager 初始化开始...');
        this.initialized = true;

        const nameEl = document.getElementById('myUsername');
        if (nameEl) {
            nameEl.textContent = this.username;
            console.log('✅ 用户名已设置:', this.username);
        }

        const input = document.getElementById('messageInput');
        const sendBtn = document.getElementById('sendBtn');
        if (input) {
            input.disabled = false;
            input.placeholder = '输入消息...';
            this.isInputReady = true;
            console.log('✅ 输入框已启用');
        }
        if (sendBtn) {
            sendBtn.disabled = false;
            console.log('✅ 发送按钮已启用');
        }

        this._renderEmojiPicker();
        this._bindEvents();

        if (window.WSManager) {
            console.log('🔄 连接 WebSocket...');
            window.WSManager.connect(this.username, Store.password);
        } else {
            console.error('❌ WSManager 未定义');
        }

        Store.on('sessions', this._onSessionsUpdate.bind(this));
        Store.on('currentSession', this._onCurrentSessionChange.bind(this));
        Store.on('messages', this._onMessagesUpdate.bind(this));
        Store.on('sessionUpdate', this._onSessionUpdate.bind(this));
        Store.on('user', this._onUserUpdate.bind(this));
        Store.on('onlineUsers', this._onOnlineUsersUpdate.bind(this));
        Store.on('connection', this._onConnectionChange.bind(this));

        if (!Store.user) {
            Store.loadUserInfo();
        }
        setTimeout(() => {
            if (Store.user) {
                Store.loadSessions();
            }
        }, 500);

        console.log('✅ UIManager 初始化完成');
    }

    _onConnectionChange(status) {
        console.log('🔗 连接状态变化:', status);
        this.setConnected(status);
    }

    setConnected(status) {
        console.log('🔗 setConnected:', status);
        const input = document.getElementById('messageInput');
        const sendBtn = document.getElementById('sendBtn');
        if (input) {
            input.disabled = !status;
            input.placeholder = status ? '输入消息...' : '⏳ 连接中...';
        }
        if (sendBtn) {
            sendBtn.disabled = !status;
        }
    }

    _onUserUpdate(user) {
        console.log('👤 用户信息更新:', user);
        if (user) {
            const nameEl = document.getElementById('myUsername');
            if (nameEl) nameEl.textContent = user.nickname || user.username;
            const avatarEl = document.getElementById('myAvatar');
            if (avatarEl) {
                avatarEl.src = user.avatar || '/static/images/default_avatar.png';
            }
        }
    }

    _onSessionsUpdate(sessions) {
        console.log('📋 会话列表更新:', sessions ? sessions.length : 0);
        this.renderSessions(sessions);
    }

    // ⭐⭐⭐ 群组头像从 session.avatar 加载
// app/static/js/ui.js - 修复 renderSessions 方法

    renderSessions(sessions) {
        const container = document.getElementById('sessionList');
        if (!container) {
            console.warn('⚠️ 未找到 sessionList 元素');
            return;
        }

        if (!sessions || sessions.length === 0) {
            container.innerHTML = `
                <div style="text-align:center;color:var(--text-light);padding:20px;font-size:14px;">
                    <div style="font-size:32px;margin-bottom:8px;">💬</div>
                    暂无会话<br>
                    <span style="font-size:12px;">点击左侧用户发起私聊</span>
                </div>
            `;
            return;
        }

        let html = '';
        for (const session of sessions) {
            const isActive = session.id === this.currentSessionId;
            const isGroup = session.type === 'group' || session.session_type === 'group';
            
            // ⭐ 群组头像：从 session.avatar 加载
            let avatarHtml = '';
            let name = session.name || '会话';
            let otherUser = null;
            
            // ⭐ 调试：打印 session 数据
            console.log('📋 渲染会话:', session.id, session.name, '类型:', session.type, '头像:', session.avatar);
            
            if (isGroup) {
                // 群组：使用 session.avatar 字段
                let avatarUrl = session.avatar || '/static/images/default_group.png';
                
                // 检查是否是图片URL（以 http 或 / 开头）
                if (avatarUrl.startsWith('http') || avatarUrl.startsWith('/')) {
                    avatarHtml = `<img class="avatar group-avatar" src="${avatarUrl}" alt="${session.name}" onerror="this.src='/static/images/default_group.png'">`;
                } else {
                    // 如果是 emoji 或文字，显示为文字
                    avatarHtml = `<div class="avatar group-avatar" style="background:var(--primary-light);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--primary);">${avatarUrl}</div>`;
                }
                name = session.name || '群聊';
                console.log('   ✅ 群组头像:', avatarUrl);
            } else {
                // 私聊：显示对方头像
                otherUser = session.other_user;
                if (otherUser) {
                    const avatarUrl = otherUser.avatar || '/static/images/default_avatar.png';
                    avatarHtml = `<img class="avatar" src="${avatarUrl}" alt="${otherUser.nickname || otherUser.username}" onerror="this.src='/static/images/default_avatar.png'">`;
                    name = otherUser.nickname || otherUser.username || '未知用户';
                } else {
                    avatarHtml = `<div class="avatar" style="background:#e0e0e8;display:flex;align-items:center;justify-content:center;font-size:18px;">👤</div>`;
                }
            }

            // 获取该会话的最新消息
            const sessionMessages = Store.getMessages(session.id);
            let preview = '点击开始聊天';
            let lastTime = '';
            let senderName = '';
            
            if (sessionMessages && sessionMessages.length > 0) {
                const lastMsg = sessionMessages[sessionMessages.length - 1];
                if (lastMsg) {
                    senderName = lastMsg.nickname || lastMsg.username || '';
                    
                    if (lastMsg.message_type === 'image') {
                        preview = '📷 [图片]';
                    } else if (lastMsg.message_type === 'file') {
                        preview = '📎 [文件]';
                    } else if (lastMsg.message_type === 'system') {
                        preview = '📢 ' + (lastMsg.content || '系统消息');
                    } else {
                        preview = lastMsg.content || '';
                    }
                    
                    if (preview.length > 30) {
                        preview = preview.substring(0, 30) + '...';
                    }
                    
                    if (isGroup && senderName && senderName !== Store.username) {
                        preview = `${senderName}: ${preview}`;
                    }
                    
                    if (lastMsg.created_at) {
                        try {
                            const date = new Date(lastMsg.created_at);
                            if (!isNaN(date.getTime())) {
                                lastTime = date.toLocaleTimeString('zh-CN', { 
                                    hour: '2-digit', 
                                    minute: '2-digit',
                                    hour12: false 
                                });
                            }
                        } catch (e) {}
                    }
                }
            } else if (session.last_message_at) {
                try {
                    const date = new Date(session.last_message_at);
                    if (!isNaN(date.getTime())) {
                        lastTime = date.toLocaleTimeString('zh-CN', { 
                            hour: '2-digit', 
                            minute: '2-digit',
                            hour12: false 
                        });
                    }
                } catch (e) {}
            }

            // ⭐⭐⭐ 修复：在这里定义 statusDot
            let statusDot = '';
            if (!isGroup && otherUser) {
                const isOnline = Store.onlineNames && Store.onlineNames.includes(otherUser.username);
                statusDot = `<span style="font-size:10px;color:${isOnline ? '#2ECC71' : '#999'};">${isOnline ? '🟢' : '⚪'}</span>`;
            }

            // 群组显示成员数
            let memberBadge = '';
            if (isGroup && session.member_count) {
                memberBadge = `<span style="font-size:10px;color:var(--text-light);">👥 ${session.member_count}</span>`;
            }

            html += `
                <div class="session-item ${isActive ? 'active' : ''}" 
                    data-session-id="${session.id}"
                    data-session-type="${isGroup ? 'group' : 'private'}"
                    data-other-user="${otherUser ? otherUser.username : ''}">
                    ${avatarHtml}
                    <div class="info">
                        <div class="name">${statusDot} ${name}</div>
                        <div class="preview">${preview}</div>
                    </div>
                    <div class="meta">
                        <div class="time">${lastTime}</div>
                        ${memberBadge}
                    </div>
                </div>
            `;
        }

        container.innerHTML = html;
        console.log('✅ 会话列表已渲染，数量:', sessions.length);
    }

    selectSession(sessionId) {
        console.log('📌 selectSession 被调用, sessionId:', sessionId);
        
        const id = Number(sessionId);
        if (isNaN(id) || id <= 0) {
            console.warn('⚠️ 无效的会话ID:', sessionId);
            return;
        }
        
        const session = Store.sessions.find(s => s.id === id);
        if (!session) {
            console.warn('⚠️ 未找到会话:', sessionId);
            return;
        }

        console.log('📌 找到会话:', session.name, '类型:', session.type);
        
        this.currentSessionId = id;
        
        if (session.type === 'group') {
            this.chatMode = 'group';
            this.privateTarget = null;
            console.log('📌 切换到群聊模式:', session.name);
        } else if (session.type === 'private') {
            this.chatMode = 'private';
            this.privateTarget = session.other_user ? session.other_user.username : null;
            console.log('📌 切换到私聊模式，对象:', this.privateTarget);
        }
        
        Store.setCurrentSession(id);
        
        document.querySelectorAll('.session-item').forEach(el => {
            const elId = parseInt(el.dataset.sessionId);
            el.classList.toggle('active', elId === id);
        });
        
        const messages = Store.getMessages(id);
        const sorted = messages.slice().sort((a, b) => {
            const timeA = new Date(a.created_at).getTime();
            const timeB = new Date(b.created_at).getTime();
            return timeA - timeB;
        });
        console.log('📌 当前会话消息数量:', sorted.length);
        this.renderMessages(sorted);
    }

    _onCurrentSessionChange(session) {
        console.log('📌 当前会话变化:', session ? session.id : 'null');
        
        if (session) {
            this.currentSessionId = Number(session.id);
            console.log('✅ currentSessionId 已同步:', this.currentSessionId);
        } else {
            this.currentSessionId = null;
        }
        
        const titleEl = document.getElementById('sessionTitle');
        if (!titleEl) return;

        if (!session) {
            titleEl.innerHTML = `<span class="session-icon">💬</span> <span class="session-name">选择会话开始聊天</span>`;
            this.setConnected(false);
            return;
        }

        const isGroup = session.type === 'group';
        let icon = '💬';
        let name = session.name || '会话';
        
        if (isGroup) {
            // ⭐⭐⭐ 群组头像从 session.avatar 加载
            const avatarUrl = session.avatar || '/static/images/default_group.png';
            if (avatarUrl.startsWith('http') || avatarUrl.startsWith('/')) {
                icon = `<img src="${avatarUrl}" style="width:28px;height:28px;border-radius:10px;object-fit:cover;vertical-align:middle;" onerror="this.src='/static/images/default_group.png'">`;
            } else {
                icon = avatarUrl; // emoji
            }
            name = session.name || '群聊';
        } else if (session.other_user) {
            // 私聊：显示对方头像
            const other = session.other_user;
            const avatarUrl = other.avatar || '/static/images/default_avatar.png';
            icon = `<img src="${avatarUrl}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;vertical-align:middle;" onerror="this.src='/static/images/default_avatar.png'">`;
            name = other.nickname || other.username || name;
        }

        const typeLabel = isGroup ? '群聊' : '私聊';

        let statusHtml = '';
        if (!isGroup && session.other_user) {
            const isOnline = Store.onlineNames && Store.onlineNames.includes(session.other_user.username);
            statusHtml = `<span class="online-status-badge" style="color:${isOnline ? '#2ECC71' : '#999'};">
                ${isOnline ? '🟢 在线' : '⚪ 离线'}
            </span>`;
        }

        titleEl.innerHTML = `
            <span class="session-icon">${icon}</span>
            <span class="session-name">${name}</span>
            <span class="session-type ${isGroup ? 'group' : 'private'}">${typeLabel}</span>
            ${statusHtml}
        `;

        this.setConnected(Store.isConnected);
    }

    _onMessagesUpdate(data) {
        const sessionId = Number(data.sessionId);
        const messages = data.messages || [];
        
        console.log('💬 消息更新, sessionId:', sessionId, '数量:', messages.length);
        
        if (sessionId !== this.currentSessionId) {
            console.log('⏭️ 不是当前会话，跳过渲染');
            this.renderSessions(Store.sessions);
            return;
        }
        
        console.log('✅ 匹配当前会话，渲染消息');
        const sorted = messages.slice().sort((a, b) => {
            const timeA = new Date(a.created_at).getTime();
            const timeB = new Date(b.created_at).getTime();
            return timeA - timeB;
        });
        this.renderMessages(sorted);
    }

    // ⭐⭐⭐ 渲染消息：头像从用户数据加载
    renderMessages(messages) {
        const container = document.getElementById('messages');
        if (!container) {
            console.warn('⚠️ 未找到 messages 元素');
            return;
        }

        const sortedMessages = (messages || []).slice().sort((a, b) => {
            const timeA = new Date(a.created_at).getTime();
            const timeB = new Date(b.created_at).getTime();
            return timeA - timeB;
        });

        this.currentMessages = sortedMessages;

        if (!sortedMessages || sortedMessages.length === 0) {
            let emptyText = '暂无消息，开始聊天吧！';
            if (this.chatMode === 'private' && this.privateTarget) {
                emptyText = `💌 开始与 ${this.privateTarget} 的私聊`;
            }
            container.innerHTML = `
                <div class="empty-state">
                    <div class="icon">${this.chatMode === 'private' ? '💌' : '💬'}</div>
                    <div class="text">${emptyText}</div>
                </div>
            `;
            return;
        }

        let html = '';
        const username = Store.username;
        let lastDateKey = '';

        for (const msg of sortedMessages) {
            const isSelf = msg.username === username;
            const isSystem = msg.message_type === 'system';
            const isImage = msg.message_type === 'image';
            const isFile = msg.message_type === 'file';

            if (isSystem) {
                html += `<div class="message system"><div class="bubble">${msg.content || ''}</div></div>`;
                continue;
            }

            // ⭐⭐⭐ 头像从消息数据中获取（已包含用户头像）
            const avatar = msg.avatar || '/static/images/default_avatar.png';
            const name = msg.nickname || msg.username || '未知用户';
            
            let time = '';
            let dateDivider = '';
            try {
                if (msg.created_at) {
                    const date = new Date(msg.created_at);
                    if (!isNaN(date.getTime())) {
                        const year = date.getFullYear();
                        const month = String(date.getMonth() + 1).padStart(2, '0');
                        const day = String(date.getDate()).padStart(2, '0');
                        const hours = String(date.getHours()).padStart(2, '0');
                        const minutes = String(date.getMinutes()).padStart(2, '0');
                        
                        time = `${month}-${day} ${hours}:${minutes}`;
                        
                        const dateKey = `${year}-${month}-${day}`;
                        if (dateKey !== lastDateKey) {
                            lastDateKey = dateKey;
                            const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
                            const weekday = weekdays[date.getDay()];
                            
                            const today = new Date();
                            const todayKey = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
                            let dateLabel = `${year}年${month}月${day}日 星期${weekday}`;
                            if (dateKey === todayKey) {
                                dateLabel = `今天 ${dateLabel}`;
                            }
                            
                            dateDivider = `
                                <div class="date-divider">
                                    <span>${dateLabel}</span>
                                </div>
                            `;
                        }
                    }
                }
            } catch (e) {}

            let contentHtml = '';
            if (isImage) {
                contentHtml = `<img src="${msg.content || ''}" alt="图片" loading="lazy" style="max-width:220px;max-height:220px;border-radius:8px;">`;
                if (msg.file_name) contentHtml += `<div class="file-name">📎 ${msg.file_name}</div>`;
            } else if (isFile) {
                const fileIcon = this._getFileIcon(msg.file_name || '');
                const fileSize = msg.file_size ? this._formatFileSize(msg.file_size) : '';
                contentHtml = `
                    <div style="display:flex;align-items:center;gap:10px;padding:4px 0;">
                        <span style="font-size:32px;">${fileIcon}</span>
                        <div>
                            <div style="font-weight:500;">${msg.file_name || '文件'}</div>
                            ${fileSize ? `<div style="font-size:12px;color:var(--text-light);">${fileSize}</div>` : ''}
                            <div style="font-size:12px;color:var(--text-light);">点击下载</div>
                        </div>
                    </div>
                `;
                if (msg.content && msg.content.startsWith('data:')) {
                    contentHtml = `<a href="${msg.content}" download="${msg.file_name || 'file'}" style="text-decoration:none;color:inherit;">${contentHtml}</a>`;
                }
            } else {
                contentHtml = msg.content || '';
            }

            html += `
                ${dateDivider}
                <div class="message ${isSelf ? 'self' : ''}">
                    <img class="avatar" src="${avatar}" alt="${name}" onerror="this.src='/static/images/default_avatar.png'">
                    <div class="content-wrapper">
                        <div class="meta"><span class="name">${isSelf ? '我' : name}</span></div>
                        <div class="bubble">${contentHtml}</div>
                        <div class="time">${time}</div>
                    </div>
                </div>
            `;
        }

        container.innerHTML = html;
        
        requestAnimationFrame(() => {
            container.scrollTop = container.scrollHeight;
        });
    }

    addMessageToUI(message) {
        console.log('📩 addMessageToUI:', message);
        const sessionId = Number(message.session_id);
        if (!sessionId) return;

        const existingMessages = Store.getMessages(sessionId);
        const exists = existingMessages.some(m => m.id === message.id);
        
        if (exists) {
            console.log('⏭️ 消息已存在，跳过添加');
            return;
        }

        Store.addMessageToSession(sessionId, message);
        
        if (sessionId === this.currentSessionId) {
            const messages = Store.getMessages(sessionId);
            const sorted = messages.slice().sort((a, b) => {
                const timeA = new Date(a.created_at).getTime();
                const timeB = new Date(b.created_at).getTime();
                return timeA - timeB;
            });
            this.renderMessages(sorted);
        } else {
            this.renderSessions(Store.sessions);
        }
    }

    // ⭐⭐⭐ 完整修复：在线用户列表显示头像
    renderOnlineUsers(users, count, onlineNames) {
        const countEl = document.getElementById('onlineCount');
        if (countEl) countEl.textContent = count || 0;

        const listEl = document.getElementById('onlineUserList');
        if (!listEl) return;

        onlineNames = onlineNames || Store.onlineNames || [];

        if (!users || users.length === 0) {
            listEl.innerHTML = '<span style="color:var(--text-light);font-size:12px;">暂无用户</span>';
            return;
        }

        const sortedUsers = [...users].sort((a, b) => {
            const aOnline = onlineNames.includes(a.username);
            const bOnline = onlineNames.includes(b.username);
            if (aOnline && !bOnline) return -1;
            if (!aOnline && bOnline) return 1;
            return (a.nickname || a.username).localeCompare(b.nickname || b.username);
        });

        let html = '';
        for (const user of sortedUsers) {
            const isOnline = onlineNames.includes(user.username);
            const isSelf = user.username === Store.username;
            
            // ⭐⭐⭐ 用户头像
            const avatarUrl = user.avatar || '/static/images/default_avatar.png';
            const statusColor = isOnline ? '#2ECC71' : '#999';
            
            const chatAction = isSelf ? '' : `
                <span class="chat-action" 
                    onclick="event.stopPropagation(); window.startPrivateChat && window.startPrivateChat('${user.username}')"
                    style="font-size:12px;color:#FFFFFF;cursor:pointer;flex-shrink:0;padding:2px 8px;border-radius:4px;background:var(--primary-light);">
                    💬私聊
                </span>
            `;
            
            html += `
                <div class="online-user-item" 
                    onclick="window.startPrivateChat && window.startPrivateChat('${user.username}')"
                    style="display:flex;align-items:center;gap:8px;padding:4px 8px;border-radius:6px;cursor:pointer;transition:background 0.2s;"
                    onmouseover="this.style.background='#f0f0f5'"
                    onmouseout="this.style.background='transparent'">
                    <div style="position:relative;flex-shrink:0;">
                        <img src="${avatarUrl}" 
                            style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:2px solid ${statusColor};" 
                            onerror="this.src='/static/images/default_avatar.png'">
                        <span style="position:absolute;bottom:-2px;right:-2px;font-size:10px;">${isOnline ? '🟢' : '⚪'}</span>
                    </div>
                    <span class="username" style="flex:1;font-weight:${isSelf ? '600' : '400'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px;">
                        ${user.nickname || user.username}
                        ${isSelf ? ' <span style="font-size:11px;color:var(--text-light);">(我)</span>' : ''}
                    </span>
                    ${chatAction}
                </div>
            `;
        }

        listEl.innerHTML = html;
        console.log('✅ 在线用户列表已渲染，在线人数:', count);
    }

    _onOnlineUsersUpdate(data) {
        const users = data.users || [];
        const count = data.online_count || data.count || 0;
        const onlineNames = data.online_names || [];
        this.renderOnlineUsers(users, count, onlineNames);
        
        if (this.currentSessionId) {
            const session = Store.sessions.find(s => s.id === this.currentSessionId);
            if (session && session.type === 'private') {
                this._onCurrentSessionChange(session);
            }
        }
        this.renderSessions(Store.sessions);
    }

    // ⭐ 开始私聊
    async startPrivateChat(username) {
        if (this.isCreatingPrivate) {
            console.log('⏳ 正在创建私聊，请稍候...');
            return;
        }

        if (username === Store.username) {
            this.showError('不能和自己私聊');
            return;
        }

        console.log('💌 开始私聊:', username);
        
        const existingSession = Store.sessions.find(s => 
            s.type === 'private' && 
            s.other_user && 
            s.other_user.username === username
        );
        
        if (existingSession) {
            console.log('✅ 已有私聊会话，直接切换');
            this.selectSession(existingSession.id);
            return;
        }
        
        await this._findOrCreatePrivateSession(username);
    }

    async _findOrCreatePrivateSession(targetUsername) {
        if (this.isCreatingPrivate) return;
        this.isCreatingPrivate = true;

        try {
            const currentUser = Store.user;
            if (!currentUser) {
                this.showError('请先登录');
                this.isCreatingPrivate = false;
                return;
            }

            const response = await fetch(`/api/users/${encodeURIComponent(targetUsername)}`);
            if (!response.ok) {
                this.showError('用户不存在');
                this.isCreatingPrivate = false;
                return;
            }
            const targetUser = await response.json();

            const createResponse = await fetch(
                `/api/sessions/private?user1_id=${currentUser.id}&user2_id=${targetUser.id}`,
                { method: 'POST' }
            );
            if (!createResponse.ok) {
                const errorText = await createResponse.text();
                this.showError('创建私聊会话失败: ' + errorText);
                this.isCreatingPrivate = false;
                return;
            }
            const result = await createResponse.json();
            console.log('✅ 私聊会话创建成功, session_id:', result.id);

            await Store.loadSessions();
            
            setTimeout(() => {
                this.selectSession(result.id);
                this.isCreatingPrivate = false;
            }, 300);

        } catch (error) {
            console.error('创建私聊失败:', error);
            this.showError('创建私聊失败: ' + error.message);
            this.isCreatingPrivate = false;
        }
    }

    _renderEmojiPicker() {
        const container = document.getElementById('emojiPicker');
        if (!container) {
            console.warn('⚠️ 未找到 emojiPicker 元素');
            return;
        }
        let html = '';
        for (const emoji of this.emojiList) {
            html += `<span class="emoji-item" onclick="window.UIManager.insertEmoji('${emoji}')" style="cursor:pointer;font-size:24px;padding:2px 4px;border-radius:4px;transition:all 0.2s;" onmouseover="this.style.background='#e8e8f0'" onmouseout="this.style.background='transparent'">${emoji}</span>`;
        }
        container.innerHTML = html;
        console.log('✅ 表情面板已渲染');
    }

    toggleEmoji() {
        this.emojiPickerVisible = !this.emojiPickerVisible;
        const picker = document.getElementById('emojiPicker');
        if (picker) picker.classList.toggle('show', this.emojiPickerVisible);
    }

    insertEmoji(emoji) {
        console.log('😊 插入表情:', emoji);
        const input = document.getElementById('messageInput');
        if (input) {
            const start = input.selectionStart || 0;
            const end = input.selectionEnd || 0;
            const text = input.value;
            input.value = text.substring(0, start) + emoji + text.substring(end);
            input.selectionStart = input.selectionEnd = start + emoji.length;
            input.focus();
        }
    }

    sendMessage() {
        console.log('📤 sendMessage 被调用');
        const input = document.getElementById('messageInput');
        if (!input) {
            console.warn('⚠️ 未找到 messageInput');
            return;
        }
        const content = input.value.trim();
        if (!content) {
            console.warn('⚠️ 消息内容为空');
            return;
        }

        if (!Store.isConnected) {
            alert('未连接到服务器');
            return;
        }

        const sessionId = this.currentSessionId;
        if (!sessionId) {
            alert('请先选择一个会话');
            return;
        }

        const tempId = -Date.now();

        const tempMessage = {
            id: tempId,
            session_id: sessionId,
            user_id: Store.user ? Store.user.id : 0,
            username: Store.username,
            nickname: Store.user ? Store.user.nickname || Store.username : Store.username,
            avatar: Store.user ? Store.user.avatar : '/static/images/default_avatar.png',
            content: content,
            message_type: 'text',
            created_at: new Date().toISOString(),
            is_temp: true
        };

        this.addMessageToUI(tempMessage);

        if (this.chatMode === 'private' && this.privateTarget) {
            console.log('📤 发送私聊消息给:', this.privateTarget, content);
            if (window.WSManager) {
                window.WSManager.sendPrivateMessage(this.privateTarget, content);
            }
        } else {
            console.log('📤 发送群聊消息到会话:', sessionId, content);
            if (window.WSManager) {
                window.WSManager.sendGroupMessage(sessionId, content);
            }
        }

        input.value = '';
        input.focus();
    }

    sendImage() {
        console.log('📤 sendImage 被调用');
        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.click();
        }
    }

    sendFile() {
        console.log('📎 sendFile 被调用');
        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.click();
        }
    }

    handleFileSelect(event) {
        const file = event.target.files[0];
        if (!file) return;

        const sessionId = this.currentSessionId;
        if (!sessionId) {
            alert('请先选择一个会话');
            event.target.value = '';
            return;
        }

        const maxSize = 20 * 1024 * 1024;
        if (file.size > maxSize) {
            alert('文件大小不能超过20MB');
            event.target.value = '';
            return;
        }

        console.log('📎 发送文件:', file.name, '类型:', file.type, '大小:', file.size);

        const isImage = file.type.startsWith('image/');
        const messageType = isImage ? 'image' : 'file';
        
        const tempId = -Date.now();
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const fileData = e.target.result;
            
            const tempMessage = {
                id: tempId,
                session_id: sessionId,
                user_id: Store.user ? Store.user.id : 0,
                username: Store.username,
                nickname: Store.user ? Store.user.nickname || Store.username : Store.username,
                avatar: Store.user ? Store.user.avatar : '/static/images/default_avatar.png',
                content: fileData,
                message_type: messageType,
                file_name: file.name,
                file_size: file.size,
                file_type: file.type,
                created_at: new Date().toISOString(),
                is_temp: true
            };

            this.addMessageToUI(tempMessage);

            if (window.WSManager) {
                if (isImage) {
                    window.WSManager.sendImageMessage(sessionId, fileData, file.name);
                } else {
                    window.WSManager.sendFileMessage(sessionId, fileData, file.name, file.type);
                }
            }
        };
        reader.readAsDataURL(file);
        event.target.value = '';
    }

    _getFileIcon(fileName) {
        const ext = fileName.split('.').pop().toLowerCase();
        const iconMap = {
            'pdf': '📄',
            'doc': '📝',
            'docx': '📝',
            'xls': '📊',
            'xlsx': '📊',
            'ppt': '📑',
            'pptx': '📑',
            'txt': '📃',
            'zip': '📦',
            'rar': '📦',
            '7z': '📦',
            'mp3': '🎵',
            'wav': '🎵',
            'flac': '🎵',
            'mp4': '🎬',
            'avi': '🎬',
            'mkv': '🎬'
        };
        return iconMap[ext] || '📎';
    }

    _formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
        return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB';
    }

    showError(message) {
        console.error('❌ 错误:', message);
        const container = document.getElementById('messages');
        if (container) {
            const errorDiv = document.createElement('div');
            errorDiv.className = 'message system error';
            errorDiv.innerHTML = `<div class="bubble" style="background:#fee;color:#c00;">⚠️ ${message}</div>`;
            container.appendChild(errorDiv);
            container.scrollTop = container.scrollHeight;
            setTimeout(() => {
                if (errorDiv.parentNode) {
                    errorDiv.remove();
                }
            }, 5000);
        }
    }

    renderSystemMessage(data) {
        const container = document.getElementById('messages');
        if (!container) return;
        const div = document.createElement('div');
        div.className = 'message system';
        div.innerHTML = `<div class="bubble">${data.content || ''}</div>`;
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
    }

    showNotification(message) {
        if (!('Notification' in window) || Notification.permission !== 'granted') {
            return;
        }
        try {
            new Notification('💬 新消息', {
                body: message,
                icon: '/static/images/default_avatar.png'
            });
        } catch (e) {
            console.warn('通知发送失败:', e);
        }
    }

    _onSessionUpdate(data) {
        console.log('🔄 会话更新:', data);
        Store.loadSessions();
    }

    // ⭐⭐⭐ 完整修复：用户信息界面显示头像
    showProfile() {
        const user = Store.user;
        if (!user) {
            alert('未登录');
            return;
        }

        const isOnline = Store.onlineNames && Store.onlineNames.includes(user.username);
        const statusText = isOnline ? '🟢 在线' : '⚪ 离线';
        const statusColor = isOnline ? '#2ECC71' : '#999';

        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
            backdrop-filter: blur(4px);
            animation: fadeIn 0.2s ease;
        `;

        const modal = document.createElement('div');
        modal.style.cssText = `
            background: white;
            border-radius: 20px;
            padding: 32px 40px;
            max-width: 380px;
            width: 90%;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            text-align: center;
            animation: scaleIn 0.3s ease;
        `;

        const avatarUrl = user.avatar || '/static/images/default_avatar.png';
        
        modal.innerHTML = `
            <div style="position:relative;display:inline-block;margin-bottom:12px;">
                <img src="${avatarUrl}" 
                    style="width:80px;height:80px;border-radius:50%;object-fit:cover;border:3px solid ${statusColor};" 
                    onerror="this.src='/static/images/default_avatar.png'">
                <div style="position:absolute;bottom:2px;right:2px;width:18px;height:18px;border-radius:50%;background:${statusColor};border:2px solid white;"></div>
            </div>
            <h2 style="margin:4px 0 2px;font-size:20px;font-weight:600;">${user.nickname || user.username}</h2>
            <p style="color:var(--text-light);font-size:13px;margin-bottom:12px;">@${user.username}</p>
            <div style="display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:16px;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${statusColor};"></span>
                <span style="color:${statusColor};font-size:14px;font-weight:500;">${statusText}</span>
            </div>
            <div style="text-align:left;background:#f5f5fa;border-radius:12px;padding:12px 16px;font-size:13px;color:var(--text-secondary);">
                <div style="display:flex;justify-content:space-between;padding:3px 0;">
                    <span>📧 邮箱</span>
                    <span>${user.email || '未设置'}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:3px 0;border-top:1px solid var(--border-color);">
                    <span>🆔 用户ID</span>
                    <span>${user.id}</span>
                </div>
                <div style="display:flex;justify-content:space-between;padding:3px 0;border-top:1px solid var(--border-color);">
                    <span>📅 注册时间</span>
                    <span>${user.created_at ? new Date(user.created_at).toLocaleDateString('zh-CN') : '未知'}</span>
                </div>
            </div>
            <button onclick="document.body.removeChild(this.closest('div[style*=\\'fixed\\']'))" 
                    style="margin-top:16px;padding:8px 40px;background:var(--primary);color:white;border:none;border-radius:10px;font-size:14px;cursor:pointer;transition:all 0.2s;"
                    onmouseover="this.style.background='var(--primary-dark)'"
                    onmouseout="this.style.background='var(--primary)'">
                关闭
            </button>
            <style>
                @keyframes scaleIn {
                    from { transform: scale(0.9); opacity: 0; }
                    to { transform: scale(1); opacity: 1; }
                }
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
            </style>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay && overlay.parentNode) {
                overlay.remove();
            }
        });

        const escHandler = (e) => {
            if (e.key === 'Escape' && overlay.parentNode) {
                overlay.remove();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);
    }

    _bindEvents() {
        console.log('🔗 绑定事件...');

        const sendBtn = document.getElementById('sendBtn');
        if (sendBtn) {
            sendBtn.addEventListener('click', () => this.sendMessage());
            console.log('✅ 发送按钮事件已绑定');
        }

        const input = document.getElementById('messageInput');
        if (input) {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.sendMessage();
                }
            });
            console.log('✅ 输入框事件已绑定');
        }

        const emojiBtn = document.getElementById('emojiBtn');
        if (emojiBtn) {
            emojiBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleEmoji();
            });
            console.log('✅ 表情按钮事件已绑定');
        }

        const fileBtn = document.getElementById('imageBtn');
        if (fileBtn) {
            fileBtn.addEventListener('click', (e) => {
                e.preventDefault();
                console.log('📎 文件按钮被点击');
                this.sendFile();
            });
            console.log('✅ 文件按钮事件已绑定');
        }

        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.setAttribute('accept', '*/*');
            fileInput.addEventListener('change', (e) => {
                this.handleFileSelect(e);
            });
            console.log('✅ 文件上传事件已绑定');
        }

        const logoutBtn = document.querySelector('.logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', window.logout);
            console.log('✅ 退出按钮事件已绑定');
        }

        const sessionList = document.getElementById('sessionList');
        if (sessionList) {
            sessionList.addEventListener('click', (e) => {
                const item = e.target.closest('.session-item');
                if (!item) return;
                
                const sessionId = item.dataset.sessionId;
                if (sessionId) {
                    console.log('📌 事件委托捕获点击，sessionId:', sessionId);
                    this.selectSession(Number(sessionId));
                }
            });
            console.log('✅ 会话列表事件委托已绑定');
        }

        document.addEventListener('click', (e) => {
            if (this.emojiPickerVisible &&
                !e.target.closest('.emoji-picker') &&
                !e.target.closest('.emoji-btn')) {
                const picker = document.getElementById('emojiPicker');
                if (picker) picker.classList.remove('show');
                this.emojiPickerVisible = false;
            }
        });

        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }

        console.log('✅ 事件绑定完成');
    }
}

console.log('📦 UIManager 类已定义');