#!/usr/bin/env python
import uvicorn
from app.database import init_db
import os

if __name__ == "__main__":
    print("=" * 60)
    print("🚀 WebSocket 实时聊天室 (SQLite版)")
    print("=" * 60)

    # 仅初始化表结构，不插入数据
    init_db()

    print("🌐 访问地址: http://localhost:8000")
    print(f"📁 数据库文件: {os.path.join(os.getcwd(), 'database', 'chat.db')}")
    print("📌 如需预设数据，请运行: python init_data.py")
    print("=" * 60)

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )