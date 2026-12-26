package com.yusd.circleicons;

/** Fixed-point RGB plane fitted to four strips inside the bounds of the artwork. */
final class PlateColor {
    static final int SCALE = 1024;
    final int[] base = new int[3], stepX = new int[3], stepY = new int[3];
    final Artwork art;

    private PlateColor(Artwork art) {
        this.art = art;
    }

    static PlateColor fit(int[] pixels, Artwork art) {
        int width = art.width, w = art.right - art.left, h = art.bottom - art.top;
        if (Math.min(w, h) < 8) return null;
        int dx = w / 16, dy = h / 16;
        int x = art.left + w / 2, y = art.top + h / 2;
        int left = sample(pixels, y * width + art.left + dx, width, h);
        int right = sample(pixels, y * width + art.right - 1 - dx, width, h);
        int top = sample(pixels, (art.top + dy) * width + x, 1, w);
        int bottom = sample(pixels, (art.bottom - 1 - dy) * width + x, 1, w);
        if (left == 0 || right == 0 || top == 0 || bottom == 0) return null;

        PlateColor fit = new PlateColor(art);
        for (int i = 0; i < 3; i++) {
            int shift = i * 8;
            int l = left >>> shift & 255, r = right >>> shift & 255;
            int t = top >>> shift & 255, b = bottom >>> shift & 255;
            // A linear gradient predicts the same midpoint on both axes.
            if (Math.abs(l + r - t - b) > 48) return null;
            fit.stepX[i] = (r - l) * SCALE / (w - 1 - 2 * dx);
            fit.stepY[i] = (b - t) * SCALE / (h - 1 - 2 * dy);
            fit.base[i] = (l + r + t + b) * (SCALE / 4) + SCALE / 2
                    - ((w - 1) * fit.stepX[i] + (h - 1) * fit.stepY[i]) / 2;
        }
        return fit;
    }

    boolean gradient() {
        int w = art.right - art.left, h = art.bottom - art.top;
        for (int i = 0; i < 3; i++)
            if (Math.abs(stepX[i]) * w + Math.abs(stepY[i]) * h > 8 * SCALE) return true;
        return false;
    }

    /** Coordinates are relative to the visible bounds. */
    int color(int x, int y) {
        int result = 0xff000000;
        for (int i = 0; i < 3; i++) {
            int n = (base[i] + stepX[i] * x + stepY[i] * y) / SCALE;
            result |= Math.max(0, Math.min(255, n)) << (8 * i);
        }
        return result;
    }

    private static int sample(int[] pixels, int center, int step, int span) {
        int radius = span / 10;
        int red = 0, green = 0, blue = 0, n = 0;
        for (int i = -radius; i <= radius; i++) {
            int color = pixels[center + i * step];
            if ((color >>> 24) <= Artwork.OPAQUE) continue;
            red += color >>> 16 & 255;
            green += color >>> 8 & 255;
            blue += color & 255;
            n++;
        }
        if (n <= radius) return 0;
        return 0xff000000 | (red / n << 16) | (green / n << 8) | blue / n;
    }
}
