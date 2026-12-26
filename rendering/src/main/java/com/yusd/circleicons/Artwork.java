package com.yusd.circleicons;

/** Visible rectangle (exclusive right and bottom) and colour statistics for an ARGB raster. */
final class Artwork {
    static final int VISIBLE = 24, OPAQUE = 240;
    final int width;
    final int left, top, right, bottom;
    final boolean plate;
    final boolean light;

    Artwork(int[] pixels, int stride) {
        width = stride;
        int l = stride, r = 0, t = pixels.length / stride, b = 0, solid = 0;
        long brightness = 0, weight = 0;
        int reference = 0;
        boolean varied = false;
        for (int y = 0, i = 0; i < pixels.length; y++) {
            for (int x = 0; x < stride; x++, i++) {
                int color = pixels[i], alpha = color >>> 24;
                if (alpha <= VISIBLE) continue;
                l = Math.min(l, x);
                r = Math.max(r, x + 1);
                t = Math.min(t, y);
                b = y + 1;
                if (alpha > OPAQUE) {
                    if (solid++ == 0) reference = color;
                    if (!varied) {
                        varied = Math.abs((reference & 255) - (color & 255)) > 12
                                || Math.abs((reference >>> 8 & 255) - (color >>> 8 & 255)) > 12
                                || Math.abs((reference >>> 16 & 255) - (color >>> 16 & 255)) > 12;
                    }
                }
                // Alpha-weighted luma. Ignore the RGB of fully transparent padding.
                brightness += alpha * (54 * (color >>> 16 & 255) + 183 * (color >>> 8 & 255) + 19 * (color & 255));
                weight += alpha;
            }
        }
        left = l;
        right = r;
        top = t;
        bottom = b;
        // Even a dense shape (such as a white cloud) can already be an alpha glyph.
        plate = (varied || solid >= .94f * pixels.length) && solid >= .70f * (r - l) * (b - t);
        light = brightness > weight * 256 * 160;
    }

    boolean empty() {
        return right == 0;
    }
}
