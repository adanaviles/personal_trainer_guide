"""
FastAPI app: routes, models, static client.
Run from project root: uv run uvicorn src.app:app --reload
"""
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .compute import check_overtraining
from .exercises_data import EXERCISES

# --- Models ---


class ExerciseCatalogEntry(BaseModel):
    id: str
    name: str
    muscles: list[str]
    difficulty: str


class SelectedExercise(BaseModel):
    exercise_id: str = Field(..., description="ID from the catalog")
    reps: int | None = Field(None, ge=0)
    sets: int | None = Field(None, ge=1)
    rounds: int | None = Field(None, ge=1)
    duration_minutes: int | None = Field(None, ge=1, le=120)
    weight_kg: float | None = Field(None, ge=0, description="Weight used (kg)")
    rm_kg: float | None = Field(None, ge=0, description="Your 1RM / personal best for this exercise (kg)")


class CheckRequest(BaseModel):
    exercises: list[SelectedExercise]


class MuscleResult(BaseModel):
    overtraining: bool
    score: int
    message: str
    exercise_names: list[str]


class CheckResponse(BaseModel):
    overtraining: bool
    score: int
    message: str
    by_muscle: dict[str, MuscleResult]
    details: list[str]


# --- App ---

app = FastAPI(title="CrossFit Overtraining Check", version="2.0.0")

# API routes must be registered before the "/" mount so they take precedence
@app.get("/api/exercises", response_model=list[ExerciseCatalogEntry])
def list_exercises():
    """Full catalog for the UI to choose from."""
    return [ExerciseCatalogEntry(**e) for e in EXERCISES]


@app.post("/api/check", response_model=CheckResponse)
def check(request: CheckRequest):
    if not request.exercises:
        raise HTTPException(status_code=400, detail="At least one exercise required.")
    # Convert to dicts for compute layer
    selected = [e.model_dump() for e in request.exercises]
    try:
        result = check_overtraining(selected)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return CheckResponse(**result)


# Client (web UI) – mount last so /api/* is matched first
_client_dir = Path(__file__).resolve().parent.parent / "client"
if _client_dir.exists():
    app.mount("/", StaticFiles(directory=str(_client_dir), html=True), name="client")
