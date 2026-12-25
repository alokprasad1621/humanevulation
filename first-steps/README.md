# first-steps

A tiny C++17 short film about **human evolution in variable gravity** — built with a
dependency-free software 3D renderer, stylized low-poly human characters, and simple
gravity physics. No libraries, no GPU, no assets: the whole film is generated in code
and fits easily in a few MB of RAM.

## Story

Five short scenes, following **Om** (an ancestor) and **Ava** (a modern human):

1. **Earth, 1.00 g** — the first upright steps.
2. **Moon, 0.16 g** — Om's legs launch him clean over an obstacle.
3. **Mars, 0.38 g** — Om and Ava compare jump arcs across deep time.
4. **Jupiter, 2.50 g** — heavy worlds hold us down.
5. **Earth again** — the body adapts; the story continues.

Jump height emerges from the physics (`h = v² / 2g`); the camera reframes each scene
to fit the jump.

## Build & run

```sh
make          # builds ./first_steps with g++ -std=c++17 -O2
make run      # simulates the film and writes PNG filmstrips to output/
```

Each scene renders 6 frames at 480x270 into `output/scene<N>_f<M>.png`.

## Tech notes

- `src/render.hpp` — z-buffered triangle rasterizer (perspective-correct depth,
  flat shading with a directional light) and a minimal PNG writer (stored zlib
  blocks). No external dependencies.
- `src/character.hpp` — articulated humanoid from 7 boxes (84 triangles); limbs
  rotate around pivots for walk cycles and jump poses.
- `src/main.cpp` — the story script, per-scene gravity, jump/walk physics.
- Total memory: a few MB (framebuffers dominate); comfortably under 15 MB.
