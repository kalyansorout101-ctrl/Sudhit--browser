"""SUDHIT local desktop-control sidecar. Not a shell/command execution service."""
import os, secrets, io
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
import pyautogui
from PIL import Image
import uvicorn

TOKEN = os.environ.get("SUDHIT_DESKTOP_TOKEN", "")
if len(TOKEN) < 24:
    raise SystemExit("Set SUDHIT_DESKTOP_TOKEN to a random value of at least 24 characters.")
app = FastAPI(title="SUDHIT local desktop bridge")
armed = False
armed_until = 0.0
pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.12

def auth(x_sudhit_token: str | None):
    if not x_sudhit_token or not secrets.compare_digest(x_sudhit_token, TOKEN):
        raise HTTPException(401, "Invalid local bridge token.")

def require_armed():
    global armed
    if not armed or __import__("time").time() > armed_until:
        armed = False
        raise HTTPException(403, "Desktop control is stopped or its 30-second inactivity lease expired.")
    globals()["armed_until"] = __import__("time").time() + 30.0

class Action(BaseModel):
    kind: str
    x: int | None = None
    y: int | None = None
    text: str | None = Field(default=None, max_length=2000)
    key: str | None = None

@app.get("/health")
def health(x_sudhit_token: str | None = Header(default=None)):
    auth(x_sudhit_token)
    return {"ok": True, "armed": armed, "stopped": not armed, "screen": pyautogui.size()}

@app.post("/arm")
def arm(x_sudhit_token: str | None = Header(default=None)):
    global armed, armed_until
    auth(x_sudhit_token); armed = True; armed_until = __import__("time").time() + 30.0
    return {"ok": True, "armed": True}

@app.post("/stop")
def stop(x_sudhit_token: str | None = Header(default=None)):
    global armed, armed_until
    auth(x_sudhit_token); armed = False; armed_until = 0.0
    return {"ok": True, "stopped": True}

@app.get("/screen")
def screen(x_sudhit_token: str | None = Header(default=None)):
    auth(x_sudhit_token)
    require_armed()
    shot = pyautogui.screenshot()
    buf = io.BytesIO(); shot.save(buf, format="PNG")
    import base64
    return {"ok": True, "width": shot.width, "height": shot.height, "imageBase64": base64.b64encode(buf.getvalue()).decode("ascii")}

@app.post("/action")
def action(a: Action, x_sudhit_token: str | None = Header(default=None)):
    auth(x_sudhit_token)
    require_armed()
    width, height = pyautogui.size()
    if a.kind == "click":
        if a.x is None or a.y is None or not (0 <= a.x < width and 0 <= a.y < height):
            raise HTTPException(400, "Click coordinates are outside the screen.")
        pyautogui.click(a.x, a.y)
    elif a.kind == "type":
        if a.text is None: raise HTTPException(400, "Text is required.")
        pyautogui.write(a.text, interval=0.01)
    elif a.kind == "key":
        allowed = {"enter", "esc", "tab", "space", "backspace", "delete", "up", "down", "left", "right", "home", "end"}
        if (a.key or "").lower() not in allowed: raise HTTPException(400, "Key is not allowed.")
        pyautogui.press(a.key.lower())
    else:
        raise HTTPException(400, "Only click, type and a small safe key allowlist are supported.")
    return {"ok": True, "kind": a.kind}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="warning")
