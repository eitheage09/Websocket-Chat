import json
import re
from typing import Dict, Any, List
from datetime import datetime
from .connection_manager import manager
from ..database import execute_query, execute_update, get_db_connection
from ..config import Config


class MessageRouter:
    """消息路由器"""

    def __init__(self):
        self.emoji_map = {e: e for e in Config.EMOJIS}

    async def route(self, username: str, raw_data: str):
        try:
            data = json.loads(raw_data)
        except json.JSONDecodeError:
            await manager.send_to_user(username, {
                "type": "error",
                "message": "无效的消息格式"
            })
            return

        msg_type = data.get("type", "text")
        user_id = manager.get_user_id(username)

        if msg_type == "text":
            await self._handle_text(username, user_id, data)
        elif msg_type == "private":
            await self._handle_private(username, user_id, data)
        elif msg_type == "image":
            await self._handle_image(username, user_id, data)
        elif msg_type == "file":
            await self._handle_file(username, user_id, data)
        elif msg_type == "ping":
            await self._handle_ping(username)
        elif msg_type == "pong":
            pass
        else:
            await manager.send_to_user(username, {
                "type": "error",
                "message": f"未知消息类型: {msg_type}"
            })

    async def _handle_text(self, username: str, user_id: int, data: Dict):
        content = data.get("content", "")
        session_id = data.get("session_id")

        if not session_id:
            await manager.send_to_user(username, {
                "type": "error",
                "message": "请指定会话"
            })
            return

        if not content:
            return

        # @私聊
        match = re.match(r'^@(\w+)\s+(.+)$', content)
        if match:
            target = match.group(1)
            msg_content = match.group(2)
            await self._do_private(username, user_id, target, msg_content)
            return

        # 检查用户是否在会话中
        if not self._is_user_in_session(user_id, session_id):
            await manager.send_to_user(username, {
                "type": "error",
                "message": "你不在该会话中"
            })
            return

        # 保存消息
        message = self._save_message(session_id, user_id, content, "text")
        self._update_session_last_message(session_id)

        # ⭐ 广播给会话成员
        await self._broadcast_to_session_members(session_id, message)

    async def _handle_private(self, username: str, user_id: int, data: Dict):
        target = data.get("to")
        content = data.get("content", "")
        if not target or not content:
            return
        await self._do_private(username, user_id, target, content)

    async def _do_private(self, from_username: str, from_user_id: int,
                          to_username: str, content: str):
        target_user = self._get_user_by_username(to_username)
        if not target_user:
            await manager.send_to_user(from_username, {
                "type": "error",
                "message": f"用户 {to_username} 不存在"
            })
            return

        if not manager.is_online(to_username):
            await manager.send_to_user(from_username, {
                "type": "error",
                "message": f"用户 {to_username} 不在线"
            })
            return

        session = self._get_or_create_private_session(from_user_id, target_user["id"])
        message = self._save_message(session["id"], from_user_id, content, "text")
        self._update_session_last_message(session["id"])

        # 发送给目标用户
        await manager.send_to_user(to_username, message)
        # 发送给发送者
        await manager.send_to_user(from_username, {
            **message,
            "to": to_username,
            "is_private_sent": True
        })

    async def _handle_image(self, username: str, user_id: int, data: Dict):
        session_id = data.get("session_id")
        file_data = data.get("file_data")
        file_name = data.get("file_name", "图片")

        if not session_id or not file_data:
            return

        if len(file_data) > Config.MAX_IMAGE_SIZE:
            await manager.send_to_user(username, {
                "type": "error",
                "message": "图片大小超过限制（最大5MB）"
            })
            return

        if not self._is_user_in_session(user_id, session_id):
            await manager.send_to_user(username, {
                "type": "error",
                "message": "你不在该会话中"
            })
            return

        message = self._save_message(session_id, user_id, file_data, "image",
                                     file_name=file_name, file_size=len(file_data))
        self._update_session_last_message(session_id)

        await self._broadcast_to_session_members(session_id, message)

    async def _handle_file(self, username: str, user_id: int, data: Dict):
        session_id = data.get("session_id")
        file_data = data.get("file_data")
        file_name = data.get("file_name", "文件")
        file_type = data.get("file_type", "unknown")

        if not session_id or not file_data:
            return

        max_size = 20 * 1024 * 1024
        if len(file_data) > max_size:
            await manager.send_to_user(username, {
                "type": "error",
                "message": "文件大小超过限制（最大20MB）"
            })
            return

        if not self._is_user_in_session(user_id, session_id):
            await manager.send_to_user(username, {
                "type": "error",
                "message": "你不在该会话中"
            })
            return

        file_icon = self._get_file_icon(file_name, file_type)

        message = self._save_message(session_id, user_id, file_data, "file",
                                     file_name=file_name, file_size=len(file_data))
        message["file_type"] = file_type
        message["file_icon"] = file_icon
        
        self._update_session_last_message(session_id)

        await self._broadcast_to_session_members(session_id, message)

    def _get_file_icon(self, file_name: str, file_type: str) -> str:
        ext = file_name.split('.')[-1].lower() if '.' in file_name else ''
        
        if ext in ['pdf']:
            return '📄'
        elif ext in ['doc', 'docx']:
            return '📝'
        elif ext in ['xls', 'xlsx']:
            return '📊'
        elif ext in ['ppt', 'pptx']:
            return '📑'
        elif ext in ['txt']:
            return '📃'
        elif ext in ['zip', 'rar', '7z']:
            return '📦'
        elif ext in ['mp3', 'wav', 'flac']:
            return '🎵'
        elif ext in ['mp4', 'avi', 'mkv']:
            return '🎬'
        else:
            return '📎'

    async def _handle_ping(self, username: str):
        await manager.send_to_user(username, {
            "type": "pong",
            "time": manager.get_time()
        })

    # ================================================================
    # ⭐ 核心修复：广播给会话成员
    # ================================================================
    async def _broadcast_to_session_members(self, session_id: int, message: dict,
                                            exclude: List[str] = None):
        exclude = exclude or []
        
        # ⭐⭐⭐ 关键修复：确保消息有 type 字段
        if "type" not in message:
            # 从 message_type 复制
            if "message_type" in message:
                message["type"] = message["message_type"]
            else:
                message["type"] = "text"
        
        msg_json = json.dumps(message)

        members = self._get_session_members(session_id)
        member_ids = [m["user_id"] for m in members]

        print(f"📤 广播消息到会话 {session_id}, 类型: {message.get('type')}, 成员数: {len(member_ids)}")

        sent_count = 0
        disconnected = []
        
        for ws_username, ws in list(manager.active_connections.items()):
            user_id = manager.user_sessions.get(ws_username)
            if user_id in member_ids:
                try:
                    await ws.send_text(msg_json)
                    sent_count += 1
                    print(f"✅ 消息已发送给 {ws_username}")
                except Exception as e:
                    print(f"⚠️ 发送给 {ws_username} 失败: {e}")
                    disconnected.append(ws_username)
        
        print(f"📤 消息广播完成，成功发送给 {sent_count} 个用户")
        
        for username in disconnected:
            if username in manager.active_connections:
                del manager.active_connections[username]
            if username in manager.user_sessions:
                del manager.user_sessions[username]

    # ================================================================
    # 数据库操作
    # ================================================================

    def _is_user_in_session(self, user_id: int, session_id: int) -> bool:
        results = execute_query(
            "SELECT id FROM user_sessions WHERE user_id = ? AND session_id = ?",
            (user_id, session_id)
        )
        return len(results) > 0

    def _get_session_members(self, session_id: int) -> list:
        return execute_query(
            "SELECT user_id FROM user_sessions WHERE session_id = ?",
            (session_id,)
        )

    def _save_message(self, session_id: int, user_id: int, content: str,
                      message_type: str = "text", **kwargs) -> dict:
        conn = get_db_connection()
        cursor = conn.cursor()

        now = datetime.now().isoformat()
        
        cursor.execute('''
            INSERT INTO messages (session_id, user_id, content, message_type, file_name, file_size, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (session_id, user_id, content, message_type,
              kwargs.get("file_name"), kwargs.get("file_size"), now))

        message_id = cursor.lastrowid
        conn.commit()
        conn.close()

        return self._get_message(message_id)

    # ⭐⭐⭐ 关键修复：_get_message 必须返回包含 type 字段的消息
    def _get_message(self, message_id: int) -> dict:
        results = execute_query('''
            SELECT m.*, u.username, u.nickname, u.avatar
            FROM messages m
            LEFT JOIN users u ON m.user_id = u.id
            WHERE m.id = ?
        ''', (message_id,))
        
        if results:
            msg = dict(results[0])
            return {
                "id": msg["id"],
                "session_id": msg["session_id"],
                "user_id": msg["user_id"],
                "username": msg["username"],
                "nickname": msg["nickname"] or msg["username"],
                "avatar": msg["avatar"] or "/static/images/default_avatar.png",
                "content": msg["content"],
                "message_type": msg["message_type"],
                "file_name": msg["file_name"],
                "file_size": msg["file_size"],
                "created_at": msg["created_at"],
                # ⭐⭐⭐ 关键：添加 type 字段，前端需要
                "type": msg["message_type"]
            }
        return {}

    def _get_session(self, session_id: int) -> dict:
        results = execute_query("SELECT * FROM sessions WHERE id = ?", (session_id,))
        return dict(results[0]) if results else None

    def _update_session_last_message(self, session_id: int):
        execute_update(
            "UPDATE sessions SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?",
            (session_id,)
        )

    def _get_user_by_username(self, username: str) -> dict:
        results = execute_query(
            "SELECT id, username, nickname, avatar FROM users WHERE username = ?",
            (username,)
        )
        return dict(results[0]) if results else None

    def _get_or_create_private_session(self, user1_id: int, user2_id: int) -> dict:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute('''
            SELECT s.id FROM sessions s
            JOIN user_sessions us1 ON us1.session_id = s.id
            JOIN user_sessions us2 ON us2.session_id = s.id
            WHERE s.session_type = 'private'
            AND us1.user_id = ? AND us2.user_id = ?
        ''', (user1_id, user2_id))

        result = cursor.fetchone()
        if result:
            conn.close()
            return self._get_session(result[0])

        cursor.execute('''
            INSERT INTO sessions (session_type, name, is_active)
            VALUES (?, ?, ?)
        ''', ('private', f'私聊_{user1_id}_{user2_id}', 1))

        session_id = cursor.lastrowid
        cursor.execute('INSERT INTO user_sessions (user_id, session_id) VALUES (?, ?)',
                       (user1_id, session_id))
        cursor.execute('INSERT INTO user_sessions (user_id, session_id) VALUES (?, ?)',
                       (user2_id, session_id))

        conn.commit()
        conn.close()

        return self._get_session(session_id)