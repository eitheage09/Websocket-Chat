from fastapi import FastAPI, WebSocket
from fastapi.staticfiles import StaticFiles
from fastapi.responses import RedirectResponse
import os
from .api.websocket import websocket_handler
from .api.http import router as api_router
from fastapi import Request
from fastapi.responses import RedirectResponse

# app/main.py
from fastapi.responses import FileResponse


app = FastAPI(title="WebSocket 实时聊天室", version="1.0.0")

app.include_router(api_router)

static_dir = os.path.join(os.path.dirname(__file__), "static")
app.mount("/static", StaticFiles(directory=static_dir), name="static")

@app.middleware("http")
async def block_chat_direct_access(request: Request, call_next):
    path = request.url.path

    if path.endswith("chat.html") or path == "/static/chat.html":
        token = request.cookies.get("chat_token")

        if not token:
            return RedirectResponse(url="/static/login.html")

    return await call_next(request)

@app.get("/favicon.ico")
async def favicon():
    # 使用默认头像
    return FileResponse(os.path.join(static_dir, "images", "default_avatar.png"))


@app.get("/")
async def root():
    return RedirectResponse(url="/static/login.html")


@app.websocket("/ws/{username}")
async def websocket_endpoint(websocket: WebSocket, username: str):
    password = websocket.query_params.get("password")
    await websocket_handler(websocket, username, password)


@app.on_event("startup")
async def startup_event():
    print("=" * 60)
    print("🚀 WebSocket 实时聊天室 (SQLite版)")
    print("📋 技术栈: FastAPI + WebSocket + SQLite")
    print("🔐 密码加密: SHA256 哈希")
    print("🌐 访问地址: http://localhost:8000")
    print("=" * 60)