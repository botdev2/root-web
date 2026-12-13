import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "../public/wallpapers");
mkdirSync(out, { recursive: true });

function svg(body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
${body}
</svg>
`;
}

const scenes = {
  "mood-noir": svg(`
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#1A1A1C"/>
        <stop offset="1" stop-color="#050506"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    ${Array.from({ length: 14 }, (_, i) => `<rect x="${40 + i * 112}" y="0" width="28" height="900" fill="#000" opacity="0.55"/>`).join("")}
    ${Array.from({ length: 40 }, (_, i) => `<line x1="${(i * 97) % 1600}" y1="0" x2="${((i * 97) % 1600) - 40}" y2="900" stroke="#9A9A9A" stroke-width="1" opacity="0.22"/>`).join("")}
    <ellipse cx="1180" cy="620" rx="220" ry="70" fill="#C8C8C8" opacity="0.08"/>
  `),
  "mood-stocking": svg(`
    <rect width="1600" height="900" fill="#0E2418"/>
    <g opacity="0.9">
      ${Array.from({ length: 8 }, (_, i) => {
        const x = 80 + i * 200;
        return `<g transform="translate(${x} 40)">
          <rect x="10" y="0" width="70" height="18" rx="4" fill="#F2C14E"/>
          <path d="M18 18 h54 v150 c0 28 -22 48 -48 48 h-8 c-22 0 -36 16 -36 36 v28 h92 v-28 c0 -10 8 -18 18 -18 h8 c40 0 70 -32 70 -72 V18z" fill="${i % 2 ? "#C4232A" : "#1F7A45"}"/>
          <rect x="18" y="48" width="54" height="16" fill="#F4F7F2" opacity="0.85"/>
        </g>`;
      }).join("")}
    </g>
    ${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 137) % 1600}" cy="${(i * 89) % 900}" r="${1 + (i % 3)}" fill="#fff" opacity="0.55"/>`).join("")}
    <rect y="760" width="1600" height="140" fill="#07140E"/>
  `),
  "mood-pulp": svg(`
    <rect width="1600" height="900" fill="#E7D3A1"/>
    <circle cx="1180" cy="220" r="160" fill="#E23B2F"/>
    <path d="M0 620 C400 520 700 760 1600 560 L1600 900 L0 900 Z" fill="#1A120C"/>
    <g fill="#1A120C" opacity="0.18">
      ${Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 53) % 1600}" cy="${200 + (i % 5) * 18}" r="2"/>`).join("")}
    </g>
    <rect x="80" y="120" width="420" height="16" fill="#1A120C"/>
    <rect x="80" y="156" width="280" height="10" fill="#1A120C" opacity="0.7"/>
  `),
  "mood-abyss": svg(`
    <defs>
      <radialGradient id="g" cx="50%" cy="80%" r="70%">
        <stop offset="0" stop-color="#0A3A44"/>
        <stop offset="1" stop-color="#02060C"/>
      </radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    ${Array.from({ length: 18 }, (_, i) => `<ellipse cx="${120 + (i * 90) % 1500}" cy="${500 + (i % 4) * 70}" rx="${40 + (i % 5) * 18}" ry="8" fill="#3DFFE0" opacity="${0.08 + (i % 4) * 0.04}"/>`).join("")}
    <path d="M200 900 C260 640 300 700 340 900" stroke="#3DFFE0" stroke-width="3" fill="none" opacity="0.5"/>
    <path d="M900 900 C980 520 1040 680 1100 900" stroke="#7AF0FF" stroke-width="2" fill="none" opacity="0.35"/>
  `),
  "mood-blossom": svg(`
    <rect width="1600" height="900" fill="#140810"/>
    <path d="M0 700 Q400 560 800 680 T1600 620 L1600 900 L0 900 Z" fill="#0A0408"/>
    ${Array.from({ length: 46 }, (_, i) => {
      const x = (i * 173) % 1600;
      const y = (i * 97) % 780;
      return `<g transform="translate(${x} ${y})"><circle r="10" fill="#F2A0C0" opacity="0.75"/><circle cx="6" cy="-4" r="7" fill="#F8C8D8" opacity="0.55"/></g>`;
    }).join("")}
  `),
  "mood-vapor": svg(`
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2A0848"/>
        <stop offset="0.45" stop-color="#FF4FD8"/>
        <stop offset="1" stop-color="#120818"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    <circle cx="1100" cy="260" r="90" fill="#FFE27A" opacity="0.9"/>
    ${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="${520 + i * 28}" x2="1600" y2="${480 + i * 28}" stroke="#3DFFE8" stroke-width="1" opacity="0.35"/>`).join("")}
    <polygon points="200,900 360,560 520,900" fill="#1A0830"/>
    <polygon points="480,900 700,480 920,900" fill="#12061F"/>
    <polygon points="860,900 1100,420 1340,900" fill="#1A0830"/>
  `),
  "mood-brass": svg(`
    <rect width="1600" height="900" fill="#120E0A"/>
    ${Array.from({ length: 6 }, (_, i) => `<circle cx="${260 + i * 220}" cy="430" r="${70 + (i % 3) * 16}" fill="none" stroke="#C9842A" stroke-width="10" opacity="0.75"/>`).join("")}
    ${Array.from({ length: 6 }, (_, i) => `<circle cx="${260 + i * 220}" cy="430" r="16" fill="#E8C27A"/>`).join("")}
    <rect y="760" width="1600" height="140" fill="#0A0806"/>
    <rect x="0" y="780" width="1600" height="8" fill="#C9842A" opacity="0.6"/>
  `),
  "mood-glacier": svg(`
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#F4FBFF"/>
        <stop offset="1" stop-color="#C5DCE8"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    <polygon points="0,900 280,380 520,900" fill="#E7F3F8"/>
    <polygon points="360,900 760,240 1120,900" fill="#D5E7F0"/>
    <polygon points="900,900 1280,320 1600,900" fill="#EEF6FA"/>
    <polygon points="620,420 760,240 900,420" fill="#F7FBFD"/>
    <path d="M0 640 C300 600 500 700 800 640 C1100 580 1300 700 1600 620" fill="none" stroke="#7EB0C8" stroke-width="3" opacity="0.6"/>
  `),
  "mood-firefly": svg(`
    <rect width="1600" height="900" fill="#06110A"/>
    <path d="M0 520 C200 420 260 700 420 560 C620 380 700 760 980 500 C1200 320 1400 640 1600 480 L1600 900 L0 900 Z" fill="#0C2414"/>
    <path d="M0 680 C300 600 600 780 900 660 C1200 540 1400 760 1600 700 L1600 900 L0 900 Z" fill="#07180E"/>
    ${Array.from({ length: 50 }, (_, i) => `<circle cx="${(i * 149) % 1600}" cy="${80 + ((i * 67) % 520)}" r="${1.5 + (i % 3)}" fill="#D6F26A" opacity="${0.45 + (i % 5) * 0.1}"/>`).join("")}
  `),
  "mood-lantern": svg(`
    <rect width="1600" height="900" fill="#140806"/>
    ${Array.from({ length: 7 }, (_, i) => {
      const x = 140 + i * 210;
      const y = 80 + (i % 3) * 40;
      return `<g transform="translate(${x} ${y})">
        <line y2="40" stroke="#E8C27A" stroke-width="2"/>
        <ellipse cx="0" cy="90" rx="36" ry="48" fill="#FF6A2A" opacity="0.9"/>
        <ellipse cx="0" cy="90" rx="18" ry="28" fill="#FFD2A0" opacity="0.7"/>
      </g>`;
    }).join("")}
    <rect y="760" width="1600" height="140" fill="#0A0403"/>
  `),
  "mood-chalk": svg(`
    <rect width="1600" height="900" fill="#1A2A22"/>
    <rect x="80" y="70" width="1440" height="760" fill="none" stroke="#E8E4C8" stroke-width="3" opacity="0.35"/>
    <circle cx="420" cy="360" r="120" fill="none" stroke="#E8E4C8" stroke-width="3" opacity="0.7"/>
    <path d="M700 520 L860 220 L1020 520" fill="none" stroke="#E8E4C8" stroke-width="3" opacity="0.65"/>
    <path d="M1100 480 C1200 300 1360 300 1420 480" fill="none" stroke="#E8E4C8" stroke-width="3" opacity="0.5"/>
    ${Array.from({ length: 80 }, (_, i) => `<circle cx="${(i * 113) % 1600}" cy="${(i * 71) % 900}" r="1" fill="#F4F0D8" opacity="0.35"/>`).join("")}
  `),
  "mood-blood-moon": svg(`
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3A1020"/>
        <stop offset="1" stop-color="#0A0406"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    <circle cx="1120" cy="260" r="130" fill="#C43A4A"/>
    <circle cx="1160" cy="230" r="130" fill="#3A1020" opacity="0.35"/>
    <path d="M0 640 L220 480 L420 620 L680 400 L980 600 L1240 460 L1600 620 L1600 900 L0 900 Z" fill="#12060A"/>
  `),
  "mood-radio": svg(`
    <rect width="1600" height="900" fill="#070C18"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect x="${60 + i * 154}" y="160" width="90" height="${280 + (i % 4) * 80}" fill="#10182C" stroke="#F0B429" stroke-width="2" opacity="0.8"/>`).join("")}
    <circle cx="800" cy="700" r="180" fill="none" stroke="#F0B429" stroke-width="2" opacity="0.45"/>
    <circle cx="800" cy="700" r="4" fill="#F0B429"/>
    <line x1="800" y1="700" x2="900" y2="620" stroke="#F0B429" stroke-width="3"/>
  `),
  "mood-candy": svg(`
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#F8D5EA"/>
        <stop offset="0.5" stop-color="#F7E8F8"/>
        <stop offset="1" stop-color="#D7EEF8"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    <circle cx="300" cy="240" r="160" fill="#F4A0C8" opacity="0.55"/>
    <circle cx="1200" cy="300" r="200" fill="#9AD4F0" opacity="0.5"/>
    <circle cx="800" cy="640" r="240" fill="#F8C8A0" opacity="0.35"/>
  `),
  "mood-ink-wash": svg(`
    <rect width="1600" height="900" fill="#E7E4DC"/>
    <path d="M0 700 C300 520 480 820 760 640 C1040 460 1200 760 1600 560 L1600 900 L0 900 Z" fill="#1A1C1E" opacity="0.85"/>
    <path d="M180 640 C260 420 300 500 340 680" fill="#2A2C2E" opacity="0.7"/>
    <circle cx="1180" cy="180" r="70" fill="none" stroke="#2A2C2E" stroke-width="2" opacity="0.4"/>
  `),
  "mood-felt": svg(`
    <rect width="1600" height="900" fill="#0E2218"/>
    <ellipse cx="800" cy="470" rx="520" ry="280" fill="#143222"/>
    <ellipse cx="800" cy="470" rx="360" ry="190" fill="none" stroke="#D4B45A" stroke-width="8"/>
    <circle cx="800" cy="470" r="46" fill="#D4B45A"/>
    <rect x="80" y="80" width="16" height="740" fill="#D4B45A" opacity="0.5"/>
    <rect x="1504" y="80" width="16" height="740" fill="#D4B45A" opacity="0.5"/>
  `),
  "mood-haboob": svg(`
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#C47A3A"/>
        <stop offset="0.4" stop-color="#8A4E28"/>
        <stop offset="1" stop-color="#2A1C12"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#g)"/>
    <path d="M0 300 C400 180 700 420 1100 260 C1300 180 1500 320 1600 240 L1600 900 L0 900 Z" fill="#3A2416" opacity="0.65"/>
    <path d="M0 480 C500 360 800 620 1600 420 L1600 900 L0 900 Z" fill="#24160E" opacity="0.8"/>
  `),
  "mood-alley": svg(`
    <rect width="1600" height="900" fill="#070910"/>
    <rect x="0" y="0" width="420" height="900" fill="#10131C"/>
    <rect x="1180" y="0" width="420" height="900" fill="#10131C"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${40 + (i % 4) * 90}" y="${40 + Math.floor(i / 4) * 80}" width="50" height="28" fill="${i % 2 ? "#FF3D8A" : "#2EE0D0"}" opacity="0.8"/>`).join("")}
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${1220 + (i % 4) * 90}" y="${60 + Math.floor(i / 4) * 90}" width="50" height="28" fill="${i % 2 ? "#2EE0D0" : "#FF3D8A"}" opacity="0.75"/>`).join("")}
    <rect y="700" width="1600" height="200" fill="#0C1018"/>
    <rect y="700" width="1600" height="8" fill="#2EE0D0" opacity="0.35"/>
    <rect y="720" width="1600" height="6" fill="#FF3D8A" opacity="0.28"/>
  `),
  "mood-stained-glass": svg(`
    <rect width="1600" height="900" fill="#0C1020"/>
    ${[
      ["400,40 760,40 900,420 260,420", "#C04060"],
      ["760,40 1200,40 1340,420 900,420", "#2A6A9A"],
      ["260,420 900,420 760,860 120,860", "#2A8A6A"],
      ["900,420 1340,420 1480,860 760,860", "#E8C84A"],
      ["120,860 760,860 640,900 200,900", "#6A3A8A"],
    ].map(([points, fill]) => `<polygon points="${points}" fill="${fill}" opacity="0.82" stroke="#F4F0E8" stroke-width="6"/>`).join("")}
  `),
  "mood-snow-globe": svg(`
    <defs>
      <radialGradient id="g" cx="50%" cy="45%" r="55%">
        <stop offset="0" stop-color="#F7FBFD"/>
        <stop offset="1" stop-color="#C5D6E0"/>
      </radialGradient>
    </defs>
    <rect width="1600" height="900" fill="#9BB0BC"/>
    <ellipse cx="800" cy="470" rx="520" ry="340" fill="url(#g)" stroke="#E8F2F6" stroke-width="10"/>
    <path d="M420 620 C560 500 700 660 860 560 C980 480 1100 640 1180 600" fill="none" stroke="#2A6A48" stroke-width="16" stroke-linecap="round"/>
    <circle cx="700" cy="540" r="10" fill="#C23A3A"/>
    <circle cx="860" cy="500" r="8" fill="#C23A3A"/>
    <circle cx="1000" cy="560" r="9" fill="#C23A3A"/>
    ${Array.from({ length: 40 }, (_, i) => `<circle cx="${340 + ((i * 47) % 920)}" cy="${180 + ((i * 29) % 520)}" r="${1 + (i % 2)}" fill="#fff" opacity="0.8"/>`).join("")}
  `),
};

for (const [id, body] of Object.entries(scenes)) {
  writeFileSync(join(out, `${id}.svg`), body);
}
console.log(`wrote ${Object.keys(scenes).length} wallpapers`);
