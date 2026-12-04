# Local workflow execution

The backend runs the supported `input` → `llm` → `output` workflow and sends chat completions only to the configured llama.cpp server.

## Configure and start the backend (PowerShell)

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
$env:LLAMA_CPP_BASE_URL = "http://localhost:8080/v1"
$env:LLAMA_CPP_MODEL = "qwen2.5-1.5b-instruct"
$env:LLAMA_CPP_TIMEOUT = "120"
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload
```

Keep the llama.cpp server running separately. The backend does not download or start a model.
For an existing llama.cpp build in WSL, start the already-built server with its local GGUF path, for example:

```bash
./build/bin/llama-server -m /path/to/qwen2.5-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8080
```

Replace the example model path with the path to the model you already use.

## Start the frontend

In another terminal:

```powershell
Set-Location frontend
npm install
npm start
```

The React development server proxies API requests to `http://localhost:8000`.

## Run an Input → LLM → Output workflow

1. Choose **New Automation** to clear the sample canvas.
2. Drag an Input, LLM, and Output node onto the canvas.
3. Enter the prompt in the Input node's **Text value** field. Optionally add an LLM system prompt.
4. Connect Input `value` to LLM `prompt`, then LLM `response` to Output `value`.
5. Click **Run** and wait for the backend response. The generated text appears in the Output node; failures are shown in the execution status.

## Run backend tests

From the repository root:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m unittest test_main
```
