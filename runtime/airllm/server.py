#!/usr/bin/env python
"""Small OpenAI-compatible HTTP adapter for AirLLM.

Bind to loopback only. Model weights are loaded lazily on first request.
"""
from __future__ import annotations
import argparse
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

MODEL_ID = ""
MODEL = None
TOKENIZER = None
LOAD_LOCK = threading.Lock()
REQUEST_LOCK = threading.Lock()


def load_model():
    global MODEL, TOKENIZER
    if MODEL is not None:
        return MODEL, TOKENIZER
    with LOAD_LOCK:
        if MODEL is not None:
            return MODEL, TOKENIZER
        from airllm import AutoModel
        model = AutoModel.from_pretrained(MODEL_ID)
        MODEL = model
        TOKENIZER = model.tokenizer
    return MODEL, TOKENIZER


def make_prompt(messages: list[dict[str, Any]], tokenizer) -> str:
    cleaned = []
    for item in messages:
        if not isinstance(item, dict):
            continue
        role = str(item.get("role", "user"))[:24]
        content = item.get("content", "")
        if isinstance(content, list):
            # AirLLM text adapter deliberately does not accept image payloads.
            content = " ".join(str(x.get("text", "")) for x in content if isinstance(x, dict))
        if isinstance(content, str) and content:
            cleaned.append({"role": role, "content": content})
    if not cleaned:
        raise ValueError("At least one text message is required.")
    if hasattr(tokenizer, "apply_chat_template"):
        try:
            return tokenizer.apply_chat_template(cleaned, tokenize=False, add_generation_prompt=True)
        except Exception:
            pass
    return "\n\n".join(f"{m['role'].upper()}: {m['content']}" for m in cleaned) + "\n\nASSISTANT:"


def generate(messages: list[dict[str, Any]], max_tokens: int, temperature: float) -> tuple[str, int, int]:
    import torch
    model, tokenizer = load_model()
    prompt = make_prompt(messages, tokenizer)
    inputs = tokenizer(
        [prompt],
        return_tensors="pt",
        return_attention_mask=False,
        truncation=True,
        max_length=int(os.environ.get("AIRLLM_CONTEXT_LENGTH", "2048")),
        padding=False,
    )
    device = "cuda" if torch.cuda.is_available() else "cpu"
    input_ids = inputs["input_ids"].to(device)
    kwargs = {
        "max_new_tokens": max(1, min(int(max_tokens), 2048)),
        "use_cache": True,
        "return_dict_in_generate": True,
    }
    if temperature > 0:
        kwargs.update({"do_sample": True, "temperature": max(0.01, min(temperature, 2.0))})
    started = time.perf_counter()
    with REQUEST_LOCK, torch.inference_mode():
        output = model.generate(input_ids, **kwargs)
    elapsed = max(0.001, time.perf_counter() - started)
    sequences = output.sequences[0]
    generated = sequences[input_ids.shape[-1]:]
    text = tokenizer.decode(generated, skip_special_tokens=True).strip()
    prompt_tokens = int(input_ids.shape[-1])
    completion_tokens = int(generated.shape[-1])
    return text, prompt_tokens, completion_tokens


class Handler(BaseHTTPRequestHandler):
    server_version = "SUDHIT-AirLLM/1.0"

    def log_message(self, fmt, *args):
        print("%s - %s" % (self.address_string(), fmt % args), flush=True)

    def send_json(self, code: int, value: dict):
        raw = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/health":
            self.send_json(200, {"ok": True, "engine": "airllm", "model": MODEL_ID, "loaded": MODEL is not None})
            return
        if self.path == "/v1/models":
            self.send_json(200, {"object": "list", "data": [{"id": MODEL_ID, "object": "model", "owned_by": "local"}]})
            return
        self.send_json(404, {"error": {"message": "Not found"}})

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            self.send_json(404, {"error": {"message": "Not found"}})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 1_000_000:
                raise ValueError("Request body must be between 1 byte and 1 MB.")
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(body, dict):
                raise ValueError("Expected a JSON object.")
            requested = body.get("model", MODEL_ID)
            if requested not in (MODEL_ID, "airllm-local"):
                raise ValueError("This AirLLM service is configured for a different model.")
            messages = body.get("messages")
            if not isinstance(messages, list):
                raise ValueError("messages must be an array.")
            text, prompt_tokens, completion_tokens = generate(
                messages,
                int(body.get("max_tokens", body.get("max_completion_tokens", 256))),
                float(body.get("temperature", 0.2)),
            )
            response = {
                "id": "chatcmpl-sudhit-airllm",
                "object": "chat.completion",
                "created": int(time.time()),
                "model": MODEL_ID,
                "choices": [{"index": 0, "message": {"role": "assistant", "content": text},
                             "finish_reason": "stop"}],
                "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens,
                          "total_tokens": prompt_tokens + completion_tokens},
            }
            self.send_json(200, response)
        except Exception as exc:
            self.send_json(500, {"error": {"message": str(exc), "type": "airllm_error"}})


def main():
    global MODEL_ID
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True, help="Hugging Face model ID or local model folder")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8767)
    args = parser.parse_args()
    if args.host not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("AirLLM adapter must bind to loopback only.")
    MODEL_ID = args.model.strip()
    if not MODEL_ID:
        raise SystemExit("A model ID is required.")
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"SUDHIT AirLLM adapter listening on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
