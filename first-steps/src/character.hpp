#pragma once
#include <vector>
#include "mesh.hpp"

// Stylized low-poly humanoid built from 7 boxes (84 triangles).
// Local space: feet at y=0, facing +x. Limbs rotate around z at their pivots.

enum PartGroup { G_STATIC, G_ARM_L, G_ARM_R, G_LEG_L, G_LEG_R };

struct Part {
    Mesh mesh;
    Vec3 pivot;
    PartGroup group;
};

struct Humanoid {
    std::vector<Part> parts;
};

struct Pose {
    float legL = 0.f, legR = 0.f;   // leg swing angles (rad, + = forward)
    float armL = 0.f, armR = 0.f;   // arm swing angles
    float bob = 0.f;                // vertical body bob
};

inline Humanoid makeHumanoid(Color skin, Color shirt, Color pants, float scale) {
    Humanoid h;
    auto S = [scale](float v) { return v * scale; };

    Part torso;
    addBox(torso.mesh, {0.f, S(1.05f), 0.f}, {S(0.16f), S(0.28f), S(0.11f)}, shirt);
    torso.pivot = {0.f, 0.f, 0.f};
    torso.group = G_STATIC;
    h.parts.push_back(torso);

    Part head;
    addBox(head.mesh, {0.f, S(1.52f), 0.f}, {S(0.125f), S(0.125f), S(0.125f)}, skin);
    head.pivot = {0.f, 0.f, 0.f};
    head.group = G_STATIC;
    h.parts.push_back(head);

    for (int side = 0; side < 2; ++side) {
        float z = side == 0 ? 0.20f : -0.20f;
        Part arm;
        addBox(arm.mesh, {0.f, S(-0.24f), 0.f}, {S(0.055f), S(0.24f), S(0.055f)}, skin);
        arm.pivot = {0.f, S(1.28f), S(z)};
        arm.group = side == 0 ? G_ARM_L : G_ARM_R;
        h.parts.push_back(arm);
    }
    for (int side = 0; side < 2; ++side) {
        float z = side == 0 ? 0.09f : -0.09f;
        Part leg;
        addBox(leg.mesh, {0.f, S(-0.39f), 0.f}, {S(0.075f), S(0.39f), S(0.075f)}, pants);
        leg.pivot = {0.f, S(0.78f), S(z)};
        leg.group = side == 0 ? G_LEG_L : G_LEG_R;
        h.parts.push_back(leg);
    }
    return h;
}

inline void addHumanoid(Mesh& out, const Humanoid& h, const Pose& pose, Vec3 root, bool flip) {
    for (const Part& part : h.parts) {
        float ang = 0.f;
        switch (part.group) {
            case G_LEG_L: ang = pose.legL; break;
            case G_LEG_R: ang = pose.legR; break;
            case G_ARM_L: ang = pose.armL; break;
            case G_ARM_R: ang = pose.armR; break;
            case G_STATIC: break;
        }
        for (const Triangle& t : part.mesh.tris) {
            auto xf = [&](Vec3 p) {
                Vec3 q = rotZ(p, ang) + part.pivot;
                if (flip) q = rotY(q, PI);
                return q + root;
            };
            out.tris.push_back({xf(t.a), xf(t.b), xf(t.c), t.color});
        }
    }
}
