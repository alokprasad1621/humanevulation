#pragma once
#include <vector>
#include "linalg.hpp"

struct Triangle {
    Vec3 a, b, c;
    Color color;
};

struct Mesh {
    std::vector<Triangle> tris;
};

inline void addTri(Mesh& m, Vec3 a, Vec3 b, Vec3 c, Color color) {
    m.tris.push_back({a, b, c, color});
}

inline void addQuad(Mesh& m, Vec3 a, Vec3 b, Vec3 c, Vec3 d, Color color) {
    addTri(m, a, b, c, color);
    addTri(m, a, c, d, color);
}

// Axis-aligned box, 12 triangles. Winding is consistent but the renderer
// draws both faces, so winding only matters for shading (which uses |dot|).
inline void addBox(Mesh& m, Vec3 center, Vec3 half, Color color) {
    Vec3 p[8];
    int i = 0;
    for (int dx = -1; dx <= 1; dx += 2)
        for (int dy = -1; dy <= 1; dy += 2)
            for (int dz = -1; dz <= 1; dz += 2)
                p[i++] = {center.x + dx * half.x, center.y + dy * half.y, center.z + dz * half.z};
    addQuad(m, p[0], p[1], p[3], p[2], color); // x-
    addQuad(m, p[4], p[6], p[7], p[5], color); // x+
    addQuad(m, p[0], p[4], p[5], p[1], color); // y-
    addQuad(m, p[2], p[3], p[7], p[6], color); // y+
    addQuad(m, p[0], p[2], p[6], p[4], color); // z-
    addQuad(m, p[1], p[5], p[7], p[3], color); // z+
}
