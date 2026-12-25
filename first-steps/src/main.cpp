// first-steps: a tiny story about human evolution in variable gravity.
// Dependency-free C++17: software 3D renderer + articulated low-poly humans
// + simple gravity physics. Renders PNG filmstrips into output/.

#include <cmath>
#include <cstdio>
#include <string>
#include <sys/stat.h>
#include <vector>
#include "character.hpp"
#include "render.hpp"

struct Actor {
    Humanoid model;
    std::string name;
    float x = 0.f, y = 0.f, z = 0.f;
    float vx = 0.f, vy = 0.f;
    float phase = 0.f;
    float jumpTimer = 0.f;
    bool grounded = true;
    Pose pose;
};

struct Scene {
    std::string title;
    std::string narration;
    float gravity; // m/s^2
    float jumpSpeed;
    float walkSpeed;
    bool withAncestor, withModern;
    Color skyTop, skyHorizon, ground;
};

static const float EARTH_G = 9.81f;

static std::vector<Scene> makeScenes() {
    return {
        {"Scene 1 - Earth, 1.00 g",
         "Four million years ago, our ancestors learned to walk upright on Earth.\n"
         "One step. Then another. Ava, a modern human, shows how it is done.",
         EARTH_G, 3.2f, 0.7f, false, true,
         {0.25f, 0.45f, 0.75f}, {0.75f, 0.85f, 0.95f}, {0.35f, 0.50f, 0.25f}},
        {"Scene 2 - Moon, 0.16 g",
         "Om the ancestor meets the Moon. With six times less weight,\n"
         "the same legs would launch him clean over an obstacle.",
         1.62f, 3.2f, 0.6f, true, false,
         {0.01f, 0.01f, 0.04f}, {0.10f, 0.10f, 0.16f}, {0.55f, 0.55f, 0.58f}},
        {"Scene 3 - Mars, 0.38 g",
         "On Mars, between Earth and Moon, every jump is a compromise.\n"
         "Om and Ava compare their arcs, separated by deep time.",
         3.71f, 3.2f, 0.6f, true, true,
         {0.45f, 0.25f, 0.15f}, {0.85f, 0.65f, 0.45f}, {0.60f, 0.30f, 0.18f}},
        {"Scene 4 - Jupiter, 2.50 g",
         "On Jupiter, even standing would be a challenge.\n"
         "Heavy worlds hold us down. Every step is a negotiation.",
         24.5f, 3.2f, 0.4f, true, true,
         {0.35f, 0.20f, 0.10f}, {0.80f, 0.55f, 0.30f}, {0.45f, 0.32f, 0.20f}},
        {"Scene 5 - Earth again, 1.00 g",
         "The body adapts. The world does not wait.\n"
         "Om and Ava walk on together. The story continues.",
         EARTH_G, 3.2f, 0.7f, true, true,
         {0.25f, 0.45f, 0.75f}, {0.75f, 0.85f, 0.95f}, {0.35f, 0.50f, 0.25f}},
    };
}

static void updateActor(Actor& a, const Scene& sc, float dt) {
    a.vy -= sc.gravity * dt;
    a.y += a.vy * dt;
    a.x += a.vx * dt;
    if (a.y <= 0.f) {
        a.y = 0.f;
        if (a.vy < -1.f)
            a.vy = -a.vy * 0.30f; // small bounce
        else {
            a.vy = 0.f;
            a.grounded = true;
        }
    } else {
        a.grounded = false;
    }

    a.jumpTimer -= dt;
    if (a.grounded && a.jumpTimer <= 0.f && sc.jumpSpeed > 0.f) {
        a.vy = sc.jumpSpeed;
        a.grounded = false;
        a.jumpTimer = 1.4f;
    }

    if (!a.grounded) {
        a.pose.legL = 0.45f;
        a.pose.legR = -0.15f;
        a.pose.armL = 2.4f;
        a.pose.armR = 2.4f;
        a.pose.bob = 0.f;
    } else if (std::fabs(a.vx) > 0.01f) {
        a.phase += dt * std::fabs(a.vx) * 7.f;
        float swing = 0.55f * std::sin(a.phase);
        a.pose.legL = swing;
        a.pose.legR = -swing;
        a.pose.armL = -swing * 0.8f;
        a.pose.armR = swing * 0.8f;
        a.pose.bob = 0.03f * std::fabs(std::sin(a.phase));
    } else {
        a.pose = Pose{};
    }
}

int main() {
    mkdir("output", 0755);
    const int W = 480, H = 270, FPS = 30, SECONDS = 4, SAVES = 6;
    Framebuffer fb(W, H);
    Vec3 light = normalize({0.4f, 0.8f, -0.6f});

    Humanoid modern = makeHumanoid({0.85f, 0.65f, 0.48f}, {0.20f, 0.40f, 0.80f}, {0.25f, 0.25f, 0.30f}, 1.0f);
    Humanoid ancestor = makeHumanoid({0.55f, 0.38f, 0.25f}, {0.62f, 0.50f, 0.32f}, {0.26f, 0.20f, 0.14f}, 0.85f);

    int sceneIdx = 0;
    for (const Scene& sc : makeScenes()) {
        ++sceneIdx;
        std::printf("== %s ==\n%s\n\n", sc.title.c_str(), sc.narration.c_str());

        std::vector<Actor> actors;
        if (sc.withModern) {
            Actor a;
            a.model = modern;
            a.name = "Ava";
            a.x = sc.withAncestor ? -1.8f : -1.2f;
            a.z = 0.f;
            a.vx = sc.walkSpeed;
            actors.push_back(a);
        }
        if (sc.withAncestor) {
            Actor a;
            a.model = ancestor;
            a.name = "Om";
            a.x = sc.withModern ? -0.6f : -1.2f;
            a.z = sc.withModern ? 1.2f : 0.f;
            a.vx = sc.walkSpeed;
            actors.push_back(a);
        }

        float maxH = sc.jumpSpeed * sc.jumpSpeed / (2.f * sc.gravity);
        Vec3 target{0.6f, 0.9f + maxH * 0.35f, 0.4f};
        float dist = 4.0f + maxH * 1.2f;
        Camera cam{normalize({0.35f, 0.22f, -1.f}) * dist + target, target, 50.f};

        Mesh ground;
        addQuad(ground, {-30.f, 0.f, -30.f}, {30.f, 0.f, -30.f}, {30.f, 0.f, 30.f}, {-30.f, 0.f, 30.f},
                sc.ground);

        for (int step = 0; step < FPS * SECONDS; ++step) {
            float dt = 1.f / FPS;
            for (Actor& a : actors) updateActor(a, sc, dt);

            if (step % (FPS * SECONDS / SAVES) == 0) {
                Mesh frame = ground;
                for (const Actor& a : actors)
                    addHumanoid(frame, a.model, a.pose, {a.x, a.y + a.pose.bob, a.z}, a.vx < 0.f);
                renderFrame(fb, frame, cam, sc.skyTop, sc.skyHorizon, light);
                char path[128];
                std::snprintf(path, sizeof(path), "output/scene%d_f%d.png", sceneIdx, step / (FPS * SECONDS / SAVES));
                savePNG(path, W, H, fb.rgb);
            }
        }
        std::printf("[rendered %d frames | jump apex ~%.2f m | gravity %.2f m/s^2]\n\n", SAVES,
                    sc.jumpSpeed * sc.jumpSpeed / (2.f * sc.gravity), sc.gravity);
    }
    std::printf("Done. Filmstrips written to output/ (%d x %d PNG).\n", W, H);
    return 0;
}
