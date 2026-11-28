import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Recipe } from "../types";
import Modal from "./Modal";
import PhotoEditor from "./PhotoEditor";
import { uploadRecipePhoto } from "../api";
import { asset } from "../lib";

// Row keys belong to the form. Saved recipes contain quantities and steps only.
const ingredientRow = () => ({
  key: crypto.randomUUID(),
  amount: 1,
  quantityText: "",
  unit: "",
  name: "",
});
const stepRow = () => ({
  key: crypto.randomUUID(),
  text: "",
  section: "",
  minutes: undefined as number | undefined,
});
export default function RecipeEditor({
  recipe,
  onSave,
  onClose,
  imported = false,
}: {
  recipe?: Recipe;
  imported?: boolean;
  onSave: (r: Recipe) => void;
  onClose: () => void;
}) {
  const [ingredients, setIngredients] = useState(
    () =>
      recipe?.ingredients.map((i) => ({ ...i, key: crypto.randomUUID() })) ?? [
        ingredientRow(),
      ],
  );
  const [steps, setSteps] = useState(
    () =>
      recipe?.steps.map((s) => ({ ...s, key: crypto.randomUUID() })) ?? [
        stepRow(),
      ],
  );
  const [photos, setPhotos] = useState<string[]>(
    recipe?.photos?.length
      ? recipe.photos
      : recipe?.image
        ? [recipe.image]
        : [],
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([]);
  function addPhotos(files: FileList | null) {
    if (!files?.length || uploading) return;
    if (files.length + photos.length > 5) {
      setError("You can add up to 5 photos.");
      return;
    }
    setError("");
    dirty.current = true;
    setPendingPhotos(Array.from(files));
  }
  async function applyPhoto(file: File) {
    setUploading(true);
    try {
      const url = await uploadRecipePhoto(file);
      setPhotos((current) => [...current, url]);
      setPendingPhotos((current) => current.slice(1));
    } finally {
      setUploading(false);
    }
  }
  const errorRef = useRef<HTMLParagraphElement>(null);
  const dirty = useRef(false);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function requestClose() {
    if (uploading || pendingPhotos.length) return;
    if (
      !dirty.current ||
      window.confirm("Discard your unsaved recipe changes?")
    )
      onClose();
  }
  return (
    <Modal
      title={
        imported
          ? "Review imported recipe"
          : recipe
            ? "Edit your recipe"
            : "Add your recipe"
      }
      onClose={requestClose}
      wide
    >
      {pendingPhotos[0] && (
        <PhotoEditor
          key={pendingPhotos[0].name + pendingPhotos.length}
          file={pendingPhotos[0]}
          onApply={applyPhoto}
          onCancel={() => setPendingPhotos([])}
        />
      )}
      <form
        className="recipe-form"
        onChange={() => {
          dirty.current = true;
          if (error) setError("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (uploading || pendingPhotos.length) return;
          const data = new FormData(e.currentTarget);
          try {
            const title = String(data.get("title")).trim();
            if (!title) throw new Error("Please give your recipe a name.");
            const savedIngredients = ingredients.map((row) => ({
              amount: Number(data.get(`amount-${row.key}`)),
              unit: String(data.get(`unit-${row.key}`)).trim(),
              name: String(data.get(`name-${row.key}`)).trim(),
              quantityText: String(data.get(`text-${row.key}`) ?? "").trim(),
            }));
            const savedSteps = steps.map((row) => {
              const time = String(data.get(`time-${row.key}`)).trim();
              return {
                text: String(data.get(`step-${row.key}`)).trim(),
                ...(row.section ? { section: row.section } : {}),
                ...(time ? { minutes: Number(time) } : {}),
              };
            });
            if (
              savedIngredients.some(
                (i) => !i.name || !Number.isFinite(i.amount) || i.amount < 0,
              )
            )
              throw new Error("Check each ingredient name and quantity.");
            if (
              savedSteps.some(
                (s) =>
                  !s.text ||
                  (s.minutes !== undefined &&
                    (!Number.isFinite(s.minutes) || s.minutes <= 0)),
              )
            )
              throw new Error(
                "Give each step an instruction and use a timer longer than zero minutes.",
              );
            dirty.current = false;
            onSave({
              id: recipe?.id ?? crypto.randomUUID(),
              title,
              description: String(data.get("description")).trim(),
              category: String(data.get("category")),
              minutes: Number(data.get("minutes")),
              servings: Number(data.get("servings")),
              ingredients: savedIngredients,
              steps: savedSteps,
              image: photos[0] ?? asset("media/samples/bowl.jpg"),
              photos,
              photoCredits: recipe?.photoCredits ?? [],
              color: recipe?.color ?? "#e2d8c9",
              favorite: recipe?.favorite ?? false,
            });
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <fieldset className="recipe-photo-editor">
          <legend>Recipe photos</legend>
          <p>
            Add up to 5 photos. The first is the cover. Choose a JPG, PNG or
            WebP up to 20 MB, then adjust it before upload. Edited photos are
            saved under 2 MB.
          </p>
          <input
            aria-label="Add recipe photos"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={uploading || photos.length >= 5}
            onChange={(e) => {
              void addPhotos(e.target.files);
              e.target.value = "";
            }}
          />
          {uploading && <p role="status">Uploading photos…</p>}
          <div className="recipe-photo-list">
            {photos.map((photo, index) => (
              <div key={photo}>
                <img src={photo} alt={`Recipe photo ${index + 1}`} />
                {index > 0 && (
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={uploading}
                    onClick={() => {
                      dirty.current = true;
                      setPhotos([photo, ...photos.filter((p) => p !== photo)]);
                    }}
                  >
                    Make cover
                  </button>
                )}
                <button
                  type="button"
                  className="btn secondary"
                  disabled={uploading}
                  onClick={() => {
                    dirty.current = true;
                    setPhotos(photos.filter((p) => p !== photo));
                  }}
                >
                  Remove photo {index + 1}
                </button>
              </div>
            ))}
          </div>
        </fieldset>
        <label>
          Recipe name
          <input
            name="title"
            required
            maxLength={100}
            defaultValue={recipe?.title}
            placeholder="For example, lemon and spinach pasta"
          />
        </label>
        <label>
          A little about it
          <textarea
            name="description"
            rows={2}
            defaultValue={recipe?.description}
            placeholder="What makes this one special?"
          />
        </label>
        <div className="form-row">
          <label>
            Cooking time in minutes
            <input
              name="minutes"
              type="number"
              min="1"
              max="1440"
              required
              defaultValue={recipe?.minutes ?? 25}
            />
          </label>
          <label>
            Servings
            <input
              name="servings"
              type="number"
              min="1"
              max="100"
              required
              defaultValue={recipe?.servings ?? 2}
            />
          </label>
          <label>
            Collection
            <select
              name="category"
              defaultValue={recipe?.category ?? "Weeknight favorites"}
            >
              <option>Weeknight favorites</option>
              <option>Slow mornings</option>
              <option>Fresh & green</option>
            </select>
          </label>
        </div>
        <fieldset className="editor-section">
          <legend>Ingredients</legend>
          <p className="field-help">
            Add one ingredient per row. Leave the unit empty for whole items,
            for example, 1 lemon. A text quantity overrides the number and unit
            and stays unchanged when servings change.
          </p>
          <div className="editor-rows">
            {ingredients.map((row, index) => (
              <div className="ingredient-row" key={row.key}>
                <label>
                  Quantity
                  <input
                    aria-label={`Ingredient ${index + 1} quantity`}
                    name={`amount-${row.key}`}
                    type="number"
                    min="0"
                    max="1000000"
                    step="any"
                    required
                    defaultValue={row.amount}
                  />
                </label>
                <label>
                  Unit
                  <input
                    aria-label={`Ingredient ${index + 1} unit`}
                    name={`unit-${row.key}`}
                    maxLength={100}
                    defaultValue={row.unit}
                    placeholder="g, ml, tbsp"
                  />
                </label>
                <label>
                  Text quantity (optional)
                  <input
                    aria-label={`Ingredient ${index + 1} text quantity`}
                    name={`text-${row.key}`}
                    maxLength={100}
                    defaultValue={row.quantityText}
                    placeholder="For example, 1-2 tsp or to taste"
                  />
                </label>
                <label>
                  Ingredient
                  <input
                    aria-label={`Ingredient ${index + 1} name`}
                    name={`name-${row.key}`}
                    required
                    maxLength={500}
                    defaultValue={row.name}
                    placeholder="For example, spinach"
                  />
                </label>
                <button
                  type="button"
                  className="icon-btn row-remove"
                  aria-label={`Remove ingredient ${index + 1}`}
                  disabled={ingredients.length === 1}
                  onClick={() => {
                    dirty.current = true;
                    const remaining = ingredients.filter(
                      (r) => r.key !== row.key,
                    );
                    setIngredients(remaining);
                    const next =
                      remaining[Math.min(index, remaining.length - 1)];
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLInputElement>(
                          `[name="name-${next.key}"]`,
                        )
                        ?.focus(),
                    );
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              dirty.current = true;
              const row = ingredientRow();
              setIngredients((rows) => [...rows, row]);
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLInputElement>(`[name="name-${row.key}"]`)
                  ?.focus(),
              );
            }}
          >
            <Plus size={16} /> Add ingredient
          </button>
        </fieldset>
        <fieldset className="editor-section">
          <legend>Cooking steps</legend>
          <p className="field-help">
            Add one instruction per step. A timer is optional and its duration
            is in minutes.
          </p>
          <div className="editor-rows">
            {steps.map((row, index) => (
              <div className="editor-step-row" key={row.key}>
                <label>
                  Step {index + 1}
                  <textarea
                    aria-label={`Step ${index + 1} instruction`}
                    name={`step-${row.key}`}
                    required
                    rows={2}
                    maxLength={10000}
                    defaultValue={row.text}
                    placeholder="Describe what to do."
                  />
                </label>
                <label>
                  Timer in minutes
                  <input
                    aria-label={`Step ${index + 1} timer in minutes`}
                    name={`time-${row.key}`}
                    type="number"
                    min="0.01"
                    max="1440"
                    step="any"
                    defaultValue={row.minutes}
                    placeholder="Optional"
                  />
                </label>
                <button
                  type="button"
                  className="icon-btn row-remove"
                  aria-label={`Remove step ${index + 1}`}
                  disabled={steps.length === 1}
                  onClick={() => {
                    dirty.current = true;
                    const remaining = steps.filter((r) => r.key !== row.key);
                    setSteps(remaining);
                    const next =
                      remaining[Math.min(index, remaining.length - 1)];
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLTextAreaElement>(
                          `[name="step-${next.key}"]`,
                        )
                        ?.focus(),
                    );
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              dirty.current = true;
              const row = stepRow();
              setSteps((rows) => [...rows, row]);
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLTextAreaElement>(
                    `[name="step-${row.key}"]`,
                  )
                  ?.focus(),
              );
            }}
          >
            <Plus size={16} /> Add step
          </button>
        </fieldset>
        {error && (
          <p className="error" role="alert" tabIndex={-1} ref={errorRef}>
            {error}
          </p>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={requestClose}
          >
            Cancel
          </button>
          <button className="btn primary" type="submit">
            Save recipe
          </button>
        </div>
      </form>
    </Modal>
  );
}
