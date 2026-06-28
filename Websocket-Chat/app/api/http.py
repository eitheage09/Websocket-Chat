from fastapi import APIRouter, HTTPException
from ..database import execute_query, get_db_connection, register_user, authenticate_user, get_user_by_username, user_exists
from ..core.connection_manager import manager

# ⭐ 确保 router 被正确定义
router = APIRouter(prefix="/api", tags=["API"])


@router.post("/auth/register")
async def register(username: str, password: str, nickname: str = None):
    """用户注册（密码自动哈希加密）"""
    try:
        if not username or len(username) < 1:
            raise HTTPException(status_code=400, detail="用户名不能为空")
        if not password or len(password) < 3:
            raise HTTPException(status_code=400, detail="密码至少3位")
        if not nickname:
            nickname = username

        user = register_user(username, password, nickname)
        return {"success": True, "user": user}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"注册失败: {str(e)}")


@router.post("/auth/login")
async def login(username: str, password: str):
    """用户登录（HTTP API 方式，备用）"""
    if not username or not password:
        raise HTTPException(status_code=400, detail="用户名和密码不能为空")

    if not user_exists(username):
        raise HTTPException(status_code=404, detail="用户不存在，请先注册")

    user = authenticate_user(username, password)
    if not user:
        raise HTTPException(status_code=401, detail="密码错误")
    return {"success": True, "user": user}


@router.get("/users")
async def get_all_users():
    """获取所有用户"""
    from ..database import get_all_users as get_users
    return get_users()


@router.get("/users/{username}")
async def get_user_by_username_route(username: str):
    """获取用户信息"""
    user = get_user_by_username(username)
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    return user


@router.get("/users/online")
async def get_online_users():
    """获取在线用户"""
    return {
        "online_count": len(manager.get_online_users()),
        "online_users": manager.get_online_users()
    }


# ================================================================
# ⭐ 核心修复：只返回用户已加入的会话（包含头像）
# ================================================================
@router.get("/sessions/{user_id}")
async def get_user_sessions(user_id: int):
    """
    获取用户的所有会话（只返回 user_sessions 中有记录的）
    包括：群组 + 私聊
    """
    results = execute_query('''
        SELECT s.* FROM sessions s
        INNER JOIN user_sessions us ON us.session_id = s.id
        WHERE us.user_id = ? AND s.is_active = 1
        ORDER BY s.last_message_at DESC
    ''', (user_id,))

    sessions = []
    for row in results:
        session = dict(row)
        
        # ⭐ 调试：打印原始数据
        print(f"📋 原始会话数据: ID={session.get('id')}, type={session.get('session_type')}, name={session.get('name')}, avatar={session.get('avatar')}")

        # 如果是私聊，获取对方信息（包含头像）
        if session["session_type"] == "private":
            other_users = execute_query('''
                SELECT u.id, u.username, u.nickname, u.avatar FROM users u
                INNER JOIN user_sessions us ON us.user_id = u.id
                WHERE us.session_id = ? AND u.id != ?
            ''', (session["id"], user_id))
            if other_users:
                other_user = dict(other_users[0])
                if not other_user.get("avatar"):
                    other_user["avatar"] = DEFAULT_USER_AVATAR
                session["other_user"] = other_user

        # ⭐⭐⭐ 关键修复：群组头像
        if session["session_type"] == "group":
            # 如果 avatar 为空或不存在，设置默认值
            if not session.get("avatar"):
                # 根据群组名称匹配默认头像
                group_avatar_map = {
                    "公共大厅": "/static/images/groups/hall.png",
                    "技术交流": "/static/images/groups/tech.png",
                    "休闲娱乐": "/static/images/groups/fun.png",
                    "学习打卡": "/static/images/groups/study.png",
                }
                session["avatar"] = group_avatar_map.get(session.get("name"), DEFAULT_GROUP_AVATAR)
                print(f"   ⚠️ 群组 '{session.get('name')}' 没有头像，使用默认: {session['avatar']}")
            else:
                print(f"   ✅ 群组 '{session.get('name')}' 头像: {session['avatar']}")
            
            # 获取群组成员数量
            member_count = execute_query('''
                SELECT COUNT(*) as count FROM user_sessions WHERE session_id = ?
            ''', (session["id"],))
            if member_count:
                session["member_count"] = member_count[0]["count"]

        # ⭐ 确保 session 有 type 字段（前端需要）
        session["type"] = session["session_type"]
        
        sessions.append(session)

    print(f"📋 返回 {len(sessions)} 个会话")
    return sessions


# ================================================================
# ⭐ 新增：更新群组头像 API
# ================================================================
@router.put("/sessions/{session_id}/avatar")
async def update_session_avatar(session_id: int, avatar: str):
    """更新群组头像"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 检查会话是否存在且是群组
    cursor.execute(
        "SELECT id FROM sessions WHERE id = ? AND session_type = 'group' AND is_active = 1",
        (session_id,)
    )
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="群组不存在")

    # 更新头像
    cursor.execute(
        "UPDATE sessions SET avatar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        (avatar, session_id)
    )

    conn.commit()
    conn.close()

    return {"message": "头像更新成功", "avatar": avatar}


# ================================================================
# ⭐ 新增：获取单个会话详情
# ================================================================
@router.get("/sessions/detail/{session_id}")
async def get_session_detail(session_id: int):
    """获取单个会话详情"""
    results = execute_query(
        "SELECT * FROM sessions WHERE id = ? AND is_active = 1",
        (session_id,)
    )
    if not results:
        raise HTTPException(status_code=404, detail="会话不存在")
    
    session = dict(results[0])
    
    # 如果是群组，确保有头像
    if session["session_type"] == "group" and not session.get("avatar"):
        group_avatar_map = {
            "公共大厅": "/static/images/groups/hall.png",
            "技术交流": "/static/images/groups/tech.png",
            "休闲娱乐": "/static/images/groups/fun.png",
            "学习打卡": "/static/images/groups/study.png",
        }
        session["avatar"] = group_avatar_map.get(session.get("name"), DEFAULT_GROUP_AVATAR)
    
    session["type"] = session["session_type"]
    return session


# ================================================================
# ⭐ 群组成员管理 API
# ================================================================

@router.get("/sessions/{session_id}/members")
async def get_session_members(session_id: int):
    """获取会话所有成员（仅限群组）"""
    # 检查是否是群组
    session = execute_query(
        "SELECT session_type FROM sessions WHERE id = ? AND is_active = 1",
        (session_id,)
    )
    if not session:
        raise HTTPException(status_code=404, detail="会话不存在")
    if session[0]["session_type"] != "group":
        raise HTTPException(status_code=400, detail="只有群组才有成员列表")

    results = execute_query('''
        SELECT u.id, u.username, u.nickname, u.avatar, u.status
        FROM users u
        INNER JOIN user_sessions us ON us.user_id = u.id
        WHERE us.session_id = ?
        ORDER BY u.username
    ''', (session_id,))

    return [dict(row) for row in results]


@router.post("/sessions/{session_id}/join")
async def join_session(user_id: int, session_id: int):
    """用户加入群组"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 检查会话是否存在且是群组
    cursor.execute(
        "SELECT session_type FROM sessions WHERE id = ? AND is_active = 1",
        (session_id,)
    )
    session = cursor.fetchone()
    if not session:
        conn.close()
        raise HTTPException(status_code=404, detail="会话不存在")
    if session[0] != "group":
        conn.close()
        raise HTTPException(status_code=400, detail="只有群组可以加入")

    # 检查是否已加入
    cursor.execute(
        "SELECT id FROM user_sessions WHERE user_id = ? AND session_id = ?",
        (user_id, session_id)
    )
    if cursor.fetchone():
        conn.close()
        return {"message": "已加入该群组"}

    # 加入群组
    cursor.execute('''
        INSERT INTO user_sessions (user_id, session_id, joined_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
    ''', (user_id, session_id))

    conn.commit()
    conn.close()

    return {"message": "加入成功"}


@router.post("/sessions/{session_id}/leave")
async def leave_session(user_id: int, session_id: int):
    """用户退出群组"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 检查是否是群组
    cursor.execute(
        "SELECT session_type FROM sessions WHERE id = ? AND is_active = 1",
        (session_id,)
    )
    session = cursor.fetchone()
    if not session:
        conn.close()
        raise HTTPException(status_code=404, detail="会话不存在")
    if session[0] != "group":
        conn.close()
        raise HTTPException(status_code=400, detail="只有群组可以退出")

    # 删除关联记录
    cursor.execute(
        "DELETE FROM user_sessions WHERE user_id = ? AND session_id = ?",
        (user_id, session_id)
    )

    conn.commit()
    conn.close()

    return {"message": "已退出群组"}


# ================================================================
# 消息历史
# ================================================================

@router.get("/messages/{session_id}")
async def get_session_messages(session_id: int, limit: int = 100):
    """获取会话消息历史"""
    results = execute_query('''
        SELECT m.*, u.username, u.nickname, u.avatar
        FROM messages m
        LEFT JOIN users u ON m.user_id = u.id
        WHERE m.session_id = ?
        ORDER BY m.created_at DESC
        LIMIT ?
    ''', (session_id, limit))

    messages = []
    for row in reversed(results):
        msg = dict(row)
        msg["username"] = msg.get("username") or "系统"
        msg["nickname"] = msg.get("nickname") or msg["username"]
        msg["avatar"] = msg.get("avatar") or "/static/images/default_avatar.png"
        messages.append(msg)

    return messages


# ================================================================
# 创建会话
# ================================================================

@router.post("/sessions/private")
async def create_private_session(user1_id: int, user2_id: int):
    """创建或获取私聊会话"""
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
        return {"id": result[0]}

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

    return {"id": session_id}


@router.post("/sessions/group")
async def create_group_session(name: str, avatar: str = None, icon: str = "💬", creator_id: int = None):
    """创建群组（创建者自动加入）"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 检查群组名是否已存在
    cursor.execute(
        "SELECT id FROM sessions WHERE name = ? AND session_type = 'group' AND is_active = 1",
        (name,)
    )
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="群组名已存在")

    # 设置默认头像
    if not avatar:
        avatar = "/static/images/default_group.png"

    cursor.execute('''
        INSERT INTO sessions (session_type, name, icon, avatar, is_active)
        VALUES (?, ?, ?, ?, ?)
    ''', ('group', name, icon, avatar, 1))

    session_id = cursor.lastrowid

    # 创建者自动加入
    if creator_id:
        cursor.execute('''
            INSERT INTO user_sessions (user_id, session_id, joined_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
        ''', (creator_id, session_id))

    conn.commit()
    conn.close()

    return {"id": session_id}


@router.post("/sessions/group/join")
async def join_group(user_id: int, session_id: int):
    """用户加入群组（兼容旧接口）"""
    return await join_session(user_id, session_id)


@router.get("/sessions/{session_id}/users")
async def get_session_users(session_id: int):
    """获取会话所有成员"""
    results = execute_query('''
        SELECT u.id, u.username, u.nickname, u.avatar FROM users u
        JOIN user_sessions us ON us.user_id = u.id
        WHERE us.session_id = ?
    ''', (session_id,))

    return [dict(row) for row in results]


# ================================================================
# 群组头像更新 API
# ================================================================

@router.put("/sessions/{session_id}/avatar")
async def update_session_avatar(session_id: int, avatar: str):
    """更新群组头像"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 检查会话是否存在
    cursor.execute(
        "SELECT id FROM sessions WHERE id = ? AND session_type = 'group' AND is_active = 1",
        (session_id,)
    )
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="群组不存在")

    # 更新头像
    cursor.execute(
        "UPDATE sessions SET avatar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        (avatar, session_id)
    )

    conn.commit()
    conn.close()

    return {"message": "头像更新成功"}


# ================================================================
# 默认群组初始化
# ================================================================

@router.post("/sessions/init-default-groups")
async def init_default_groups():
    """初始化默认群组"""
    from ..config import Config
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    created = []
    for group_data in Config.DEFAULT_GROUPS:
        # 检查是否已存在
        cursor.execute(
            "SELECT id FROM sessions WHERE name = ? AND session_type = 'group'",
            (group_data["name"],)
        )
        if not cursor.fetchone():
            # 设置默认头像
            avatar = f"/static/images/groups/{group_data['name']}.png"
            cursor.execute('''
                INSERT INTO sessions (session_type, name, icon, avatar, description, is_active)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', ('group', group_data["name"], group_data["icon"], avatar, group_data["description"], 1))
            created.append(group_data["name"])
    
    conn.commit()
    conn.close()
    
    return {"message": f"初始化完成，创建了 {len(created)} 个群组", "created": created}