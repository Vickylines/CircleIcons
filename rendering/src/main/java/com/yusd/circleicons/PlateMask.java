package com.yusd.circleicons;

import static com.yusd.circleicons.PlateColor.SCALE;
import java.util.Arrays;

/** Converts the distance to the fitted plate colour into foreground coverage. */
final class PlateMask {
    enum Result { KEEP, MASK, MONOCHROME }
    private static final int NOISE = 12;

    /** Scratch pixels may be overwritten. The source bitmap stays pristine for the fallback. */
    static Result extract(int[] pixels, int width) {
        Artwork art = new Artwork(pixels, width);
        if (!art.plate) return Result.KEEP;
        int w = art.right - art.left, h = art.bottom - art.top;
        if (Math.min(w, h) < 8) return Result.KEEP;
        PlateColor fit = PlateColor.fit(pixels, art);
        if (fit == null) return Result.MONOCHROME;
        int[] base = fit.base, stepX = fit.stepX, stepY = fit.stepY;
        int[] histogram = new int[256];
        int count = 0;
        for (int row = 0; row < h; row++) {
            int blue = base[0] + row * stepY[0], green = base[1] + row * stepY[1], red = base[2] + row * stepY[2];
            int index = (art.top + row) * width + art.left;
            for (int col = 0; col < w; col++, index++) {
                int color = pixels[index], alpha = color >>> 24;
                int distance = Math.max(Math.abs((color & 255) - blue / SCALE),
                        Math.max(Math.abs((color >>> 8 & 255) - green / SCALE),
                                 Math.abs((color >>> 16 & 255) - red / SCALE)));
                blue += stepX[0];
                green += stepX[1];
                red += stepX[2];
                int signal = alpha > Artwork.VISIBLE ? Math.min(255, distance) * alpha / 255 : 0;
                pixels[index] = signal;
                if (signal > NOISE) {
                    histogram[signal]++;
                    count++;
                }
            }
        }

        if (count < Math.max(4, w * h / 512)) return Result.KEEP;
        if (count > w * h * .60f) return Result.MONOCHROME;
        // A few outlier pixels should not make the entire mark translucent.
        int peak = 255, tail = count / 5;
        while (peak > NOISE && (tail -= histogram[peak]) >= 0) peak--;
        if (peak < 32) return Result.KEEP;
        int full = (peak - NOISE) * 3 / 4;
        // Clear padding, including fully transparent pixels with stray colour channels.
        int previous = 0;
        for (int row = art.top; row < art.bottom; row++) {
            int start = row * width + art.left, end = start + w;
            Arrays.fill(pixels, previous, start, 0);
            for (int i = start; i < end; i++) {
                int signal = pixels[i] - NOISE;
                int alpha = Math.min(255, signal * 255 / full);
                pixels[i] = signal <= 0 ? 0 : (alpha << 24) | 0xffffff;
            }
            previous = end;
        }
        Arrays.fill(pixels, previous, pixels.length, 0);
        return Result.MASK;
    }
}
