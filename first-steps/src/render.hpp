#pragma once
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>
#include "mesh.hpp"

struct Camera {
    Vec3 pos, target;
    float fovDeg = 50.f;
};

// ---------- Minimal PNG writer (RGB8, zlib stored blocks, no dependencies) ----------

inline uint32_t crc32Update(uint32_t crc, const uint8_t* data, size_t n) {
    while (n--) {
        crc ^= *data++;
        for (int k = 0; k < 8; ++k)
            crc = (crc >> 1) ^ (0xEDB88320u & (uint32_t)-(int)(crc & 1));
    }
    return crc;
}

inline uint32_t adler32(const std::vector<uint8_t>& d) {
    uint32_t a = 1, b = 0;
    for (uint8_t byte : d) {
        a = (a + byte) % 65521u;
        b = (b + a) % 65521u;
    }
    return (b << 16) | a;
}

inline void appendBE32(std::vector<uint8_t>& out, uint32_t v) {
    out.push_back((v >> 24) & 0xff);
    out.push_back((v >> 16) & 0xff);
    out.push_back((v >> 8) & 0xff);
    out.push_back(v & 0xff);
}

inline void addPNGChunk(std::vector<uint8_t>& png, const char type[4], const std::vector<uint8_t>& data) {
    appendBE32(png, (uint32_t)data.size());
    size_t crcStart = png.size();
    for (int i = 0; i < 4; ++i) png.push_back((uint8_t)type[i]);
    png.insert(png.end(), data.begin(), data.end());
    uint32_t crc = crc32Update(0xFFFFFFFFu, png.data() + crcStart, png.size() - crcStart) ^ 0xFFFFFFFFu;
    appendBE32(png, crc);
}

inline bool savePNG(const std::string& path, int w, int h, const std::vector<uint8_t>& rgb) {
    std::vector<uint8_t> raw;
    raw.reserve(((size_t)w * 3 + 1) * h);
    for (int y = 0; y < h; ++y) {
        raw.push_back(0); // filter: none
        const uint8_t* row = rgb.data() + (size_t)y * w * 3;
        raw.insert(raw.end(), row, row + (size_t)w * 3);
    }
    std::vector<uint8_t> z;
    z.push_back(0x78); // zlib header: deflate, 32K window, fastest
    z.push_back(0x01);
    size_t pos = 0;
    do {
        size_t remaining = raw.size() - pos;
        uint16_t len = (uint16_t)std::min(remaining, (size_t)65535);
        bool final = (pos + len == raw.size());
        z.push_back(final ? 1 : 0); // stored block
        z.push_back(len & 0xff);
        z.push_back(len >> 8);
        uint16_t nlen = (uint16_t)~len;
        z.push_back(nlen & 0xff);
        z.push_back(nlen >> 8);
        z.insert(z.end(), raw.begin() + pos, raw.begin() + pos + len);
        pos += len;
    } while (pos < raw.size());
    appendBE32(z, adler32(raw));

    std::vector<uint8_t> png = {0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};
    std::vector<uint8_t> ihdr;
    appendBE32(ihdr, (uint32_t)w);
    appendBE32(ihdr, (uint32_t)h);
    ihdr.insert(ihdr.end(), {8, 2, 0, 0, 0}); // 8-bit RGB
    addPNGChunk(png, "IHDR", ihdr);
    addPNGChunk(png, "IDAT", z);
    addPNGChunk(png, "IEND", {});

    FILE* f = std::fopen(path.c_str(), "wb");
    if (!f) return false;
    bool ok = std::fwrite(png.data(), 1, png.size(), f) == png.size();
    std::fclose(f);
    return ok;
}

// ---------- Software renderer ----------

struct Framebuffer {
    int w, h;
    std::vector<uint8_t> rgb;
    std::vector<float> invz; // perspective depth: larger = closer

    Framebuffer(int w_, int h_) : w(w_), h(h_), rgb((size_t)w * h * 3), invz((size_t)w * h) {}

    void clearSky(Color top, Color horizon) {
        for (int y = 0; y < h; ++y) {
            float t = h > 1 ? (float)y / (h - 1) : 0.f;
            Color c{top.r + (horizon.r - top.r) * t, top.g + (horizon.g - top.g) * t,
                    top.b + (horizon.b - top.b) * t};
            uint8_t r = (uint8_t)std::min(255.f, std::max(0.f, c.r * 255.f));
            uint8_t g = (uint8_t)std::min(255.f, std::max(0.f, c.g * 255.f));
            uint8_t b = (uint8_t)std::min(255.f, std::max(0.f, c.b * 255.f));
            for (int x = 0; x < w; ++x) {
                size_t idx = ((size_t)y * w + x) * 3;
                rgb[idx] = r;
                rgb[idx + 1] = g;
                rgb[idx + 2] = b;
            }
        }
        std::fill(invz.begin(), invz.end(), 0.f);
    }

    void drawTriangle(Vec3 a, Vec3 b, Vec3 c, Color color, const Camera& cam, Vec3 light) {
        Vec3 f = normalize(cam.target - cam.pos);
        Vec3 r = normalize(cross(f, Vec3{0.f, 1.f, 0.f}));
        Vec3 u = cross(r, f);
        float focal = (h * 0.5f) / std::tan(cam.fovDeg * 0.5f * PI / 180.f);
        const float NEAR = 0.2f;

        Vec3 nrm = normalize(cross(b - a, c - a));
        float diff = std::fabs(dot(nrm, light));
        Color shaded = color * (0.35f + 0.65f * diff);
        uint8_t cr = (uint8_t)std::min(255.f, shaded.r * 255.f);
        uint8_t cg = (uint8_t)std::min(255.f, shaded.g * 255.f);
        uint8_t cb = (uint8_t)std::min(255.f, shaded.b * 255.f);

        // View space, then clip the triangle against the near plane
        // (Sutherland-Hodgman on one plane; yields up to 4 vertices).
        struct V { float x, y, z; };
        auto toView = [&](Vec3 p) {
            Vec3 d = p - cam.pos;
            return V{dot(d, r), dot(d, u), dot(d, f)};
        };
        V in[3] = {toView(a), toView(b), toView(c)};
        V poly[8];
        int count = 0;
        for (int i = 0; i < 3; ++i) {
            V cur = in[i], prev = in[(i + 2) % 3];
            bool curIn = cur.z >= NEAR, prevIn = prev.z >= NEAR;
            if (curIn != prevIn) {
                float t = (NEAR - prev.z) / (cur.z - prev.z);
                poly[count++] = {prev.x + (cur.x - prev.x) * t, prev.y + (cur.y - prev.y) * t, NEAR};
            }
            if (curIn) poly[count++] = cur;
        }
        if (count < 3) return;

        auto edge = [](float ax, float ay, float bx, float by, float px, float py) {
            return (px - ax) * (by - ay) - (py - ay) * (bx - ax);
        };
        for (int i = 1; i + 1 < count; ++i) {
            V v[3] = {poly[0], poly[i], poly[i + 1]};
            float sx[3], sy[3], iz[3];
            for (int k = 0; k < 3; ++k) {
                sx[k] = w * 0.5f + v[k].x * focal / v[k].z;
                sy[k] = h * 0.5f - v[k].y * focal / v[k].z;
                iz[k] = 1.f / v[k].z;
            }
            float area = edge(sx[0], sy[0], sx[1], sy[1], sx[2], sy[2]);
            if (std::fabs(area) < 1e-6f) continue;
            bool positive = area > 0.f;

            int minX = std::max(0, (int)std::floor(std::min(sx[0], std::min(sx[1], sx[2]))));
            int maxX = std::min(w - 1, (int)std::ceil(std::max(sx[0], std::max(sx[1], sx[2]))));
            int minY = std::max(0, (int)std::floor(std::min(sy[0], std::min(sy[1], sy[2]))));
            int maxY = std::min(h - 1, (int)std::ceil(std::max(sy[0], std::max(sy[1], sy[2]))));

            for (int py = minY; py <= maxY; ++py) {
                for (int px = minX; px <= maxX; ++px) {
                    float cx = px + 0.5f, cy = py + 0.5f;
                    float w0 = edge(sx[1], sy[1], sx[2], sy[2], cx, cy);
                    float w1 = edge(sx[2], sy[2], sx[0], sy[0], cx, cy);
                    float w2 = edge(sx[0], sy[0], sx[1], sy[1], cx, cy);
                    if (positive ? (w0 < 0.f || w1 < 0.f || w2 < 0.f)
                                 : (w0 > 0.f || w1 > 0.f || w2 > 0.f))
                        continue;
                    float izp = (w0 * iz[0] + w1 * iz[1] + w2 * iz[2]) / area;
                    size_t idx = (size_t)py * w + px;
                    if (izp <= invz[idx]) continue;
                    invz[idx] = izp;
                    rgb[idx * 3] = cr;
                    rgb[idx * 3 + 1] = cg;
                    rgb[idx * 3 + 2] = cb;
                }
            }
        }
    }
};

inline void renderFrame(Framebuffer& fb, const Mesh& scene, const Camera& cam,
                        Color skyTop, Color skyHorizon, Vec3 light) {
    fb.clearSky(skyTop, skyHorizon);
    for (const Triangle& t : scene.tris)
        fb.drawTriangle(t.a, t.b, t.c, t.color, cam, light);
}
