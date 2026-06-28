// ========== WebSocket 连接管理 ==========
class WebSocketManager {
    constructor() {
        console.log('🔄 WebSocketManager 构造函数执行');
        this.ws = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 3000;
        this.isManualClose = false;
        this.username = '';
        this.password = '';
        this.isDuplicateLogin = false;
        this.isConnecting = false;
        this.messageQueue = [];
    }

    connect(username, password) {
        console.log('🔄 connect 被调用:', username);
        
        if (this.isConnecting) {
            console.log('⏳ 正在连接中，跳过');
            return;
        }
        
        this.username = username;
        this.password = password;
        this.isDuplicateLogin = false;
        this.isConnecting = true;

        if (this.ws) {
            try {
                this.ws.close();
            } catch (e) {}
            this.ws = null;
        }

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${window.location.host}/ws/${encodeURIComponent(username)}?password=${encodeURIComponent(password)}`;

        console.log('🔄 正在连接 WebSocket:', url);
        
        try {
            this.ws = new WebSocket(url);
            Store.ws = this.ws;

            this.ws.onopen = this._onOpen.bind(this);
            this.ws.onmessage = this._onMessage.bind(this);
            this.ws.onclose = this._onClose.bind(this);
            this.ws.onerror = this._onError.bind(this);
        } catch (e) {
            console.error('❌ 创建 WebSocket 失败:', e);
            this.isConnecting = false;
        }
    }

    disconnect() {
        console.log('🔌 disconnect 被调用');
        this.isManualClose = true;
        this.isConnecting = false;
        if (this.ws) {
            try {
                this.ws.close();
            } catch (e) {}
            this.ws = null;
            Store.ws = null;
        }
        Store.setConnected(false);
    }

    send(data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(data);
            return true;
        }
        if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
            this.messageQueue.push(data);
            return true;
        }
        console.warn('⚠️ WebSocket 未连接');
        return false;
    }

    sendJSON(obj) {
        return this.send(JSON.stringify(obj));
    }

    sendGroupMessage(sessionId, content) {
        if (!sessionId) {
            console.warn('⚠️ 未选择群聊会话');
            return false;
        }
        return this.sendJSON({
            type: 'text',
            session_id: sessionId,
            content: content
        });
    }

    sendPrivateMessage(toUsername, content) {
        if (!toUsername) {
            console.warn('⚠️ 未指定私聊对象');
            return false;
        }
        return this.sendJSON({
            type: 'private',
            to: toUsername,
            content: content
        });
    }

    sendImageMessage(sessionId, fileData, fileName) {
        if (!sessionId) {
            console.warn('⚠️ 未选择会话');
            return false;
        }
        return this.sendJSON({
            type: 'image',
            session_id: sessionId,
            file_data: fileData,
            file_name: fileName
        });
    }

    sendFileMessage(sessionId, fileData, fileName, fileType) {
        if (!sessionId) {
            console.warn('⚠️ 未选择会话');
            return false;
        }
        return this.sendJSON({
            type: 'file',
            session_id: sessionId,
            file_data: fileData,
            file_name: fileName,
            file_type: fileType
        });
    }

    _onOpen() {
        console.log('✅ WebSocket 已连接');
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        Store.setConnected(true);
        Store.ws = this.ws;
        
        while (this.messageQueue.length > 0) {
            const msg = this.messageQueue.shift();
            this.send(msg);
        }
        
        if (window.UIManager) {
            window.UIManager.setConnected(true);
        }
    }

    _onMessage(event) {
        try {
            const data = JSON.parse(event.data);
            console.log('📩 收到消息:', data.type || 'unknown');

            // ================================================================
            // ⭐ 处理错误消息（包括重复登录）
            // ================================================================
            if (data.type === 'error') {
                console.error('❌ 服务器错误:', data.message);
                
                // ⭐ 检查是否是重复登录错误
                if (data.message && data.message.includes('已在其他设备登录')) {
                    console.log('🚫 检测到重复登录，清理状态并跳转');
                    
                    this.isDuplicateLogin = true;
                    this.isManualClose = true;
                    this.isConnecting = false;
                    
                    // 清理本地存储
                    localStorage.removeItem('chat_username');
                    localStorage.removeItem('chat_password');
                    
                    // 清除 cookie
                    document.cookie = 'chat_token=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;';
                    
                    // 关闭连接
                    if (this.ws) {
                        try {
                            this.ws.close();
                        } catch (e) {}
                        this.ws = null;
                        Store.ws = null;
                    }
                    
                    // 提示用户
                    alert('❌ ' + data.message + '\n\n您将被重定向到登录页');
                    
                    // 跳转到登录页
                    window.location.href = '/static/login.html';
                    return;
                }
                
                // 其他错误
                if (window.UIManager) {
                    window.UIManager.showError(data.message);
                }
                return;
            }

            this._handleMessage(data);
        } catch (e) {
            console.error('❌ 消息解析失败:', e);
        }
    }

    _onClose(event) {
        console.log('❌ WebSocket 已断开, code:', event.code);
        this.isConnecting = false;
        Store.setConnected(false);
        Store.ws = null;

        if (event.code === 1000 || event.code === 1008 || this.isManualClose) {
            console.log('🔌 正常关闭，不重连');
            return;
        }

        if (this.isDuplicateLogin) {
            console.log('🚫 重复登录，不重连');
            return;
        }

        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            const delay = this.reconnectDelay * this.reconnectAttempts;
            console.log(`🔄 ${delay/1000}秒后尝试重连 (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            setTimeout(() => {
                if (!this.isManualClose && this.username && this.password) {
                    this.connect(this.username, this.password);
                }
            }, delay);
        } else {
            console.log('❌ 重连次数已达上限');
            alert('连接已断开，请刷新页面重试');
        }
    }

    _onError(error) {
        console.error('⚠️ WebSocket 错误:', error);
        this.isConnecting = false;
    }

    // ⭐ 消息处理（含去重逻辑）
    _handleMessage(data) {
        const uiManager = window.UIManager;
        
        switch (data.type) {
            case 'self_info':
                console.log('👤 收到用户信息');
                Store.setUser(data.user);
                Store.loadSessions();
                break;

            case 'online_users':
                console.log('👥 收到在线用户列表, 在线人数:', data.online_count);
                Store.setOnlineUsers(data.users || [], data.online_count || 0);
                Store.onlineNames = data.online_names || [];
                if (uiManager) {
                    uiManager.renderOnlineUsers(
                        data.users || [], 
                        data.online_count || 0, 
                        data.online_names || []
                    );
                }
                break;

            case 'text':
            case 'image':
            case 'file':
            case 'private':
                console.log('📩 收到消息:', data.type, '来自:', data.username);
                
                if (!data.created_at) {
                    data.created_at = new Date().toISOString();
                }
                
                const sessionId = data.session_id;
                const existingMessages = Store.getMessages(sessionId);
                
                // ⭐⭐⭐ 核心去重逻辑
                // 1. 检查是否已存在相同ID
                const existsById = existingMessages.some(m => m.id === data.id);
                if (existsById) {
                    console.log('⏭️ 消息已存在 (ID匹配)，跳过');
                    break;
                }
                
                // 2. 检查是否有对应的临时消息（文件/图片）
                if (data.file_name) {
                    const tempExists = existingMessages.some(m => 
                        m.is_temp && 
                        m.file_name === data.file_name && 
                        Math.abs(new Date(m.created_at).getTime() - new Date(data.created_at).getTime()) < 3000
                    );
                    
                    if (tempExists) {
                        console.log('🔄 替换临时消息为真实消息');
                        const index = existingMessages.findIndex(m => 
                            m.is_temp && 
                            m.file_name === data.file_name && 
                            Math.abs(new Date(m.created_at).getTime() - new Date(data.created_at).getTime()) < 3000
                        );
                        if (index !== -1) {
                            // 用真实消息替换临时消息
                            Store.messagesMap[sessionId][index] = {
                                ...data,
                                _replaced: true
                            };
                            // 重新排序
                            Store.messagesMap[sessionId].sort((a, b) => {
                                return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                            });
                            // 通知UI更新
                            Store.notify('messages', {
                                sessionId: sessionId,
                                messages: Store.messagesMap[sessionId]
                            });
                            Store.saveMessageToLocal(data);
                            
                            // 更新UI
                            if (uiManager) {
                                const currentId = uiManager.currentSessionId;
                                if (sessionId === currentId) {
                                    const messages = Store.getMessages(sessionId);
                                    const sorted = messages.slice().sort((a, b) => {
                                        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                                    });
                                    uiManager.renderMessages(sorted);
                                }
                                uiManager.renderSessions(Store.sessions);
                            }
                            break;
                        }
                    }
                }
                
                // 3. 检查是否是临时文本消息
                const tempTextExists = existingMessages.some(m => 
                    m.is_temp && 
                    m.content === data.content && 
                    Math.abs(new Date(m.created_at).getTime() - new Date(data.created_at).getTime()) < 3000
                );
                
                if (tempTextExists) {
                    console.log('🔄 替换临时文本消息');
                    const index = existingMessages.findIndex(m => 
                        m.is_temp && 
                        m.content === data.content && 
                        Math.abs(new Date(m.created_at).getTime() - new Date(data.created_at).getTime()) < 3000
                    );
                    if (index !== -1) {
                        Store.messagesMap[sessionId][index] = {
                            ...data,
                            _replaced: true
                        };
                        Store.messagesMap[sessionId].sort((a, b) => {
                            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                        });
                        Store.notify('messages', {
                            sessionId: sessionId,
                            messages: Store.messagesMap[sessionId]
                        });
                        Store.saveMessageToLocal(data);
                        
                        if (uiManager) {
                            const currentId = uiManager.currentSessionId;
                            if (sessionId === currentId) {
                                const messages = Store.getMessages(sessionId);
                                const sorted = messages.slice().sort((a, b) => {
                                    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                                });
                                uiManager.renderMessages(sorted);
                            }
                            uiManager.renderSessions(Store.sessions);
                        }
                        break;
                    }
                }
                
                // 4. 正常添加（新消息）
                Store.addMessageToSession(sessionId, data);
                Store.saveMessageToLocal(data);
                
                // 更新UI
                if (uiManager) {
                    const currentId = uiManager.currentSessionId;
                    if (sessionId === currentId) {
                        const messages = Store.getMessages(sessionId);
                        const sorted = messages.slice().sort((a, b) => {
                            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                        });
                        uiManager.renderMessages(sorted);
                    }
                    uiManager.renderSessions(Store.sessions);
                    
                    // 私聊通知
                    if (data.type === 'private' && data.username !== Store.username) {
                        uiManager.showNotification(`💌 ${data.nickname}: ${data.content}`);
                    }
                }
                break;

            case 'private_sent':
                console.log('✅ 私聊消息已发送:', data);
                break;

            case 'system':
                if (uiManager) {
                    uiManager.renderSystemMessage(data);
                }
                break;

            case 'ping':
                console.log('🏓 收到 ping，回复 pong');
                this.sendJSON({ type: 'pong' });
                break;

            case 'pong':
                console.log('🏓 收到 pong');
                break;

            default:
                console.log('📩 未知消息类型:', data.type);
        }
    }
}

console.log('📦 WebSocketManager 类已定义');