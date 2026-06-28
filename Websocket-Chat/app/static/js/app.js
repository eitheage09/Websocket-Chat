// ========== 应用入口 ==========
console.log('🚀 应用启动...');

let username = localStorage.getItem('chat_username');
let password = localStorage.getItem('chat_password');

if (!username || !password) {
    console.warn('⚠️ 未登录，跳转到登录页');
    alert('请先登录');
    window.location.href = '/static/login.html';
    throw new Error('未登录');
}

console.log('👤 已登录用户:', username);
Store.username = username;
Store.password = password;

// ================================================================
// 全局函数 - 使用 function 声明确保提升
// ================================================================

// ⭐ 使用 function 声明而不是箭头函数，确保提升
function sendMessage() {
    if (window.UIManager) {
        window.UIManager.sendMessage();
    } else {
        console.warn('⚠️ UIManager 未初始化');
    }
}

function sendImage() {
    if (window.UIManager) {
        window.UIManager.sendImage();
    } else {
        console.warn('⚠️ UIManager 未初始化');
    }
}

function toggleEmoji() {
    if (window.UIManager) {
        window.UIManager.toggleEmoji();
    } else {
        console.warn('⚠️ UIManager 未初始化');
    }
}

function selectSession(sessionId) {
    console.log('🌐 selectSession 被调用, sessionId:', sessionId);
    if (window.UIManager) {
        window.UIManager.selectSession(Number(sessionId));
    } else {
        console.warn('⚠️ UIManager 未初始化');
    }
}

// ⭐⭐⭐ 核心：私聊入口 - 使用 function 声明
function startPrivateChat(username) {
    console.log('💌 startPrivateChat 被调用, username:', username);
    
    // 检查 UIManager 是否存在
    if (window.UIManager && typeof window.UIManager.startPrivateChat === 'function') {
        window.UIManager.startPrivateChat(username);
        return;
    }
    
    // 如果 UIManager 不存在，尝试初始化
    console.warn('⚠️ UIManager 未初始化或 startPrivateChat 方法不存在');
    
    if (typeof window.UIManager === 'undefined') {
        console.log('🔄 创建 UIManager 实例...');
        window.UIManager = new UIManager();
    }
    
    if (!window.UIManager.initialized) {
        console.log('🔄 初始化 UIManager...');
        window.UIManager.init();
    }
    
    // 再次尝试调用
    setTimeout(() => {
        if (window.UIManager && typeof window.UIManager.startPrivateChat === 'function') {
            window.UIManager.startPrivateChat(username);
        } else {
            console.error('❌ 仍然无法调用 startPrivateChat');
            alert('请刷新页面后重试');
        }
    }, 500);
}

function showProfile() {
    if (window.UIManager && typeof window.UIManager.showProfile === 'function') {
        window.UIManager.showProfile();
    } else {
        console.warn('⚠️ UIManager 未初始化');
        alert('请刷新页面后重试');
    }
}

function logout() {
    if (confirm('确定要退出吗？')) {
        if (window.WSManager) {
            window.WSManager.disconnect();
        }
        localStorage.removeItem('chat_username');
        localStorage.removeItem('chat_password');
        document.cookie = 'chat_token=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/;';
        window.location.href = '/static/login.html';
    }
}

// ⭐ 显式挂载到 window 对象
window.sendMessage = sendMessage;
window.sendImage = sendImage;
window.toggleEmoji = toggleEmoji;
window.selectSession = selectSession;
window.startPrivateChat = startPrivateChat;
window.showProfile = showProfile;
window.logout = logout;

console.log('✅ 全局函数已注册:');
console.log('  - startPrivateChat:', typeof window.startPrivateChat);
console.log('  - selectSession:', typeof window.selectSession);
console.log('  - showProfile:', typeof window.showProfile);
console.log('  - logout:', typeof window.logout);

// ================================================================
// 初始化
// ================================================================
function initApp() {
    console.log('🔧 initApp 被调用...');
    
    const user = localStorage.getItem('chat_username');
    if (!user) {
        console.warn('⚠️ 未登录，跳转到登录页');
        window.location.href = '/static/login.html';
        return false;
    }

    if (window.UIManager && window.UIManager.initialized) {
        console.log('✅ UIManager 已初始化，跳过');
        return true;
    }

    if (typeof window.UIManager === 'undefined') {
        console.log('🔄 创建 UIManager 实例...');
        window.UIManager = new UIManager();
    }
    if (typeof window.WSManager === 'undefined') {
        console.log('🔄 创建 WSManager 实例...');
        window.WSManager = new WebSocketManager();
    }

    // ⭐ 确保全局函数存在
    if (typeof window.selectSession !== 'function') {
        window.selectSession = selectSession;
    }
    if (typeof window.startPrivateChat !== 'function') {
        window.startPrivateChat = startPrivateChat;
    }
    if (typeof window.showProfile !== 'function') {
        window.showProfile = showProfile;
    }
    if (typeof window.logout !== 'function') {
        window.logout = logout;
    }

    if (!window.UIManager.initialized) {
        console.log('🔄 初始化 UIManager...');
        window.UIManager.init();
    }

    console.log('✅ 应用初始化完成');
    return true;
}

// ================================================================
// DOM 加载完成后初始化
// ================================================================
if (document.readyState === 'loading') {
    console.log('⏳ 等待 DOM 加载...');
    document.addEventListener('DOMContentLoaded', function() {
        console.log('📌 DOMContentLoaded 触发');
        initApp();
    });
} else {
    console.log('📌 DOM 已加载，立即初始化');
    initApp();
}

setTimeout(function() {
    if (!window.UIManager || !window.UIManager.initialized) {
        console.warn('⚠️ 2秒后重试初始化...');
        initApp();
    }
}, 2000);

console.log('✅ app.js 加载完成');