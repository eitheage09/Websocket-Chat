import sqlite3
import os
import hashlib
from typing import Generator, Dict, Any, List
from contextlib import contextmanager

# 数据库文件路径
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "database", "chat.db")


def hash_password(password: str) -> str:
    """SHA256 哈希加密密码"""
    return hashlib.sha256(password.encode()).hexdigest()


def get_db_connection():
    """获取数据库连接"""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """初始化数据库：创建所有表"""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 用户表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            nickname TEXT,
            avatar TEXT,
            email TEXT,
            status TEXT DEFAULT 'offline',
            last_active TIMESTAMP,
            is_active BOOLEAN DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # 会话表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_type TEXT NOT NULL,
            name TEXT,
            icon TEXT,
            avatar TEXT,
            description TEXT,
            last_message_at TIMESTAMP,
            is_active BOOLEAN DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # 用户-会话关联表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS user_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            session_id INTEGER NOT NULL,
            joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_read_at TIMESTAMP,
            is_muted BOOLEAN DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (session_id) REFERENCES sessions(id),
            UNIQUE(user_id, session_id)
        )
    ''')

    # 消息表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            message_type TEXT DEFAULT 'text',
            file_url TEXT,
            file_name TEXT,
            file_size INTEGER,
            is_read BOOLEAN DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (session_id) REFERENCES sessions(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    ''')

    conn.commit()
    conn.close()
    print(f"✅ SQLite 数据库已就绪: {DB_PATH}")


@contextmanager
def get_db() -> Generator[sqlite3.Connection, None, None]:
    conn = get_db_connection()
    try:
        yield conn
    finally:
        conn.close()


def execute_query(sql: str, params: tuple = ()) -> List[Dict[str, Any]]:
    """执行查询并返回字典列表"""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]


def execute_update(sql: str, params: tuple = ()) -> int:
    """执行更新，返回最后插入的行ID"""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(sql, params)
        conn.commit()
        return cursor.lastrowid


# ================================================================
# 用户认证函数
# ================================================================

def register_user(username: str, password: str, nickname: str = None) -> dict:
    """注册新用户"""
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM users WHERE username = ?", (username,))
    if cursor.fetchone():
        conn.close()
        raise ValueError("用户名已存在")

    hashed_pwd = hash_password(password)
    cursor.execute('''
        INSERT INTO users (username, password, nickname, status, is_active)
        VALUES (?, ?, ?, ?, ?)
    ''', (username, hashed_pwd, nickname or username, "offline", 1))

    user_id = cursor.lastrowid
    conn.commit()
    conn.close()

    return get_user_by_id(user_id)


def authenticate_user(username: str, password: str) -> dict:
    """用户认证"""
    results = execute_query(
        "SELECT * FROM users WHERE username = ? AND is_active = 1",
        (username,)
    )
    if not results:
        return None

    user = dict(results[0])
    if user.get("password") == hash_password(password):
        user.pop("password", None)
        return user
    return None


def get_user_by_id(user_id: int) -> dict:
    """根据ID获取用户"""
    results = execute_query(
        "SELECT id, username, nickname, avatar, email, status, last_active, is_active, created_at, updated_at FROM users WHERE id = ?",
        (user_id,)
    )
    return dict(results[0]) if results else None


def get_user_by_username(username: str) -> dict:
    """根据用户名获取用户"""
    results = execute_query(
        "SELECT id, username, nickname, avatar, email, status, last_active, is_active, created_at, updated_at FROM users WHERE username = ?",
        (username,)
    )
    return dict(results[0]) if results else None


def set_user_status(user_id: int, status: str):
    """设置用户状态"""
    execute_update(
        "UPDATE users SET status = ?, last_active = CURRENT_TIMESTAMP WHERE id = ?",
        (status, user_id)
    )


def get_all_users() -> list:
    """获取所有活跃用户"""
    results = execute_query(
        "SELECT id, username, nickname, avatar, email, status, last_active, is_active, created_at, updated_at FROM users WHERE is_active = 1 ORDER BY username"
    )
    return [dict(row) for row in results]


def user_exists(username: str) -> bool:
    """检查用户是否存在"""
    results = execute_query("SELECT id FROM users WHERE username = ?", (username,))
    return len(results) > 0