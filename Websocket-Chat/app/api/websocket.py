from fastapi import WebSocket, WebSocketDisconnect
import asyncio
import json
from ..core.connection_manager import manager
from ..core.message_router import MessageRouter
from ..database import authenticate_user, set_user_status, get_all_users
from ..config import Config
import asyncio

login_locks = {}
login_lock = asyncio.Lock()

async def websocket_handler(websocket: WebSocket, username: str, password: str = None):
    """WebSocket 处理器"""
    user = None
    user_lock = None
    is_rejected = False
    
    try:
        # ===== 1. 用户认证 =====
        user = authenticate_user(username, password)
        if not user:
            await websocket.accept()
            await websocket.send_text(json.dumps({
                "type": "error",
                "message": "用户名或密码错误"
            }))
            await websocket.close(code=1008)
            return

        # ===== 2. 检查是否已在线 =====
        async with login_lock:
            if username not in login_locks:
                login_locks[username] = asyncio.Lock()
            user_lock = login_locks[username]

        async with user_lock:

            if manager.is_online(username):
                is_rejected = True

                await websocket.accept()
                await websocket.send_text(json.dumps({
                    "type": "error",
                    "message": "该账号已在其他设备登录，请勿重复登录"
                }))

                await asyncio.sleep(0.3)
                await websocket.close(code=1008)

                async with login_lock:
                    login_locks.pop(username, None)

                return

        # ===== 3. 建立连接 =====
        await websocket.accept()
        
        # 安全地添加到连接管理器
        manager.active_connections[username] = websocket
        manager.user_sessions[username] = user["id"]

        # 设置在线状态
        set_user_status(user["id"], "online")

        # 广播在线列表
        await broadcast_online_users()

        # 发送用户信息
        await websocket.send_text(json.dumps({
            "type": "self_info",
            "user": user
        }))

        # 创建消息路由器
        router = MessageRouter()

        try:
            while True:
                try:
                    # 心跳间隔 2 小时
                    data = await asyncio.wait_for(
                        websocket.receive_text(),
                        timeout=7200
                    )
                except asyncio.TimeoutError:
                    try:
                        await websocket.send_text(json.dumps({"type": "ping"}))
                    except Exception:
                        break
                    continue

                await router.route(username, data)

        except WebSocketDisconnect:
            print(f"❌ {username} 已断开")
        except Exception as e:
            print(f"⚠️ 处理消息时出错: {e}")

    except Exception as e:
        print(f"⚠️ 连接异常: {e}")

    finally:
        if is_rejected:
            print(f"⏭️ 跳过清理（连接已被拒绝）: {username}")
            return
        
        # ===== 清理连接 =====
        try:
            # 安全断开
            if username in manager.active_connections:
                del manager.active_connections[username]
            if username in manager.user_sessions:
                del manager.user_sessions[username]
            
            if user:
                set_user_status(user["id"], "offline")
            
            # 广播在线列表
            await broadcast_online_users()
        except Exception as e:
            print(f"⚠️ 清理连接时出错: {e}")
            
        async with login_lock:
            login_locks.pop(username, None)
            print(f"🔓 释放用户锁: {username}")


async def broadcast_online_users():
    """广播在线用户列表"""
    try:
        users = get_all_users()
        online_names = manager.get_online_users()
        
        # 构建完整的用户列表（包含在线状态）
        user_list = []
        for user in users:
            user_dict = dict(user)
            user_dict["is_online"] = user_dict["username"] in online_names
            user_list.append(user_dict)

        await manager.broadcast({
            "type": "online_users",
            "users": user_list,
            "online_names": online_names,
            "online_count": len(online_names)
        })
    except Exception as e:
        print(f"⚠️ 广播在线用户时出错: {e}")