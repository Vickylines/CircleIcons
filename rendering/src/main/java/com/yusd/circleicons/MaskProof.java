package com.yusd.circleicons;

/**
 * At 4 px/dp, the foreground is 432 px wide. Check the central 66 dp circle
 * and, separately, the coverage of the chosen launcher on the same grid.
 * Integer alpha totals are in 1/255 pixel units.
 */
final class MaskProof {
    static final int SIDE = 432;
    static final int SAFE_DIAMETER = 264;
    static final int OUTSIDE = 1;
    static final int CLIPPED = 2;

    final int ink, outside, clipped;
    final int diameterSquared;

    MaskProof(byte[] foreground, byte[] aperture, byte[] flags) {
        if (foreground.length != SIDE * SIDE || aperture.length != foreground.length
                || flags.length != foreground.length)
            throw new IllegalArgumentException("Expected aligned 432 px layers");
        int volume = 0, exposed = 0, cut = 0, extent = 0;
        for (int i = 0; i < foreground.length; i++) {
            int a = foreground[i] & 255;
            flags[i] = 0;
            if (a == 0) continue;
            volume += a;
            int dx = 2 * (i % SIDE) + 1 - SIDE, dy = 2 * (i / SIDE) + 1 - SIDE;
            int d2 = dx * dx + dy * dy;
            extent = Math.max(d2, extent);
            if (d2 > SAFE_DIAMETER * SAFE_DIAMETER) {
                exposed += a;
                flags[i] |= OUTSIDE;
            }
            int lost = (a * (255 - (aperture[i] & 255)) + 127) / 255;
            if (lost > 0) {
                cut += lost;
                flags[i] |= CLIPPED;
            }
        }
        ink = volume;
        outside = exposed;
        clipped = cut;
        diameterSquared = extent;
    }
}
