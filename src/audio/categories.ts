// Colour of each sound-library category in the Library sidebar. Kept free of React so the
// instrument catalogue test can check every preset category has one without loading the UI.
export const CATEGORY_HUE: Record<string, string> = {
  Keys: '#34d399',
  Synth: '#60a5fa',
  Bass: '#f472b6',
  'Pads & Strings': '#a78bfa',
  Guitars: '#fb923c',
  'Brass & Winds': '#f87171',
  Drums: '#fbbf24',
  Imported: '#e879f9',
  Plugins: '#22d3ee',
};
