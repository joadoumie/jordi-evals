import { mean } from '../../lib/scores';

// Fictional pairs and grades shared by the method figures only.
export const examples = [
  { model: 'a', harness: 1, grades: [8, 6, 9] },
  { model: 'b', harness: 1, grades: [9, 9, 8] },
  { model: 'a', harness: 2, grades: [6, 8, 5] },
].map(({ model, harness, grades }, i) => ({
  pair: `model ${model} × harness ${harness}`,
  output: i + 1,
  grades,
  score: mean(grades)!,
}));
