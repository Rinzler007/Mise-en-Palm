import { Check } from "lucide-react";
export default function ResearchTrial({
  onRecord,
}: {
  onRecord: (details: Record<string, unknown>) => void;
}) {
  return (
    <form
      className="trial-form"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        onRecord({
          expected: d.get("expected"),
          observed: d.get("observed"),
          lighting: d.get("lighting"),
          distanceCm: Number(d.get("distance")),
          sleeves: d.get("sleeves"),
          hands: d.get("hands"),
          noise: d.get("noise"),
          ...(d.get("latency")
            ? { observedLatencyMs: Number(d.get("latency")) }
            : {}),
          notes: d.get("notes"),
        });
      }}
    >
      <h3>Record a structured recognition trial</h3>
      <p className="muted-text small">
        After testing a gesture, record what you intended and what happened.
        This is a manual observation; command hold times are logged separately
        during cooking.
      </p>
      <div className="trial-grid">
        <label>
          Intended gesture
          <select name="expected">
            <option>Open palm (next)</option>
            <option>Closed fist (previous)</option>
            <option>Thumbs up (timer)</option>
            <option>No command (ordinary movement)</option>
          </select>
        </label>
        <label>
          Observed response
          <select name="observed">
            <option>Correct command</option>
            <option>No activation</option>
            <option>Wrong command</option>
            <option>Unintended activation</option>
          </select>
        </label>
        <label>
          Lighting
          <select name="lighting">
            <option>Normal</option>
            <option>Dim</option>
            <option>Bright / backlit</option>
          </select>
        </label>
        <label>
          Camera distance (cm)
          <input
            name="distance"
            type="number"
            min="10"
            max="500"
            defaultValue="60"
            required
          />
        </label>
        <label>
          Sleeves
          <select name="sleeves">
            <option>Short / bare arm</option>
            <option>Long sleeves</option>
          </select>
        </label>
        <label>
          Hand condition
          <select name="hands">
            <option>Clean / dry</option>
            <option>Wet</option>
            <option>Flour / food coating</option>
            <option>Holding a utensil</option>
          </select>
        </label>
        <label>
          Background noise
          <select name="noise">
            <option>Quiet</option>
            <option>Extractor fan</option>
            <option>Music / conversation</option>
            <option>Other kitchen noise</option>
          </select>
        </label>
        <label>
          Measured response latency (ms, optional)
          <input
            name="latency"
            type="number"
            min="0"
            max="60000"
            placeholder="Leave blank if not measured"
          />
        </label>
        <label>
          Trial notes
          <textarea
            name="notes"
            rows={2}
            placeholder="Anything else you observed"
          />
        </label>
      </div>
      <button className="btn secondary" type="submit">
        <Check size={16} /> Record trial
      </button>
    </form>
  );
}
