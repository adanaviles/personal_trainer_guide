/**
 * CrossFit Overtraining Check – client app
 * Fetches exercise catalog, builds workout form, calls /api/check and renders results.
 */

const DOM = {
  exercises: document.getElementById('exercises'),
  result: document.getElementById('result'),
  btnAdd: document.getElementById('btn-add'),
  btnCheck: document.getElementById('btn-check'),
  muscleDiagramWrap: document.getElementById('muscle-diagram-wrap'),
  muscleDiagram: document.getElementById('muscle-diagram'),
};

let catalog = [];
let muscleDiagramLoaded = false;

async function loadCatalog() {
  const res = await fetch('/api/exercises');
  if (!res.ok) throw new Error('Failed to load exercises');
  catalog = await res.json();
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function addExercise() {
  const div = document.createElement('div');
  div.className = 'exercise';
  const options = catalog.length
    ? catalog.map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)} (${e.muscles.join(', ')})</option>`).join('')
    : '<option value="">Loading…</option>';
  div.innerHTML = `
    <label>Exercise</label>
    <select name="exercise_id" required>${options}</select>
    <div class="row">
      <label>Reps</label>
      <input type="number" name="reps" min="0" placeholder="—">
      <label>Sets</label>
      <input type="number" name="sets" min="1" placeholder="—">
    </div>
    <div class="row">
      <label>Rounds</label>
      <input type="number" name="rounds" min="1" placeholder="—">
      <label>Duration (min)</label>
      <input type="number" name="duration_minutes" min="1" placeholder="—">
    </div>
    <div class="row">
      <label>Weight (kg)</label>
      <input type="number" name="weight_kg" min="0" step="0.5" placeholder="—">
      <label>1RM (kg)</label>
      <input type="number" name="rm_kg" min="0" step="0.5" placeholder="—">
    </div>
    <button type="button" class="btn btn-remove" data-remove>Remove</button>
  `;
  div.querySelector('[data-remove]').addEventListener('click', () => removeExercise(div));
  DOM.exercises.appendChild(div);
  div.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function removeExercise(el) {
  el.classList.add('removing');
  setTimeout(() => el.remove(), 280);
}

function collectExercises() {
  const out = [];
  DOM.exercises.querySelectorAll('.exercise').forEach((block) => {
    const exerciseId = block.querySelector('[name="exercise_id"]').value;
    if (!exerciseId) return;
    const get = (name) => block.querySelector(`[name="${name}"]`).value;
    const ex = { exercise_id: exerciseId };
    const reps = get('reps');
    if (reps !== '') ex.reps = parseInt(reps, 10);
    const sets = get('sets');
    if (sets !== '') ex.sets = parseInt(sets, 10);
    const rounds = get('rounds');
    if (rounds !== '') ex.rounds = parseInt(rounds, 10);
    const duration = get('duration_minutes');
    if (duration !== '') ex.duration_minutes = parseInt(duration, 10);
    const weightKg = get('weight_kg');
    if (weightKg !== '') ex.weight_kg = parseFloat(weightKg);
    const rmKg = get('rm_kg');
    if (rmKg !== '') ex.rm_kg = parseFloat(rmKg);
    out.push(ex);
  });
  return out;
}

function renderResult(data) {
  const globalClass = data.overtraining ? 'warn' : 'ok';
  let html = `<div class="result-global ${globalClass}"><strong>${escapeHtml(data.message)}</strong>`;
  if (data.details?.length) {
    html += '<ul><li>' + data.details.map((d) => escapeHtml(d)).join('</li><li>') + '</li></ul>';
  }
  html += '</div>';

  if (data.by_muscle && Object.keys(data.by_muscle).length) {
    html += '<p class="by-muscle-title">By muscle group</p>';
    const entries = Object.entries(data.by_muscle);
    entries.forEach(([muscle, r], i) => {
      const cls = r.overtraining ? 'warn' : 'ok';
      const names = r.exercise_names?.length
        ? `<span class="exercise-names">(${r.exercise_names.join(', ')})</span>`
        : '';
      html += `<div class="result-muscle ${cls}" style="animation-delay: ${i * 0.05}s">`;
      html += `<strong>${escapeHtml(muscle)}</strong>: ${escapeHtml(r.message)} ${names}`;
      html += '</div>';
    });
  }
  return html;
}

function updateMuscleDiagram(byMuscle) {
  if (!DOM.muscleDiagramWrap || !DOM.muscleDiagram) return;
  const container = DOM.muscleDiagram;
  const regions = container.querySelectorAll('.muscle-region');
  regions.forEach((el) => {
    const muscle = el.getAttribute('data-muscle');
    if (!muscle) return;
    el.classList.remove('muscle-ok', 'muscle-overtrain');
    const data = byMuscle[muscle];
    if (data) {
      el.classList.add(data.overtraining ? 'muscle-overtrain' : 'muscle-ok');
      const label = muscle.charAt(0).toUpperCase() + muscle.slice(1);
      const status = data.overtraining ? 'High load' : 'OK';
      el.setAttribute('title', `${label}: ${status} (score ${data.score})`);
    }
  });
}

async function loadMuscleDiagram() {
  if (muscleDiagramLoaded || !DOM.muscleDiagram) return;
  try {
    const res = await fetch('/muscle-diagram.svg');
    if (!res.ok) return;
    const text = await res.text();
    DOM.muscleDiagram.innerHTML = text;
    muscleDiagramLoaded = true;
  } catch (_) {
    /* ignore */
  }
}

async function check() {
  DOM.result.innerHTML = '';
  if (DOM.muscleDiagramWrap) {
    DOM.muscleDiagramWrap.hidden = true;
  }
  const exercises = collectExercises();
  if (exercises.length === 0) {
    DOM.result.innerHTML = '<p class="error">Add at least one exercise and select it from the list.</p>';
    DOM.result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  DOM.btnCheck.disabled = true;
  DOM.btnCheck.textContent = 'Checking…';
  try {
    const res = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exercises }),
    });
    const data = await res.json();
    if (!res.ok) {
      DOM.result.innerHTML = '<p class="error">' + escapeHtml(data.detail || res.statusText) + '</p>';
      return;
    }
        DOM.result.innerHTML = renderResult(data);
        if (data.by_muscle && Object.keys(data.by_muscle).length > 0) {
          await loadMuscleDiagram();
          if (DOM.muscleDiagramWrap && muscleDiagramLoaded) {
            DOM.muscleDiagramWrap.hidden = false;
            DOM.muscleDiagramWrap.setAttribute('aria-hidden', 'false');
            updateMuscleDiagram(data.by_muscle);
          }
        }
        DOM.result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    DOM.result.innerHTML = '<p class="error">Request failed: ' + escapeHtml(e.message) + '</p>';
  } finally {
    DOM.btnCheck.disabled = false;
    DOM.btnCheck.textContent = 'Check overtraining';
  }
}

(async function init() {
  DOM.result.innerHTML = '<p class="loading">Loading exercise list…</p>';
  DOM.btnAdd.addEventListener('click', addExercise);
  DOM.btnCheck.addEventListener('click', check);
  try {
    await loadCatalog();
    DOM.result.innerHTML = '';
    addExercise();
  } catch (e) {
    DOM.result.innerHTML = '<p class="error">Could not load exercises: ' + escapeHtml(e.message) + '</p>';
    addExercise();
  }
})();
