# Curator's Gallery: Museum Tycoon 🏛️

An interactive 2D museum curation and visitor management game. Step into the shoes of a prestigious museum director: design exhibition spaces, acquire historical masterworks, manage crowd logistics around patrols, and achieve a 5-star institutional reputation.

---

## 🎨 Game Overview

In **Curator's Gallery**, players arrange art, antiquities, and prehistoric fossils inside a grand 2D museum featuring classical marble archways, parquet wood floors, and warm ambient gallery lighting. Visitors enter through the turnstiles with distinct interests (Art Lovers, Historians, Dino Kids, Tourists, and VIP Critics). Your goal is to keep corridors clear, create thematic harmony in specialized wings, and maintain peak visitor satisfaction.

---

## 🕹️ Controls Guide

| Action | Primary Key | Alternate Input |
| :--- | :--- | :--- |
| **Move Curator** | `W`, `A`, `S`, `D` | `Arrow Keys` (↑, ←, ↓, →) |
| **Open Acquisition Catalog** | `B` | `Tab` or HUD Button |
| **Rotate Selected Exhibit** | `R` | UI Rotate Button |
| **Confirm & Install Exhibit** | `Space` / `Enter` | Left-Click on highlighted tile |
| **Cancel Placement** | `Escape` | Right-Click / Cancel Button |
| **Relocate / Sell Exhibit** | `Shift` + Click | Right-Click on placed exhibit |
| **Toggle Floor Grid Overlay** | `G` | HUD Grid Button |
| **Toggle Ambient Audio** | `M` | HUD Speaker Button |
| **Fast Forward (1x / 2x)** | HUD Speed Button | HUD Speed Toggle |
| **Pause Exhibition** | `Escape` | HUD Pause Button |

---

## 🏛️ The Three Museum Wings & Synergies

1. **North Gallery (Fine Arts)**
   - Dedicated to master paintings hung along the wall rail.
   - Exhibits: *Mona Lisa*, *The Starry Night*, *The Scream*, *Girl with a Pearl Earring*, *The Great Wave*.
   - **Synergy Bonus**: +20% Harmony when hung on the northern picture rail.

2. **West Wing (Paleontology & Natural History)**
   - Devoted to prehistoric earth history, fossils, and predatory specimens.
   - Exhibits: *T-Rex Fossil Skull (2x2)*, *Ancient Mosquito Amber*, *Woolly Mammoth Curved Tusk*, *Paradoxides Trilobite*.
   - **Synergy Bonus**: +20% Harmony when installed in the West Wing.

3. **East Wing (Antiquities & Ancient Relics)**
   - Housing archaeological treasures from Egypt, Greece, and Imperial dynasties.
   - Exhibits: *Golden Pharaoh Sarcophagus*, *The Rosetta Stone*, *Ming Cobalt Porcelain Vase*, *Black-Figure Amphora*.
   - **Synergy Bonus**: +20% Harmony when installed in the East Wing.

4. **Grand Central Rotunda & Fountain**
   - Central marble rotunda centered around an ornamental Italian water fountain.
   - Perfect placement for grand free-standing classical sculptures (*The Thinker*, *Venus de Milo*, *Winged Victory*).

---

## 👥 Visitor Personas & AI System

- **Art Aficionado (Beret & Scarf)**: Drawn to fine art canvases and sculptures. Spends longer contemplating brushwork and sfumato.
- **History Enthusiast (Tweed Coat)**: Fascinates over ancient hieroglyphs, imperial pottery, and sarcophagi.
- **Prehistory Enthusiast / Dino Kid**: Drawn to massive fossil jaws and amber specimens; gets bored by plain furniture.
- **Casual Tourist (Camera)**: Wanders through the gallery, taking flash photographs 📸 of masterworks.
- **VIP Art Critic (Gold Star ⭐)**: High-profile reviewer who rigorously grades exhibit spacing, room breathability, and thematic harmony. Grants massive ticket and prestige boosts.

### 💖 Visitor Stamina & Benches
Visitors slowly tire as they walk across the parquet halls. Placing **Gallery Oak Benches** provides seating where visitors rest, recharge stamina, and restore satisfaction with relaxing tea and heart emotes.

---

## 📈 Satisfaction & Scoring Engine

Gallery rating is calculated across five core pillars:
- **Corridor Accessibility**: Clear pathways from the foyer to all exhibition rooms (evaluated via live A* grid connectivity).
- **Breathing Room**: At least 1-2 tiles of spacing between exhibits to avoid crowded bottlenecks.
- **Thematic Wing Harmony**: Placing exhibits in their matching genre wings.
- **Category Variety**: Displaying a balanced array of paintings, relics, fossils, and sculptures.
- **Amenities**: Comfortable seating and audio kiosks for tired visitors.

---

## 🚀 Game Levels

- **Level 1: Museum Training**: Relaxed pace, introductory mission guiding curators through movement, hanging paintings, sculpture plinths, and visitor hospitality.
- **Level 2: The Grand Exhibition**: High-capacity public exhibition with countdown timer, 15+ visitor attendance goal, and moving obstacles (Floor Wax Janitor & Security Guard Patrol).
- **Curator Freeplay (Sandbox)**: Unlimited funds, infinite time, and all 20+ masterworks unlocked for unrestricted museum architecture.

---

## 🛠️ Architecture & Tech Stack

- **Framework**: React 19 + TypeScript + Vite
- **Styling**: Tailwind CSS v4 with custom museum typography (`Cinzel` and `Plus Jakarta Sans`)
- **Rendering**: Custom high-performance HTML5 Canvas 2D engine with double-buffered requestAnimationFrame loop
- **Pathfinding**: Live A* grid pathfinder with connectivity validation
- **Audio**: Web Audio API procedural synthesis (zero audio mp3 asset loading dependencies)
- **Icons**: Lucide React

---

## 💻 Local Development & Testing

```bash
# Install dependencies
npm install --legacy-peer-deps

# Start local development server
npm run dev

# Typecheck the codebase
npm run lint

# Run unit tests
npm test

# Build for production
npm run build
```
