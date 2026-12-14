import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "../public/wallpapers");
mkdirSync(out, { recursive: true });

function gradient(stops) {
  const marks = stops
    .map((color, index) => {
      const offset = stops.length === 1 ? "0" : (index / (stops.length - 1)).toFixed(3);
      return `      <stop offset="${offset}" stop-color="${color}"/>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
${marks}
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#g)"/>
</svg>
`;
}

const scenes = {
  "mood-noir": ["#0A0A0C", "#4A4A50", "#C8C8C8"],
  "mood-stocking": ["#0E2418", "#1F7A45", "#E23B3B"],
  "mood-pulp": ["#E7D3A1", "#C47A28", "#E23B2F"],
  "mood-abyss": ["#041018", "#0A3A44", "#3DFFE0"],
  "mood-blossom": ["#140810", "#6A2848", "#F2A0C0"],
  "mood-vapor": ["#140820", "#FF4FD8", "#3DFFE8"],
  "mood-brass": ["#120E0A", "#6A3E16", "#C9842A"],
  "mood-glacier": ["#E7F2F6", "#8EC0D4", "#2A7A9A"],
  "mood-firefly": ["#07140C", "#1A4A28", "#C6E05A"],
  "mood-lantern": ["#140806", "#8A2E12", "#FF6A2A"],
  "mood-chalk": ["#1A2A22", "#3A5A48", "#E8E4C8"],
  "mood-blood-moon": ["#1A080C", "#6A1824", "#C43A4A"],
  "mood-radio": ["#070C18", "#1A2848", "#F0B429"],
  "mood-candy": ["#F7E8F2", "#E06AA0", "#7EB8D4"],
  "mood-ink-wash": ["#E7E4DC", "#8A8880", "#3A3C3E"],
  "mood-felt": ["#0C1A12", "#1F6A40", "#D4B45A"],
  "mood-haboob": ["#2A1C12", "#8A4E28", "#C47A3A"],
  "mood-alley": ["#070910", "#FF3D8A", "#2EE0D0"],
  "mood-stained-glass": ["#0C1020", "#E8C84A", "#2A8A6A"],
  "mood-snow-globe": ["#E8F0F4", "#2A6A48", "#C23A3A"],
};

for (const [id, stops] of Object.entries(scenes)) {
  writeFileSync(join(out, `${id}.svg`), gradient(stops));
}
console.log(`wrote ${Object.keys(scenes).length} gradients`);
