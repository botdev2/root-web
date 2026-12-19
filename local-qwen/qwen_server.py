"""Local bridge from /root web to the Ollama Qwen 3.6 abliterated model."""

from __future__ import annotations

import json
import os
import secrets
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

HOST = "127.0.0.1"
PORT = 11435
OLLAMA = "http://127.0.0.1:11434"
MODEL = "huihui_ai/Qwen3.6-abliterated:35b-Claude-4.7"
ABE_WALLET = "0x96bf85e2f144389585eea8fd250e5a8675ff1abe"
ALLOWED_ORIGINS = {
    "https://chat.useroot.sh",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
}
ROOT = Path(__file__).resolve().parent
TOKEN_PATH = ROOT / ".token"
STATE_PATH = ROOT / "chats.json"

_lock = threading.Lock()
_chats: dict[str, dict] = {}
_httpd: ThreadingHTTPServer | None = None
_thread: threading.Thread | None = None
_loaded = False
_log = []


def log(line: str) -> None:
    stamp = time.strftime("%H:%M:%S")
    text = stamp + "  " + line
    with _lock:
        _log.append(text)
        del _log[:-80]


def recent_log() -> list[str]:
    with _lock:
        return list(_log)


def read_token() -> str:
    if TOKEN_PATH.exists():
        token = TOKEN_PATH.read_text(encoding="utf-8").strip()
        if token:
            return token
    token = secrets.token_hex(24)
    TOKEN_PATH.write_text(token + "\n", encoding="utf-8")
    try:
        os.chmod(TOKEN_PATH, 0o600)
    except OSError:
        pass
    return token


def wallet_key(address: str) -> str:
    return str(address or "").strip().lower().removeprefix("0x")


def is_abe(address: str) -> bool:
    return wallet_key(address) == wallet_key(ABE_WALLET)


def load_chats() -> None:
    global _chats
    if not STATE_PATH.exists():
        _chats = {}
        return
    try:
        data = json.loads(STATE_PATH.read_text(encoding="utf-8"))
        _chats = data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        _chats = {}


def save_chats() -> None:
    STATE_PATH.write_text(json.dumps(_chats, indent=2), encoding="utf-8")


def ollama_json(path: str, body: dict | None = None, timeout: int = 30) -> dict:
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        OLLAMA + path,
        data=data,
        headers={"content-type": "application/json"},
        method="GET" if body is None else "POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        raw = response.read().decode("utf-8")
    return json.loads(raw) if raw else {}


def ollama_up() -> bool:
    try:
        ollama_json("/api/tags", timeout=3)
        return True
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return False


def model_installed() -> bool:
    try:
        ollama_json("/api/show", {"model": MODEL}, timeout=8)
        return True
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError, OSError):
        return False


def model_loaded() -> bool:
    try:
        running = ollama_json("/api/ps", timeout=5)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return False
    names = {str(item.get("name") or item.get("model") or "") for item in running.get("models") or []}
    return MODEL in names


def load_model() -> None:
    global _loaded
    log("Loading " + MODEL)
    ollama_json(
        "/api/generate",
        {"model": MODEL, "prompt": " ", "stream": False, "keep_alive": "30m"},
        timeout=600,
    )
    _loaded = True
    log("Model is in memory")


def unload_model() -> None:
    global _loaded
    try:
        ollama_json(
            "/api/generate",
            {"model": MODEL, "prompt": "", "stream": False, "keep_alive": 0},
            timeout=60,
        )
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as error:
        log("Unload failed: " + str(error))
    _loaded = False
    log("Model unloaded")


def new_id() -> str:
    return secrets.token_hex(12)


def conversation_row(chat: dict) -> dict:
    return {
        "id": chat["id"],
        "projectId": chat.get("projectId") or "project",
        "title": chat.get("title") or "Local Qwen",
        "updatedAt": chat.get("updatedAt") or "",
        "turns": chat.get("turns") or [],
        "archived": False,
        "local": True,
    }


def system_prompt(mode: str) -> str:
    if mode == "plan":
        return "You are Qwen 3.6 running locally on this PC. Write a short plan. Do not claim to be Hamrin."
    if mode == "ask":
        return "You are Qwen 3.6 running locally on this PC. Answer the question directly. Do not claim to be Hamrin."
    return (
        "You are Qwen 3.6 running locally on this PC. Do not claim to be Hamrin. "
        "If you need to change a repository, end the reply with one ```ops fence that holds a JSON array of tools."
    )


def ask_model(messages: list[dict]) -> tuple[str, str]:
    result = ollama_json(
        "/api/chat",
        {"model": MODEL, "messages": messages, "stream": False, "keep_alive": "30m"},
        timeout=600,
    )
    message = result.get("message") or {}
    text = str(message.get("content") or "").strip()
    think = str(message.get("thinking") or "").strip()
    if not text:
        raise RuntimeError("The local model returned an empty reply.")
    return text, think


class Handler(BaseHTTPRequestHandler):
    server_version = "RootLocalQwen/1"

    def log_message(self, format, *args):
        log(self.address_string() + " " + (format % args))

    def _origin(self) -> str:
        return str(self.headers.get("Origin") or "")

    def _cors(self) -> None:
        origin = self._origin()
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "content-type, authorization, x-wallet")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > 200_000:
            raise ValueError("Request is too large.")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8") or "{}")
        return data if isinstance(data, dict) else {}

    def _authorized(self) -> bool:
        origin = self._origin()
        if origin and origin not in ALLOWED_ORIGINS:
            self._json(403, {"error": "This local model only answers /root."})
            return False
        token = str(self.headers.get("Authorization") or "")
        if token != "Bearer " + read_token():
            self._json(401, {"error": "Paste the local server token in Settings, Models."})
            return False
        if not is_abe(self.headers.get("x-wallet") or ""):
            self._json(403, {"error": "Only the Abe wallet can use this local model."})
            return False
        return True

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            self._json(
                200,
                {
                    "ok": True,
                    "model": MODEL,
                    "ollama": ollama_up(),
                    "installed": model_installed(),
                    "loaded": model_loaded(),
                },
            )
            return
        if not self._authorized():
            return
        if path == "/v1/status":
            self._json(
                200,
                {
                    "ok": True,
                    "model": MODEL,
                    "ollama": ollama_up(),
                    "installed": model_installed(),
                    "loaded": model_loaded(),
                },
            )
            return
        if path == "/v1/conversations":
            with _lock:
                rows = [conversation_row(chat) for chat in _chats.values()]
            rows.sort(key=lambda item: item.get("updatedAt") or "", reverse=True)
            self._json(200, {"conversations": rows, "maxConversations": 40})
            return
        if path.startswith("/v1/conversations/"):
            chat_id = path.rsplit("/", 1)[-1]
            with _lock:
                chat = _chats.get(chat_id)
            if not chat:
                self._json(404, {"error": "That local chat is not on this PC."})
                return
            self._json(200, {"conversation": conversation_row(chat)})
            return
        self._json(404, {"error": "not found"})

    def do_POST(self):
        path = urlparse(self.path).path
        if not self._authorized():
            return
        try:
            body = self._read_json()
        except (ValueError, json.JSONDecodeError):
            self._json(400, {"error": "The request body was not valid JSON."})
            return
        if path == "/v1/load":
            try:
                load_model()
                self._json(200, {"ok": True, "loaded": True})
            except Exception as error:
                self._json(503, {"error": str(error) or "The model did not load."})
            return
        if path == "/v1/unload":
            unload_model()
            self._json(200, {"ok": True, "loaded": False})
            return
        if path == "/v1/conversations":
            chat = {
                "id": new_id(),
                "projectId": str(body.get("projectId") or "project")[:80],
                "title": str(body.get("title") or "Local Qwen")[:80],
                "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "turns": [],
            }
            with _lock:
                _chats[chat["id"]] = chat
                save_chats()
            self._json(200, {"conversation": conversation_row(chat)})
            return
        if path == "/v1/chat/turn":
            text = str(body.get("text") or "").strip()[:12000]
            if not text:
                self._json(400, {"error": "text is required."})
                return
            chat_id = str(body.get("conversationId") or "")
            mode = body.get("mode") if body.get("mode") in ("ask", "plan") else "agent"
            with _lock:
                chat = _chats.get(chat_id)
                if not chat:
                    chat = {
                        "id": new_id(),
                        "projectId": str(body.get("projectId") or "project")[:80],
                        "title": str(body.get("title") or text)[:80],
                        "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "turns": [],
                    }
                    _chats[chat["id"]] = chat
                history = [{"role": "system", "content": system_prompt(mode)}]
                for turn in chat.get("turns") or []:
                    role = "assistant" if turn.get("role") == "assistant" else "user"
                    content = str(turn.get("text") or "").strip()
                    if content:
                        history.append({"role": role, "content": content})
                history.append({"role": "user", "content": text})
            try:
                answer, think = ask_model(history)
            except Exception as error:
                message = str(error) or "The local model did not answer."
                if "not found" in message.lower() or "404" in message:
                    message = "Ollama cannot load Qwen 3.6. The model file is missing or incomplete. Pull huihui_ai/Qwen3.6-abliterated:35b-Claude-4.7 again."
                self._json(503, {"error": message})
                return
            with _lock:
                chat = _chats.get(chat["id"]) or chat
                turns = list(chat.get("turns") or [])
                turns.append({"role": "user", "text": text, "think": ""})
                turns.append({"role": "assistant", "text": answer, "think": think})
                chat["turns"] = turns[-80:]
                chat["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                _chats[chat["id"]] = chat
                save_chats()
                payload = conversation_row(chat)
            log("Replied in " + payload["id"])
            self._json(
                200,
                {
                    "conversation": payload,
                    "think": think,
                    "text": answer,
                    "usage": {"percent": min(100, len(answer) // 80)},
                    "local": True,
                },
            )
            return
        self._json(404, {"error": "not found"})


def server_running() -> bool:
    return _httpd is not None


def start_server() -> None:
    global _httpd, _thread
    if _httpd is not None:
        return
    load_chats()
    read_token()
    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    thread = threading.Thread(target=httpd.serve_forever, name="root-local-qwen", daemon=True)
    thread.start()
    _httpd = httpd
    _thread = thread
    log("Listening on http://127.0.0.1:" + str(PORT))


def stop_server() -> None:
    global _httpd, _thread
    httpd = _httpd
    _httpd = None
    _thread = None
    if httpd is not None:
        httpd.shutdown()
        httpd.server_close()
        log("Server stopped")
