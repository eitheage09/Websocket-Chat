class UIManager {
    renderSessions(sessions) {
        const container = document.getElementById('sessionList');
        if (!sessions || sessions.length === 0) {
            container.innerHTML = '<div style="text-align:center;color:var(--text-light);padding:20px;">暂无会话</div>';
            return;
        }
        
        let html = '';
        for (const session of sessions) {
            const isActive = session.id === this.currentSessionId;
            const isGroup = session.type === 'group';
            const avatarUrl = isGroup ? 
                (session.avatar || '/static/images/default_group.png') : 
                (session.other_user?.avatar || '/static/images/default_avatar.png');
            
            const messages = Store.getMessages(session.id);
            const preview = messages.length > 0 ? 
                (messages[messages.length-1]?.content || '点击开始聊天') : '点击开始聊天';
            
            html += `
                <div class="session-item ${isActive ? 'active' : ''}" 
                     onclick="window.selectSession(${session.id})">
                    <img class="avatar ${isGroup ? 'group-avatar' : ''}" src="${avatarUrl}">
                    <div class="info">
                        <div class="name">${session.name}</div>
                        <div class="preview">${preview}</div>
                    </div>
                </div>
            `;
        }
        container.innerHTML = html;
    }

    renderMessages(messages) {
        const container = document.getElementById('messages');
        if (!messages || messages.length === 0) {
            container.innerHTML = '<div class="empty-state"><div class="icon">💬</div><div class="text">暂无消息</div></div>';
            return;
        }
        
        let html = '';
        for (const msg of messages) {
            const isSelf = msg.username === Store.username;
            html += `
                <div class="message ${isSelf ? 'self' : ''}">
                    <img class="avatar" src="${msg.avatar || '/static/images/default_avatar.png'}">
                    <div class="content-wrapper">
                        <div class="meta"><span class="name">${isSelf ? '我' : (msg.nickname || msg.username)}</span></div>
                        <div class="bubble">${msg.message_type === 'image' ? `<img src="${msg.content}">` : msg.content}</div>
                    </div>
                </div>
            `;
        }
        container.innerHTML = html;
        container.scrollTop = container.scrollHeight;
    }

    renderOnlineUsers(users, onlineNames) {
        const listEl = document.getElementById('onlineUserList');
        const countEl = document.getElementById('onlineCount');
        countEl.textContent = onlineNames?.length || 0;
        
        let html = '';
        for (const user of users || []) {
            const isOnline = onlineNames?.includes(user.username);
            const isSelf = user.username === Store.username;
            html += `
                <div class="online-user-item" onclick="window.startPrivateChat('${user.username}')">
                    <span>${isOnline ? '🟢' : '⚪'}</span>
                    <span>${user.nickname || user.username}${isSelf ? ' (我)' : ''}</span>
                    ${!isSelf ? '<span class="chat-action">💬私聊</span>' : ''}
                </div>
            `;
        }
        listEl.innerHTML = html || '<span style="color:var(--text-light);font-size:12px;">暂无用户</span>';
    }
}