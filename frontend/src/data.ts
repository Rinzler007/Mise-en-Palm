import type { Recipe, Ingredient } from "./types";
import { asset } from "./lib";
const i = (amount: number, unit: string, name: string): Ingredient => ({
  amount,
  unit,
  name,
});
export const initialRecipes: Recipe[] = [
  {
    id: "lemon-pasta",
    title: "Creamy lemon & spinach pasta",
    description:
      "A little sunshine in a bowl. Silky lemon sauce, a handful of greens and just enough parmesan.",
    category: "Weeknight favorites",
    minutes: 25,
    servings: 2,
    image: asset("/media/samples/pasta.jpg"),
    color: "#efe6cd",
    favorite: true,
    ingredients: [
      i(200, "g", "linguine"),
      i(1, "", "lemon, zested and juiced"),
      i(100, "g", "baby spinach"),
      i(100, "ml", "heavy cream"),
      i(40, "g", "parmesan, grated"),
      i(1, "tbsp", "olive oil"),
      i(2, "cloves", "garlic, minced"),
    ],
    steps: [
      {
        text: "Bring a large pot of salted water to a boil. Add the linguine and cook until al dente, following the package timing.",
        minutes: 10,
      },
      {
        text: "Meanwhile, warm the olive oil in a wide pan over medium-low heat. Add the garlic and stir until fragrant.",
        minutes: 1,
      },
      {
        text: "Add the cream and lemon zest. Stir gently and let the sauce simmer until slightly thickened.",
        minutes: 3,
      },
      {
        text: "Reserve a cup of pasta water, then drain the linguine. Add it to the sauce with the spinach and a splash of pasta water.",
      },
      {
        text: "Toss until the spinach wilts. Stir in the parmesan and lemon juice, adding pasta water to loosen. Season to taste and serve.",
      },
    ],
  },
  {
    id: "avocado-toast",
    title: "The good morning toast",
    description:
      "Crisp sourdough, creamy avocado and a bright little kick of lemon. A slow morning essential.",
    category: "Slow mornings",
    minutes: 10,
    servings: 2,
    image: asset("/media/samples/toast.jpg"),
    color: "#dfe4cf",
    favorite: true,
    ingredients: [
      i(2, "slices", "sourdough"),
      i(1, "", "ripe avocado"),
      i(0.5, "", "lemon"),
      i(1, "tsp", "chili flakes"),
      i(1, "tbsp", "olive oil"),
    ],
    steps: [
      { text: "Toast the sourdough until golden and crisp.", minutes: 3 },
      {
        text: "Halve the avocado and scoop the flesh into a bowl. Mash with lemon juice and a pinch of salt.",
      },
      {
        text: "Spread the avocado generously onto the toast. Drizzle with olive oil and finish with chili flakes.",
      },
    ],
  },
  {
    id: "tomato-salad",
    title: "Summer on a plate",
    description:
      "Juicy tomatoes, fresh basil and creamy mozzarella. The best things need very little fuss.",
    category: "Fresh & green",
    minutes: 15,
    servings: 2,
    image: asset("/media/samples/salad.jpg"),
    color: "#f1d9cc",
    favorite: false,
    ingredients: [
      i(400, "g", "ripe tomatoes"),
      i(150, "g", "mozzarella"),
      i(15, "g", "fresh basil"),
      i(2, "tbsp", "extra virgin olive oil"),
      i(1, "tbsp", "balsamic vinegar"),
    ],
    steps: [
      {
        text: "Slice the tomatoes into uneven wedges and tear the mozzarella into bite-size pieces.",
      },
      { text: "Arrange on a serving plate with the fresh basil." },
      {
        text: "Drizzle with olive oil and balsamic vinegar. Season with salt and pepper and let stand before serving.",
        minutes: 5,
      },
    ],
  },
  {
    id: "pancakes",
    title: "Sunday kind of pancakes",
    description:
      "Fluffy, golden and made for a second helping. Top with berries and a generous drizzle of maple syrup.",
    category: "Slow mornings",
    minutes: 25,
    servings: 4,
    image: asset("/media/samples/pancakes.jpg"),
    color: "#ead9c7",
    favorite: false,
    ingredients: [
      i(200, "g", "all-purpose flour"),
      i(2, "tsp", "baking powder"),
      i(2, "tbsp", "sugar"),
      i(250, "ml", "milk"),
      i(1, "", "egg"),
      i(30, "g", "melted butter"),
      i(100, "g", "berries"),
    ],
    steps: [
      {
        text: "Whisk the flour, baking powder, sugar and a pinch of salt in a bowl.",
      },
      {
        text: "In another bowl, whisk the milk, egg and melted butter. Fold into the dry ingredients just until combined.",
      },
      {
        text: "Warm a non-stick pan over medium heat. Pour in small rounds of batter. Cook until bubbles appear, then flip and cook until golden.",
        minutes: 3,
      },
      {
        text: "Repeat with the remaining batter. Stack and serve warm with berries and maple syrup.",
      },
    ],
  },
  {
    id: "roast-bowl",
    title: "Roasted goodness bowl",
    description:
      "Colorful roasted vegetables, nutty grains and a lemony tahini dressing. Your lunch break, upgraded.",
    category: "Fresh & green",
    minutes: 40,
    servings: 2,
    image: asset("/media/samples/bowl.jpg"),
    color: "#e2d8c9",
    favorite: true,
    ingredients: [
      i(150, "g", "quinoa"),
      i(1, "", "sweet potato"),
      i(1, "", "zucchini"),
      i(200, "g", "chickpeas, drained"),
      i(2, "tbsp", "olive oil"),
      i(2, "tbsp", "tahini"),
      i(0.5, "", "lemon"),
    ],
    steps: [
      {
        text: "Heat the oven to 200°C / 400°F. Chop the sweet potato and zucchini into bite-size pieces.",
      },
      {
        text: "Toss the vegetables and chickpeas with olive oil, salt and pepper. Spread on a tray and roast until tender, turning halfway.",
        minutes: 25,
      },
      {
        text: "Rinse the quinoa and place in a saucepan with 300 ml water per 150 g quinoa. Bring to a boil, cover and simmer.",
        minutes: 15,
      },
      {
        text: "Whisk the tahini with lemon juice and a little water. Divide the quinoa and vegetables between bowls and drizzle with dressing.",
      },
    ],
  },
  {
    id: "tomato-soup",
    title: "Cozy roasted tomato soup",
    description:
      "A bowl of comfort, best shared with crusty bread. Roasting brings out every bit of sweetness.",
    category: "Weeknight favorites",
    minutes: 45,
    servings: 4,
    image: asset("/media/samples/soup.jpg"),
    color: "#ead2bd",
    favorite: false,
    ingredients: [
      i(1000, "g", "tomatoes"),
      i(1, "", "onion"),
      i(4, "cloves", "garlic"),
      i(2, "tbsp", "olive oil"),
      i(500, "ml", "vegetable stock"),
      i(10, "g", "basil"),
    ],
    steps: [
      {
        text: "Heat the oven to 200°C / 400°F. Halve the tomatoes, quarter the onion and place in a roasting dish with garlic.",
      },
      {
        text: "Drizzle with olive oil, season with salt and pepper and roast until soft and lightly charred.",
        minutes: 30,
      },
      {
        text: "Transfer the vegetables to a saucepan. Add the vegetable stock and simmer gently.",
        minutes: 10,
      },
      {
        text: "Remove from heat and blend with an immersion blender until smooth. Stir in torn basil, taste for seasoning and serve.",
      },
    ],
  },
];
export const categories = [
  "All recipes",
  "Weeknight favorites",
  "Slow mornings",
  "Fresh & green",
];
