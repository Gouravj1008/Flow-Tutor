# Tool-Using Research Agent

## Objective

Tool-Using Research Agent is an agent that will answer research questions by
using external tools and citing the sources it fetches.

## Current stage

**Part 01 — Project Foundation**

This version contains only the Python project structure and a minimal health
check. It does not include an LLM, search APIs, citations, or LangGraph.

## Planned architecture

The project will grow in stages toward the following high-level flow:

1. Receive a research question.
2. Plan and select appropriate external tools.
3. Fetch and process source information.
4. Compose an answer grounded in the fetched sources.
5. Return source citations with the answer.

The implementation details will be added incrementally in later parts.

## Installation

Python 3.11 or newer is required.

```bash
cd research-agent
python -m venv .venv
```

Activate the virtual environment:

```bash
# Windows PowerShell
.venv\Scripts\Activate.ps1

# macOS/Linux
source .venv/bin/activate
```

Install the current dependencies:

```bash
python -m pip install -r requirements.txt
```

There are no external dependencies in this stage.

## Run the current version

From the `research-agent` directory, run:

```bash
python -m app.main
```

Expected output:

```text
Tool-Using Research Agent foundation is working.
```
