#!/usr/bin/env python
"""
独立数据初始化脚本
用于预置演示数据（用户、群组、消息）
与主程序代码分离，可独立运行
"""

import sqlite3
import os
from datetime import datetime, timedelta
from app.database import DB_PATH, hash_password, init_db


def seed_demo_data():
    """预置演示数据"""
    print("=" * 60)
    print("📦 开始预置演示数据...")
    print("=" * 60)

    # 确保数据库和表存在
    init_db()

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    # 检查是否已有数据
    cursor.execute("SELECT COUNT(*) FROM users")
    user_count = cursor.fetchone()[0]

    if user_count > 0:
        print(f"⚠️ 数据库中已有 {user_count} 个用户")
        confirm = input("是否清空并重新导入？(y/N): ")
        if confirm.lower() != 'y':
            print("❌ 取消操作")
            conn.close()
            return

        # 清空所有表
        cursor.execute("DELETE FROM messages")
        cursor.execute("DELETE FROM user_sessions")
        cursor.execute("DELETE FROM sessions")
        cursor.execute("DELETE FROM users")
        # 重置自增ID
        cursor.execute("DELETE FROM sqlite_sequence WHERE name IN ('users', 'sessions', 'user_sessions', 'messages')")
        print("✅ 已清空所有数据")

    # ============================================================
    # 1. 预设用户（用户名首字母大写，密码：123456）
    # ⭐ 添加 avatar 字段
    # ============================================================
    users = [
        {
            "username": "Admin", 
            "nickname": "管理员", 
            "email": "admin@chat.com",
            "avatar": "/static/images/avatars/admin.png"
        },
        {
            "username": "Alice", 
            "nickname": "爱丽丝", 
            "email": "alice@chat.com",
            "avatar": "/static/images/avatars/alice.png"
        },
        {
            "username": "Bob", 
            "nickname": "鲍勃", 
            "email": "bob@chat.com",
            "avatar": "/static/images/avatars/bob.png"
        },
        {
            "username": "Charlie", 
            "nickname": "查理", 
            "email": "charlie@chat.com",
            "avatar": "/static/images/avatars/charlie.png"
        },
        {
            "username": "Diana", 
            "nickname": "戴安娜", 
            "email": "diana@chat.com",
            "avatar": "/static/images/avatars/diana.png"
        },
    ]

    hashed_password = hash_password("123456")
    user_ids = {}

    print("\n👤 创建用户...")
    for user in users:
        cursor.execute('''
            INSERT INTO users (username, password, nickname, email, avatar, status, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (
            user["username"], 
            hashed_password, 
            user["nickname"], 
            user["email"],
            user["avatar"],  # ⭐ 添加头像
            "offline", 
            1
        ))
        user_ids[user["username"]] = cursor.lastrowid
        print(f"   ✅ {user['username']} ({user['nickname']}) - 头像: {user['avatar']}")

    # ============================================================
    # 2. 预设群组（⭐ 添加 avatar 字段）
    # ============================================================
    groups = [
        {
            "name": "公共大厅", 
            "icon": "🏠", 
            "avatar": "/static/images/groups/hall.png",
            "description": "欢迎来到公共聊天室"
        },
        {
            "name": "技术交流", 
            "icon": "💻", 
            "avatar": "/static/images/groups/tech.png",
            "description": "编程技术讨论"
        },
        {
            "name": "休闲娱乐", 
            "icon": "🎮", 
            "avatar": "/static/images/groups/fun.png",
            "description": "游戏、音乐、生活"
        },
        {
            "name": "学习打卡", 
            "icon": "📚", 
            "avatar": "/static/images/groups/study.png",
            "description": "每天进步一点点"
        },
    ]

    group_ids = {}
    # ⭐ 使用固定时间基准（2024-01-01 00:00:00）
    base_time = datetime(2024, 1, 1, 0, 0, 0)

    print("\n💬 创建群组...")
    for group in groups:
        cursor.execute('''
            INSERT INTO sessions (session_type, name, icon, avatar, description, is_active)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', (
            "group", 
            group["name"], 
            group["icon"], 
            group["avatar"],  # ⭐ 添加群组头像
            group["description"], 
            1
        ))
        group_ids[group["name"]] = cursor.lastrowid
        print(f"   ✅ {group['name']} - 头像: {group['avatar']}")

        # 所有用户加入群组
        for username, user_id in user_ids.items():
            cursor.execute('''
                INSERT OR IGNORE INTO user_sessions (user_id, session_id, joined_at)
                VALUES (?, ?, ?)
            ''', (user_id, group_ids[group["name"]], base_time.isoformat()))

    # ============================================================
    # 3. 私聊会话 (Alice <-> Bob)
    # ============================================================
    print("\n💌 创建私聊会话...")
    cursor.execute('''
        INSERT INTO sessions (session_type, name, is_active)
        VALUES (?, ?, ?)
    ''', ("private", "私聊_Alice_Bob", 1))
    private_session_id = cursor.lastrowid

    cursor.execute('''
        INSERT OR IGNORE INTO user_sessions (user_id, session_id, joined_at)
        VALUES (?, ?, ?)
    ''', (user_ids["Alice"], private_session_id, base_time.isoformat()))
    cursor.execute('''
        INSERT OR IGNORE INTO user_sessions (user_id, session_id, joined_at)
        VALUES (?, ?, ?)
    ''', (user_ids["Bob"], private_session_id, base_time.isoformat()))
    print(f"   ✅ Alice <-> Bob")

    # ============================================================
    # 4. 预设消息
    # ============================================================
    print("\n📝 创建消息...")
    message_count = 0

    # 公共大厅消息
    messages = [
        ("公共大厅", "Admin", "🎉 欢迎来到聊天室！", -300),
        ("公共大厅", "Alice", "大家好，我是爱丽丝 👋", -280),
        ("公共大厅", "Bob", "hello everyone! 我是鲍勃", -260),
        ("公共大厅", "Charlie", "今天天气真好啊 ☀️", -230),
        ("公共大厅", "Diana", "大家周末有什么计划？", -200),
        ("公共大厅", "Admin", "可以在这里自由聊天，也可以私聊 @用户名", -170),
        ("公共大厅", "Alice", "@Bob 下午一起讨论项目？", -140),
        ("公共大厅", "Bob", "@Alice 好的，下午3点见！", -120),
        # 技术交流
        ("技术交流", "Admin", "💡 技术交流群，欢迎大家分享技术心得", -250),
        ("技术交流", "Bob", "最近在学习 FastAPI + WebSocket，感觉很不错", -220),
        ("技术交流", "Alice", "我最近在看 Python 异步编程，有一起的吗？", -190),
        ("技术交流", "Charlie", "推荐大家看《流畅的 Python》这本书 📖", -160),
        ("技术交流", "Diana", "有没有人用 SQLite 做生产环境的？", -130),
        # 休闲娱乐
        ("休闲娱乐", "Charlie", "🎮 周末有人开黑吗？", -240),
        ("休闲娱乐", "Diana", "最近在玩《原神》，有同好吗？", -210),
        ("休闲娱乐", "Bob", "我推荐一个音乐剧《汉密尔顿》🎵", -180),
        # 学习打卡
        ("学习打卡", "Admin", "📚 每天进步一点点，大家今天学什么？", -270),
        ("学习打卡", "Alice", "今天学了 Flask 的蓝图 Blueprint", -240),
        ("学习打卡", "Diana", "我在看数据结构与算法 📝", -210),
        ("学习打卡", "Bob", "打卡：完成了 LeetCode 30题 💪", -170),
        # 私聊
        ("private", "Alice", "嗨，鲍勃！你看到群里的消息了吗？", -100),
        ("private", "Bob", "看到了，那个项目看起来不错 👍", -90),
        ("private", "Alice", "我们一起参与吧！", -80),
        ("private", "Bob", "好的，我加入！ 💪", -70),
        ("private", "Alice", "那我拉你进项目群", -60),
        ("private", "Bob", "收到，谢谢！ 😊", -50),
    ]

    for group_name, username, content, offset in messages:
        # 获取 session_id
        if group_name == "private":
            session_id = private_session_id
        else:
            session_id = group_ids.get(group_name)
            if not session_id:
                continue

        user_id = user_ids.get(username)
        if not user_id:
            continue

        # ⭐ 使用固定时间基准 + 偏移量
        msg_time = base_time + timedelta(seconds=offset)
        cursor.execute('''
            INSERT INTO messages (session_id, user_id, content, message_type, created_at)
            VALUES (?, ?, ?, ?, ?)
        ''', (session_id, user_id, content, "text", msg_time.isoformat()))
        message_count += 1

        # 更新会话的最后消息时间
        cursor.execute('''
            UPDATE sessions SET last_message_at = ? WHERE id = ?
        ''', (msg_time.isoformat(), session_id))

    print(f"   ✅ 创建 {message_count} 条消息")

    # ============================================================
    # 5. 更新会话的最后消息时间（按会话分组取最新）
    # ============================================================
    cursor.execute('''
        UPDATE sessions 
        SET last_message_at = (
            SELECT MAX(created_at) 
            FROM messages 
            WHERE messages.session_id = sessions.id
        )
        WHERE id IN (SELECT DISTINCT session_id FROM messages)
    ''')
    print("   ✅ 更新会话最后消息时间")

    # ============================================================
    # 6. 验证数据完整性
    # ============================================================
    print("\n📊 数据统计:")
    
    cursor.execute("SELECT COUNT(*) FROM users")
    print(f"   👤 用户: {cursor.fetchone()[0]} 个")
    
    cursor.execute("SELECT COUNT(*) FROM sessions WHERE session_type='group'")
    print(f"   💬 群组: {cursor.fetchone()[0]} 个")
    
    cursor.execute("SELECT COUNT(*) FROM sessions WHERE session_type='private'")
    print(f"   💌 私聊: {cursor.fetchone()[0]} 个")
    
    cursor.execute("SELECT COUNT(*) FROM user_sessions")
    print(f"   🔗 用户-会话关联: {cursor.fetchone()[0]} 条")
    
    cursor.execute("SELECT COUNT(*) FROM messages")
    print(f"   📝 消息: {cursor.fetchone()[0]} 条")

    # ============================================================
    # 7. 显示所有用户头像信息
    # ============================================================
    print("\n🖼️ 用户头像:")
    cursor.execute("SELECT username, nickname, avatar FROM users")
    for row in cursor.fetchall():
        print(f"   - {row['username']} ({row['nickname']}): {row['avatar']}")

    print("\n🖼️ 群组头像:")
    cursor.execute("SELECT name, icon, avatar FROM sessions WHERE session_type='group'")
    for row in cursor.fetchall():
        print(f"   - {row['name']} {row['icon']}: {row['avatar']}")

    conn.commit()
    conn.close()

    print("\n" + "=" * 60)
    print("✅ 预置演示数据完成！")
    print("=" * 60)
    print("📋 预设用户:")
    for user in users:
        print(f"   - {user['username']} ({user['nickname']})")
    print("🔑 所有用户密码: 123456")
    print("=" * 60)


def reset_database():
    """重置数据库（删除并重新创建）"""
    import os
    from app.database import DB_PATH
    
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)
        print(f"🗑️ 已删除数据库: {DB_PATH}")
    
    # 重新初始化
    seed_demo_data()


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == "--reset":
        reset_database()
    else:
        seed_demo_data()