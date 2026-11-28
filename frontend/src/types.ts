export type Ingredient = {
  amount: number;
  unit: string;
  name: string;
  quantityText?: string;
};
export type Step = { text: string; minutes?: number; section?: string };
export type Recipe = {
  id: string;
  title: string;
  description: string;
  category: string;
  minutes: number;
  servings: number;
  image: string;
  photos?: string[];
  photoCredits?: {
    author: string;
    source: string;
    license: string;
    licenseUrl: string;
  }[];
  color: string;
  ingredients: Ingredient[];
  steps: Step[];
  favorite: boolean;
};
export type InputSource = "touch" | "keyboard" | "voice" | "gesture";
export type Action =
  | "next"
  | "previous"
  | "timer"
  | "repeat"
  | "show_ingredients"
  | "hide_ingredients"
  | "scroll_down"
  | "scroll_up"
  | "scroll_top"
  | "scroll_bottom"
  | "pause_timer"
  | "resume_timer"
  | "cancel_timer"
  | "restart_timer"
  | "add_time"
  | "go_step"
  | "finish"
  | "confirm_finish"
  | "keep_cooking";
export type ResearchEvent = {
  id: string;
  time: string;
  session: string;
  type: string;
  recipeId?: string;
  step?: number;
  source?: InputSource;
  details?: Record<string, unknown>;
};
export type Settings = {
  featuredRecipeId?: string;
  dwell: number;
  cooldown: number;
  confidence: number;
  readSteps: boolean;
  logging: boolean;
};
export const defaultSettings: Settings = {
  dwell: 900,
  cooldown: 1200,
  confidence: 0.75,
  readSteps: false,
  logging: true,
};
