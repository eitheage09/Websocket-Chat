import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


class Config:
    # ========== SQLite 配置 ==========
    DATABASE_URL = f"sqlite:///{BASE_DIR}/database/chat.db"

    # ========== WebSocket 配置 ==========
    WS_HEARTBEAT_INTERVAL = 7200  # 2小时
    WS_MAX_CONNECTIONS = 1000

    # ========== 文件上传配置 ==========
    MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5MB
    MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB（支持文档）
    
    # 允许的图片类型
    ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
    
    # 允许的文档类型
    ALLOWED_FILE_TYPES = [
        # 文档
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain',
        # 压缩包
        'application/zip',
        'application/x-rar-compressed',
        'application/x-7z-compressed',
        # 音频
        'audio/mpeg',
        'audio/wav',
        'audio/flac',
        # 视频
        'video/mp4',
        'video/avi',
        'video/x-matroska',
    ]
    
    # 文件扩展名映射
    FILE_EXTENSIONS = {
        'pdf': 'application/pdf',
        'doc': 'application/msword',
        'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xls': 'application/vnd.ms-excel',
        'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'ppt': 'application/vnd.ms-powerpoint',
        'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'txt': 'text/plain',
        'zip': 'application/zip',
        'rar': 'application/x-rar-compressed',
        '7z': 'application/x-7z-compressed',
        'mp3': 'audio/mpeg',
        'wav': 'audio/wav',
        'flac': 'audio/flac',
        'mp4': 'video/mp4',
        'avi': 'video/avi',
        'mkv': 'video/x-matroska',
    }

    # ========== 默认数据 ==========
    DEFAULT_AVATAR = "/static/images/default_avatar.png"

    DEFAULT_GROUPS = [
        {"name": "公共大厅", "icon": "🏠", "description": "欢迎来到公共聊天室"},
        {"name": "技术交流", "icon": "💻", "description": "编程技术讨论"},
        {"name": "休闲娱乐", "icon": "🎮", "description": "游戏、音乐、生活"},
        {"name": "学习打卡", "icon": "📚", "description": "每天进步一点点"},
    ]

    EMOJIS = [
        '😊', '😂', '🤣', '❤️', '💕', '👍', '👏', '🎉',
        '🔥', '✨', '💪', '🤔', '😎', '🥳', '😍', '🤗',
        '😅', '😭', '😱', '💀', '👀', '🙈', '💯', '🌟',
        '🍺', '🎊', '🌈', '💖', '😘', '💋', '🤞', '👌'
    ]