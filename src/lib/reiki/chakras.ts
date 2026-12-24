/** The seven centres, with what this platform maps onto each. */
export type Chakra = {
  n: number;
  name: string;
  sanskrit: string;
  seat: string;
  colour: string;
  element: string;
  planet: string;
  theme: string;
  affirmation: string;
  balanced: string;
  blocked: string;
};

export const CHAKRAS: Chakra[] = [
  { n: 1, name: "Root", sanskrit: "Muladhara", seat: "base of the spine", colour: "#e0392b", element: "Earth", planet: "Saturn", theme: "safety, body, belonging", affirmation: "I am here, and I am held.", balanced: "Grounded, steady, at home in the body.", blocked: "Fear, scarcity, restlessness, a body that will not settle." },
  { n: 2, name: "Sacral", sanskrit: "Svadhisthana", seat: "below the navel", colour: "#f27d26", element: "Water", planet: "Moon", theme: "feeling, pleasure, creativity", affirmation: "I feel, and I let it move.", balanced: "Fluid, warm, creative, able to enjoy.", blocked: "Numbness or flood; guilt around pleasure; creative drought." },
  { n: 3, name: "Solar plexus", sanskrit: "Manipura", seat: "upper belly", colour: "#f2c12e", element: "Fire", planet: "Mars and the Sun", theme: "will, power, digestion", affirmation: "I act, and I can.", balanced: "Confident, decisive, warm-tempered.", blocked: "Shame, control, anger turned in; a knot in the stomach." },
  { n: 4, name: "Heart", sanskrit: "Anahata", seat: "centre of the chest", colour: "#4caf50", element: "Air", planet: "Venus", theme: "love, grief, compassion", affirmation: "I give, and I receive.", balanced: "Open, generous, able to forgive and be forgiven.", blocked: "Grief held, walls up, giving without receiving." },
  { n: 5, name: "Throat", sanskrit: "Vishuddha", seat: "throat", colour: "#2d9cdb", element: "Ether", planet: "Mercury", theme: "voice, truth, listening", affirmation: "I speak, and I am heard.", balanced: "Clear, honest, a good listener.", blocked: "Swallowed words, a tight jaw, saying what is expected." },
  { n: 6, name: "Third eye", sanskrit: "Ajna", seat: "between the brows", colour: "#5e4b8b", element: "Light", planet: "Jupiter and Neptune", theme: "insight, imagination, pattern", affirmation: "I see, and I trust what I see.", balanced: "Intuitive, clear-sighted, imaginative.", blocked: "Fog, overthinking, denial of what is plain." },
  { n: 7, name: "Crown", sanskrit: "Sahasrara", seat: "top of the head", colour: "#b69df5", element: "Thought", planet: "Uranus and Pluto", theme: "meaning, connection, the whole", affirmation: "I belong to something larger.", balanced: "Connected, at peace, unhurried.", blocked: "Cynicism, isolation, or the opposite: ungrounded flight." },
];
