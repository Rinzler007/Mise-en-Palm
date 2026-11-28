import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import { cropGeometry, type CropShape } from "../photoCrop";
export default function PhotoEditor({
  file,
  profile = false,
  onApply,
  onCancel,
}: {
  file: File;
  profile?: boolean;
  onApply: (file: File) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [rotation, setRotation] = useState(0);
  const [shape, setShape] = useState<CropShape>(
    profile ? "square" : "original",
  );
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 20 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP photo under 20 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    const picture = new Image();
    let live = true;
    picture.onload = () => {
      if (!live) return;
      if (
        Math.max(picture.naturalWidth, picture.naturalHeight) > 8192 ||
        picture.naturalWidth * picture.naturalHeight > 32000000
      )
        setError(
          "Choose a photo up to 8192 pixels per side and 32 megapixels.",
        );
      else setImage(picture);
    };
    picture.onerror = () => {
      if (live)
        setError("This photo could not be opened. Please choose another file.");
    };
    picture.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);
  function draw(canvas: HTMLCanvasElement, limit: number) {
    if (!image) return;
    const box = cropGeometry(
      image.naturalWidth,
      image.naturalHeight,
      rotation,
      shape,
      zoom,
      horizontal,
      vertical,
    );
    const rotated = document.createElement("canvas");
    rotated.width = box.rotatedWidth;
    rotated.height = box.rotatedHeight;
    const context = rotated.getContext("2d");
    if (!context)
      throw new Error("Photo editing is unavailable in this browser.");
    context.fillStyle = "white";
    context.fillRect(0, 0, rotated.width, rotated.height);
    context.translate(rotated.width / 2, rotated.height / 2);
    context.rotate((rotation * Math.PI) / 180);
    context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    const scale = Math.min(1, limit / Math.max(box.width, box.height));
    canvas.width = Math.max(1, Math.round(box.width * scale));
    canvas.height = Math.max(1, Math.round(box.height * scale));
    const output = canvas.getContext("2d");
    if (!output)
      throw new Error("Photo editing is unavailable in this browser.");
    output.imageSmoothingQuality = "high";
    output.drawImage(
      rotated,
      box.x,
      box.y,
      box.width,
      box.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }
  useEffect(() => {
    if (preview.current && image) {
      try {
        draw(preview.current, 700);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  }, [image, rotation, shape, zoom, horizontal, vertical]);
  async function apply() {
    if (!image || busy) return;
    setBusy(true);
    setError("");
    try {
      const canvas = document.createElement("canvas");
      draw(canvas, profile ? 512 : 2048);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (!blob || blob.size > 2 * 1024 * 1024)
        throw new Error("The edited photo is too large. Try a closer crop.");
      await onApply(
        new File([blob], "recipe-photo.jpg", { type: "image/jpeg" }),
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={profile ? "Adjust profile photo" : "Adjust recipe photo"}
      onClose={() => {
        if (!busy) onCancel();
      }}
      wide
    >
      <div className="photo-adjustment">
        <p>
          Rotate and frame the photo before saving it. Your original file stays
          unchanged.
        </p>
        {!image && !error && <p role="status">Opening photo…</p>}
        {image && (
          <div className="photo-adjustment-preview">
            <canvas
              ref={preview}
              aria-label="Preview of adjusted photo"
              role="img"
            />
          </div>
        )}
        <div className="photo-adjustment-controls">
          <button
            type="button"
            className="btn secondary"
            disabled={!image || busy}
            onClick={() => setRotation((r) => (r + 270) % 360)}
          >
            Rotate left
          </button>
          <button
            type="button"
            className="btn secondary"
            disabled={!image || busy}
            onClick={() => setRotation((r) => (r + 90) % 360)}
          >
            Rotate right
          </button>
          <button
            type="button"
            className="btn secondary"
            disabled={busy}
            onClick={() => {
              setRotation(0);
              setShape(profile ? "square" : "original");
              setZoom(1);
              setHorizontal(50);
              setVertical(50);
            }}
          >
            Reset
          </button>
        </div>
        <label>
          Crop shape
          <select
            value={shape}
            disabled={busy}
            onChange={(e) => setShape(e.target.value as CropShape)}
          >
            <option value="original">Original proportions</option>
            <option value="square">Square</option>
            <option value="landscape">Landscape (4:3)</option>
            <option value="portrait">Portrait (3:4)</option>
          </select>
        </label>
        <label>
          Zoom: {zoom.toFixed(1)}×
          <input
            type="range"
            min="1"
            max="3"
            step="0.1"
            value={zoom}
            disabled={busy}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <label>
          Horizontal position
          <input
            type="range"
            min="0"
            max="100"
            value={horizontal}
            disabled={busy}
            onChange={(e) => setHorizontal(Number(e.target.value))}
          />
        </label>
        <label>
          Vertical position
          <input
            type="range"
            min="0"
            max="100"
            value={vertical}
            disabled={busy}
            onChange={(e) => setVertical(Number(e.target.value))}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="photo-adjustment-controls">
          <button
            type="button"
            className="btn secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!image || busy}
            onClick={() => void apply()}
          >
            {busy ? "Saving photo…" : "Apply photo"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
