"""Run OmniRouter as a loopback-only headless backend for SUDHIT."""
import os
import webbrowser

# OmniRouter's upstream lifespan opens its management UI. SUDHIT owns the UI.
webbrowser.open = lambda *args, **kwargs: False

from backend.main import app
import uvicorn

if __name__ == "__main__":
    port = int(os.environ.get("OMNIROUTER_PORT", "9090"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning", access_log=False)
