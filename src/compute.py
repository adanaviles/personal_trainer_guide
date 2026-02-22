"""
Overtraining compute logic: load scoring and per-muscle check.
Uses plain dicts in/out so it stays independent of the web layer.
"""

from .exercises_data import MUSCLE_GROUPS

# Built from exercises_data in app when needed, or we import EXERCISES and build here
from .exercises_data import EXERCISES

EXERCISES_BY_ID = {e["id"]: e for e in EXERCISES}

MUSCLE_OVERTRAINING_THRESHOLD = 35
GLOBAL_OVERTRAINING_THRESHOLD = 55


def _intensity_factor(se: dict) -> float:
    """
    Multiplier from weight vs 1RM. When both weight_kg and rm_kg are set,
    returns 1 + (weight_kg/rm_kg) capped at 1, so e.g. 50% 1RM => 1.5, 100% => 2.0.
    Otherwise returns 1.0 (no extra load).
    """
    weight_kg = se.get("weight_kg")
    rm_kg = se.get("rm_kg")
    if rm_kg is None or rm_kg <= 0 or weight_kg is None:
        return 1.0
    intensity = min(1.0, weight_kg / rm_kg)
    return 1.0 + intensity


def compute_load(se: dict) -> int:
    """
    Load score from reps/sets/rounds/duration, then scaled by intensity
    (weight_kg / rm_kg). 10 reps at 100 kg with 200 kg 1RM scores higher than
    10 reps at 10 kg with 200 kg 1RM.
    """
    base = 10
    reps = se.get("reps")
    sets = se.get("sets")
    if reps is not None and sets is not None:
        base += min(20, (reps * sets) // 15)
    elif reps is not None:
        base += min(15, reps // 10)
    rounds = se.get("rounds")
    if rounds is not None:
        base += min(12, rounds * 2)
    duration_minutes = se.get("duration_minutes")
    if duration_minutes is not None:
        base += min(15, duration_minutes // 3)
    factor = _intensity_factor(se)
    return int(round(base * factor))


def check_overtraining(selected: list[dict]) -> dict:
    """
    selected: list of dicts with keys exercise_id, optional reps, sets, rounds, duration_minutes.
    Returns dict: overtraining, score, message, by_muscle, details.
    Raises ValueError if an exercise_id is unknown.
    """
    by_muscle: dict[str, list[tuple[int, str]]] = {m: [] for m in MUSCLE_GROUPS}
    details: list[str] = []
    total_global = 0

    for se in selected:
        exercise_id = se.get("exercise_id")
        catalog = EXERCISES_BY_ID.get(exercise_id)
        if not catalog:
            raise ValueError(f"Unknown exercise_id: {exercise_id}")
        name = catalog["name"]
        muscles = catalog["muscles"]
        load = compute_load(se)
        total_global += load
        weight = se.get("weight_kg")
        rm = se.get("rm_kg")
        if weight is not None and rm is not None and rm > 0:
            pct = min(100, int(round(100 * weight / rm)))
            details.append(f"{name}: +{load} load (reps/sets/rounds/duration, {weight} kg @ {pct}% of {rm} kg 1RM)")
        else:
            details.append(f"{name}: +{load} load (reps/sets/rounds/duration)")

        targets = MUSCLE_GROUPS if "full_body" in muscles else muscles
        for m in targets:
            if m in by_muscle:
                by_muscle[m].append((load, name))

    by_muscle_result: dict[str, dict] = {}
    for muscle, contributions in by_muscle.items():
        if not contributions:
            continue
        score = sum(c[0] for c in contributions)
        names = [c[1] for c in contributions]
        overtraining = score > MUSCLE_OVERTRAINING_THRESHOLD
        if overtraining:
            msg = (
                f"High volume for {muscle} (score {score}). "
                f"Consider rest or reducing exercises targeting {muscle}."
            )
        else:
            msg = f"{muscle}: OK (score {score})."
        by_muscle_result[muscle] = {
            "overtraining": overtraining,
            "score": score,
            "message": msg,
            "exercise_names": names,
        }

    global_overtraining = total_global > GLOBAL_OVERTRAINING_THRESHOLD
    if global_overtraining:
        message = (
            f"Total load is {total_global} (threshold {GLOBAL_OVERTRAINING_THRESHOLD}). "
            "Overall volume is high; consider reducing or adding rest."
        )
    else:
        message = (
            f"Total load is {total_global}. Overall volume is within a reasonable range. "
            "Check per-muscle results below for balance."
        )

    return {
        "overtraining": global_overtraining,
        "score": total_global,
        "message": message,
        "by_muscle": by_muscle_result,
        "details": details,
    }
