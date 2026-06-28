from typing import Dict, List, Optional
from fastapi import WebSocket
import json
from datetime import datetime


class ConnectionManager:
    """WebSocket 连接管理器"""

    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.user_sessions: Dict[str, int] = {}

    async def connect(self, username: str, user_id: int, websocket: WebSocket) -> bool:
        """
        接受连接，检查用户名唯一性（拒绝重复登录）
        返回: True=连接成功, False=用户名已被占用
        """
        await websocket.accept()

        # ===== 用户名唯一性校验（拒绝重复登录） =====
        if username in self.active_connections:
            await websocket.send_text(json.dumps({
                "type": "error",
                "message": "该账号已在其他设备登录，请勿重复登录"
            }))
            await websocket.close(code=1008)
            return False

        self.active_connections[username] = websocket
        self.user_sessions[username] = user_id
        return True

    def disconnect(self, username: str):
        """断开连接 - 安全删除，避免迭代时修改"""
        # 先检查再删除，避免 KeyError
        if username in self.active_connections:
            try:
                # 尝试关闭连接
                ws = self.active_connections[username]
                # 不在这里关闭，让调用者处理
            except Exception:
                pass
            # 安全删除
            del self.active_connections[username]
        
        if username in self.user_sessions:
            del self.user_sessions[username]

    async def send_to_user(self, username: str, message: dict) -> bool:
        """发送消息给指定用户"""
        if username in self.active_connections:
            try:
                await self.active_connections[username].send_text(json.dumps(message))
                return True
            except Exception:
                pass
        return False

    async def send_to_user_id(self, user_id: int, message: dict) -> bool:
        """根据用户ID发送消息"""
        # 使用 list() 创建副本，避免迭代时修改
        for username, uid in list(self.user_sessions.items()):
            if uid == user_id:
                return await self.send_to_user(username, message)
        return False

    async def broadcast(self, message: dict, exclude: List[str] = None):
        """广播给所有在线用户"""
        exclude = exclude or []
        msg_json = json.dumps(message)
        # 使用 list() 创建副本，避免迭代时修改
        disconnected = []
        
        for username, ws in list(self.active_connections.items()):
            if username in exclude:
                continue
            try:
                await ws.send_text(msg_json)
            except Exception:
                # 标记断开的连接，稍后清理
                disconnected.append(username)
        
        # 清理断开的连接
        for username in disconnected:
            if username in self.active_connections:
                del self.active_connections[username]
            if username in self.user_sessions:
                del self.user_sessions[username]

    def get_online_users(self) -> List[str]:
        """获取在线用户列表"""
        return list(self.active_connections.keys())

    def get_user_id(self, username: str) -> Optional[int]:
        """获取用户ID"""
        return self.user_sessions.get(username)

    def is_online(self, username: str) -> bool:
        """检查用户是否在线"""
        return username in self.active_connections

    @staticmethod
    def get_time() -> str:
        """获取当前时间字符串"""
        return datetime.now().strftime("%H:%M:%S")


# 全局实例
manager = ConnectionManager()