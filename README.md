# CrossFit Overtraining Check

Choose exercises from a catalog, add reps/sets/rounds/duration, and get an overtraining check **overall** and **per muscle group** (e.g. legs, shoulders, core). If you stack three leg exercises with high volume, you’ll see whether you’re overtraining legs specifically.

## Project structure

- **`src/`** — backend (Python/FastAPI)
  - `src/app.py` — FastAPI app, API routes, static client mount
  - `src/compute.py` — overtraining logic (load scoring, per-muscle check)
  - `src/exercises_data.py` — exercise catalog and muscle groups
- **`client/`** — web UI (HTML, CSS, JS)
  - `client/index.html` — page shell
  - `client/styles.css` — layout and theme
  - `client/app.js` — catalog fetch, form, check request, result render

## Run

```bash
uv sync
uv run uvicorn src.app:app --reload
```

Open **http://localhost:8000**. Pick exercises from the list, fill in reps/sets/rounds/duration, then click **Check overtraining**.

## API

- **`GET /`** — serves the client UI (index.html, styles.css, app.js)
- **`GET /api/exercises`** — returns the full exercise catalog: `[{ "id", "name", "muscles", "difficulty" }, ...]`  
  Muscles are e.g. `legs`, `glutes`, `back`, `shoulders`, `chest`, `arms`, `core`, `full_body`.
- **`POST /api/check`** — body:
  ```json
  {
    "exercises": [
      { "exercise_id": "barbell-back-squat", "reps": 10, "sets": 3, "rounds": null, "duration_minutes": null }
    ]
  }
  ```
  Returns:
  ```json
  {
    "overtraining": false,
    "score": 42,
    "message": "...",
    "by_muscle": {
      "legs": { "overtraining": true, "score": 38, "message": "...", "exercise_names": ["Barbell Back Squat", "Pistol Squat"] },
      "core": { "overtraining": false, "score": 12, "message": "core: OK (score 12).", "exercise_names": ["Plank"] }
    },
    "details": ["Barbell Back Squat: +20 load (reps/sets/rounds/duration)", ...]
  }
  ```

Exercise catalog is based on the [Full List of CrossFit Exercises](https://thefitnessphantom.com/list-of-crossfit-exercises-with-pdf/) (barbell, dumbbell, kettlebell, rings, pull-up bar, bodyweight, and other movements).
