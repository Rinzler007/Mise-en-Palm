import { useState } from "react";
import type { Recipe } from "../types";
export default function RecipePhotos({ recipe }: { recipe: Recipe }) {
  const photos = recipe.photos?.length ? recipe.photos : [recipe.image];
  const [chosen, setChosen] = useState(0);
  return (
    <div className="recipe-gallery">
      <img
        className="detail-image"
        src={photos[chosen] ?? photos[0]}
        alt={recipe.title}
      />
      {photos.length > 1 && (
        <div className="recipe-photo-thumbnails" aria-label="Recipe photos">
          {photos.map((photo, index) => (
            <button
              type="button"
              key={photo}
              aria-label={`Show photo ${index + 1}`}
              aria-pressed={chosen === index}
              onClick={() => setChosen(index)}
            >
              <img src={photo} alt="" />
            </button>
          ))}
        </div>
      )}
      {recipe.photoCredits?.map((credit) => (
        <p className="photo-credit" key={credit.source}>
          Representative photo by {credit.author}.{" "}
          <a href={credit.source} target="_blank" rel="noopener noreferrer">
            Source
          </a>{" "}
          ·{" "}
          <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">
            {credit.license}
          </a>
        </p>
      ))}
    </div>
  );
}
