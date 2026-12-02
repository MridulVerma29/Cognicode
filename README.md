# Cognicode

**Learn Smarter. Code Better.**

Cognicode is a research-oriented adaptive programming tutor inspired by published work on adaptive programming education. This repository is an original prototype, not a reproduction of the original authors' source code.

## What's implemented

- React + Vite learning dashboard.
- FastAPI question, concept graph, feedback and recommendation endpoints.
- Real C++17 compilation and stdin/stdout test-case checking through Docker.
- Separate restricted container for each compilation and test run: no network, read-only container filesystem, dropped Linux capabilities, no-new-privileges, memory/CPU/PID limits, and host-side timeouts.
- Five sample exercises with synthetic test cases.

## Requirements

- Python 3.10+
- Node.js 20+
- Docker Desktop installed and running (Linux containers enabled)

The first run may need to download the compiler image. In a terminal, run `docker pull gcc:14` once. Docker must remain running while students submit code.

## Run the backend (Windows PowerShell)

```powershell
cd C:\Users\admin\Downloads\Cognicode\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

If PowerShell blocks activation, run `python -m pip install -r requirements.txt` without activating the environment, using the same Python installation that launches Uvicorn.

Backend API: http://127.0.0.1:8000  
Interactive API docs: http://127.0.0.1:8000/docs

## Run Docker and fetch compiler image

In another terminal:

```powershell
docker info
docker pull gcc:14
```

If `docker info` fails, start Docker Desktop first. Cognicode returns a helpful `503` when Docker is unavailable; it does not silently fall back to executing student code on the API host.

## Run the frontend

Open a second terminal:

```powershell
cd C:\Users\admin\Downloads\Cognicode\frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal, usually http://localhost:5173. Choose an exercise and click **Run test cases**.

## API usage

`POST /api/execute`

```json
{
  "question_id": "binary-001",
  "language": "cpp",
  "code": "#include <bits/stdc++.h>\\nusing namespace std;\\nint main(){ cout << 3 << '\\\\n'; }"
}
```

The code is compiled as C++17 and run against the selected exercise's test inputs. Output comparison trims leading/trailing whitespace but otherwise compares exact output.

## Important safety limitations

This is a local research prototype, **not a production-grade public code judge**. Docker reduces risk but does not guarantee perfect isolation, particularly if the host's Docker daemon is exposed or vulnerable. Keep the API local, do not publish it directly to the internet, keep Docker updated, and consider a dedicated sandbox service/VM and additional output-rate controls before multi-user deployment. Each test run has a 2-second timeout; compilation has a 15-second timeout. The runner uses the `gcc:14` image by default; set `COGNICODE_CPP_IMAGE` to change it.

## Research attribution

Na Nongkhai, L., Wang, J., Wynn, A., & Mendori, T. (2026). *Evaluating adaptive and generative AI-based feedback and recommendations in a knowledge-graph-integrated programming learning system*. Computers and Education: Artificial Intelligence, 10, 100526. https://doi.org/10.1016/j.caeai.2025.100526

Cognicode's proposed research extensions include execution-grounded feedback verification, misconception-aware learner tracking, and confidence-aware adaptive exercise recommendations. These remain hypotheses to evaluate, not established improvements.
