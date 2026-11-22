<<<<<<< HEAD
AI Automation Learning Platform
An interactive, node-based educational platform designed to help non-technical students visually learn and build AI automation workflows without writing a single line of code.

🚀 Overview
This platform provides a visual canvas where users can drag, drop, and connect various nodes (such as Text Inputs, LLMs, and Decision Routers) to create data pipelines. It features a robust backend that validates workflows to ensure they form a valid Directed Acyclic Graph (DAG) using Kahn's Algorithm, preventing infinite loops and ensuring logical execution.

✨ Features
Visual Workflow Builder: Intuitive drag-and-drop interface powered by React Flow.
Schema-Driven Nodes: Modular node registry making it incredibly easy to add new node types (e.g., API gateways, AI Agents, Vector Memory).
Dynamic Text Variables: Specialized text nodes that auto-detect {{variables}} and instantly create corresponding input handles.
DAG Validation Engine: Backend execution logic that performs topological sorting and cycle detection.
Educational Focus: Designed specifically for beginners to understand data flow, state management, and AI pipeline routing visually.
🛠️ Tech Stack
Frontend: React, React Flow, Zustand (State Management), Tailwind CSS, Lucide React
Backend: Python, FastAPI, Uvicorn, Pydantic
📦 Installation & Setup
Prerequisites
Node.js (v16+)
Python (3.9+)
npm or yarn
1. Clone the repository
bash

git clone https://github.com/your-username/your-repo-name.git
cd your-repo-name
2. Setup the Backend (FastAPI)
Open a terminal and navigate to the backend directory:

bash

cd backend
# (Optional) Create a virtual environment
python -m venv venv
source venv/bin/activate # On Windows use `venv\Scripts\activate`
# Install dependencies
pip install -r requirements.txt
# Start the server
uvicorn main:app --reload
The backend API will run on http://localhost:8000.

3. Setup the Frontend (React)
Open a new terminal and navigate to the frontend directory:

bash

cd frontend
# Install dependencies
npm install
# Start the development server
npm start
The frontend application will start and run on http://localhost:3000. It is configured to automatically proxy API requests to the backend.

💡 Usage
Open http://localhost:3000 in your browser.
Click New Automation to open the canvas.
Drag nodes from the toolbar onto the canvas.
Connect the output handle of one node to the input handle of another to form a pipeline.
In a Text node, type variables wrapped in double curly braces (e.g., Hello {{name}}!) to dynamically generate input ports on the node.
Click Submit in the top right to validate the graph structure and ensure there are no cycles.
🤝 Contributing
Contributions, issues, and feature requests are welcome! Feel free to check the issues page.

📝 License
=======

# AI Automation Learning Platform

An interactive, node-based educational platform designed to help non-technical students visually learn and build AI automation workflows without writing a single line of code.

## 🚀 Overview

This platform provides a visual canvas where users can drag, drop, and connect various nodes (such as Text Inputs, LLMs, and Decision Routers) to create data pipelines. It features a robust backend that validates workflows to ensure they form a valid Directed Acyclic Graph (DAG) using Kahn's Algorithm, preventing infinite loops and ensuring logical execution.

## ✨ Features

- **Visual Workflow Builder:** Intuitive drag-and-drop interface powered by React Flow.
- **Schema-Driven Nodes:** Modular node registry making it incredibly easy to add new node types (e.g., API gateways, AI Agents, Vector Memory).
- **Dynamic Text Variables:** Specialized text nodes that auto-detect `{{variables}}` and instantly create corresponding input handles.
- **DAG Validation Engine:** Backend execution logic that performs topological sorting and cycle detection.
- **Educational Focus:** Designed specifically for beginners to understand data flow, state management, and AI pipeline routing visually.

## 🛠️ Tech Stack

- **Frontend:** React, React Flow, Zustand (State Management), Tailwind CSS, Lucide React
- **Backend:** Python, FastAPI, Uvicorn, Pydantic

## 📦 Installation & Setup

### Prerequisites
- Node.js (v16+)
- Python (3.9+)
- npm or yarn

### 1. Clone the repository
```bash
git clone https://github.com/your-username/your-repo-name.git
cd your-repo-name
```

### 2. Setup the Backend (FastAPI)
Open a terminal and navigate to the `backend` directory:
```bash
cd backend

# (Optional) Create a virtual environment
python -m venv venv
source venv/bin/activate # On Windows use `venv\Scripts\activate`

# Install dependencies
pip install -r requirements.txt

# Start the server
uvicorn main:app --reload
```
The backend API will run on `http://localhost:8000`.

### 3. Setup the Frontend (React)
Open a new terminal and navigate to the `frontend` directory:
```bash
cd frontend

# Install dependencies
npm install

# Start the development server
npm start
```
The frontend application will start and run on `http://localhost:3000`. It is configured to automatically proxy API requests to the backend.

## 💡 Usage

1. Open `http://localhost:3000` in your browser.
2. Click **New Automation** to open the canvas.
3. Drag nodes from the toolbar onto the canvas.
4. Connect the output handle of one node to the input handle of another to form a pipeline.
5. In a Text node, type variables wrapped in double curly braces (e.g., `Hello {{name}}!`) to dynamically generate input ports on the node.
6. Click **Submit** in the top right to validate the graph structure and ensure there are no cycles.

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the issues page.

## 📝 License

>>>>>>> 5c55d89 (Timeline of agents updated)
This project is licensed under the MIT License.
