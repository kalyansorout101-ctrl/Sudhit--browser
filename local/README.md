# SUDHIT local runtimes

## OmniRouter

SUDHIT connects to the local OpenAI-compatible OmniRouter API at http://127.0.0.1:9090/v1.
Install and start OmniRouter separately from its official repository:
https://github.com/OmniDimen/OmniRouter

Configure upstream providers and models in OmniRouter's own local dashboard. Provider API credentials, if any, belong in OmniRouter and are not required by the SUDHIT browser-to-router connection itself.

## AirLLM

This is an optional Python runtime, not a built-in model. Install Python 3.11+, then in this folder run:

    python -m pip install -r requirements-airllm.txt

Run start_airllm.bat. The first request loads the configured Hugging Face model and may download large model files. You need adequate disk space, RAM and supported acceleration. AirLLM reduces VRAM use by streaming layers; it does not guarantee fast generation or low system-RAM use. On an 8 GB laptop, begin with a small model and expect slow first load. SUDHIT's local model endpoint is http://127.0.0.1:8091/v1.

## Local desktop bridge

Install Python dependencies:

    python -m pip install -r requirements-desktop.txt

Run start_desktop_bridge.bat, copy its one-time token into the Desktop Control panel, then connect. Desktop actions remain disarmed until you press Approve & arm. EMERGENCY STOP disarms the bridge. The sidecar binds only to 127.0.0.1, requires a random token, captures screenshots only on request, and exposes only click, text entry and a small key allowlist. It does not expose shell execution, arbitrary file access or remote network access.

Important: this is a SUDHIT local bridge implementing the control interface. It is not the user's modified OpenClaw NightShift sidecar and does not reuse its source. The uploaded modified OpenClaw archive has not been inspectable in this build environment, so a direct adapter to that exact fork remains unverified.

## Multi-AI development

The task runner opens selected AI websites, submits the same task, collects responses and stores each response in that provider's local workspace. This is browser-based collaboration; each website still requires manual sign-in. It does not grant the models direct access to the repository or run generated commands automatically. Review generated code and approve changes before merging.
