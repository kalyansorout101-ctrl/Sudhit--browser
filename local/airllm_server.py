"""Optional local AirLLM OpenAI-compatible adapter. Bind to loopback only."""
import os
import time
from typing import Any
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

MODEL_ID = os.environ.get("SUDHIT_AIRLLM_MODEL", "Qwen/Qwen2.5-0.5B-Instruct")
MAX_NEW_TOKENS = int(os.environ.get("SUDHIT_AIRLLM_MAX_TOKENS", "384"))
app = FastAPI(title="SUDHIT AirLLM local adapter")
_model = None

class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    model: str = "local"
    messages: list[Message] = Field(min_length=1, max_length=30)
    stream: bool = False
    max_tokens: int = Field(default=256, ge=1, le=768)

def load_model():
    global _model
    if _model is None:
        try:
            from airllm import AutoModel
            _model = AutoModel.from_pretrained(MODEL_ID)
        except Exception as exc:
            raise RuntimeError("AirLLM model could not load: " + str(exc)) from exc
    return _model

@app.get("/health")
def health():
    return {"ok": True, "runtime": "airllm", "model": MODEL_ID, "loaded": _model is not None}

@app.get("/v1/models")
def models():
    return {"object": "list", "data": [{"id": "local", "object": "model", "owned_by": "local"}]}

@app.post("/v1/chat/completions")
def completions(request: ChatRequest):
    if request.stream:
        raise HTTPException(400, "Streaming is not supported by this adapter yet.")
    if sum(len(m.content) for m in request.messages) > 30000:
        raise HTTPException(413, "Prompt is too large.")
    prompt = "\n".join(("System: " if m.role == "system" else "User: " if m.role == "user" else "Assistant: ") + m.content for m in request.messages)
    prompt += "\nAssistant:"
    started = time.time()
    try:
        model = load_model()
        tokens = model.tokenizer([prompt], return_tensors="pt", return_attention_mask=False,
                                 truncation=True, max_length=1024, padding=False)
        output = model.generate(tokens["input_ids"].to(model.device), max_new_tokens=min(request.max_tokens, MAX_NEW_TOKENS),
                                use_cache=True, return_dict_in_generate=True)
        decoded = model.tokenizer.decode(output.sequences[0], skip_special_tokens=True)
        answer = decoded[len(prompt):].strip() if decoded.startswith(prompt) else decoded.strip()
        return {"id": "sudhit-airllm-" + str(int(started)), "object": "chat.completion",
                "created": int(started), "model": MODEL_ID,
                "choices": [{"index": 0, "message": {"role": "assistant", "content": answer},
                             "finish_reason": "stop"}],
                "usage": {"prompt_tokens": int(tokens["input_ids"].shape[-1]),
                          "completion_tokens": int(output.sequences.shape[-1] - tokens["input_ids"].shape[-1])}}
    except Exception as exc:
        raise HTTPException(503, str(exc)) from exc

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8091, log_level="info")
