package com.yusd.circleicons;

import java.util.Arrays;

/** Visible bounds, adaptive background and geometric scale for a 256 px ARGB tile. */
final class LauncherPlan {
    static final int SIZE = 256;
    final int left, top, width, height, base;
    final boolean plate;
    final PlateColor fit;
    final float widthFraction, heightFraction;

    /** The original rectangle is retained while the pixels become the foreground layer. */
    static LauncherPlan prepare(int[] pixels) {
        Artwork art = new Artwork(pixels, SIZE);
        return art.empty() ? null : new LauncherPlan(pixels, art);
    }

    private LauncherPlan(int[] pixels, Artwork art) {
        left = art.left;
        top = art.top;
        int right = art.right, bottom = art.bottom;
        width = right - left;
        height = bottom - top;
        float side = Math.max(width, height);
        float centerX = (left + right) / 2f, centerY = (top + bottom) / 2f;
        plate = art.plate && Math.min(width, height) >= .60f * side;
        fit = plate ? PlateColor.fit(pixels, art) : null;
        base = fit != null ? fit.color(width / 2, height / 2)
                : plate ? perimeterColor(pixels, centerX, centerY, side)
                : art.light ? 0xff253344 : 0xffffffff;
        if (plate) erasePlateBackground(pixels, base, fit);

        float radiusSquared = 0;
        for (int y = top; y < bottom; y++) {
            for (int x = left; x < right; x++) {
                if ((pixels[y * SIZE + x] >>> 24) > Artwork.VISIBLE) {
                    float dx = (x + .5f - centerX) / side;
                    float dy = (y + .5f - centerY) / side;
                    radiusSquared = Math.max(radiusSquared, dx * dx + dy * dy);
                }
            }
        }
        // Fit the mark to a round viewport, including off-centre extremities.
        float scale = radiusSquared == 0 ? 0 : Math.min(.92f, .96f / (2f * (float) Math.sqrt(radiusSquared)));
        widthFraction = scale * width / side;
        heightFraction = scale * height / side;
    }

    boolean gradient() {
        return fit != null && fit.gradient();
    }

    /** Sample the extended background beyond the visible mask as Android does. */
    int[] ramp(int n, float extra) {
        int[] ramp = new int[n * n];
        float step = (1f + 2f * extra) / n;
        for (int row = 0; row < n; row++) {
            int y = Math.round(((row + .5f) * step - extra) * height);
            for (int col = 0; col < n; col++) {
                int x = Math.round(((col + .5f) * step - extra) * width);
                ramp[row * n + col] = fit.color(x, y);
            }
        }
        return ramp;
    }

    private static void erasePlateBackground(int[] pixels, int base, PlateColor fit) {
        // Remove only matching colour connected to the outside. Enclosed artwork stays intact.
        boolean[] visited = new boolean[pixels.length];
        int[] queue = new int[pixels.length];
        int tail = 0;
        for (int i = 0; i < pixels.length; i++) {
            int x = i % SIZE, y = i / SIZE;
            if (x == 0 || x == SIZE - 1 || y == 0 || y == SIZE - 1) {
                queue[tail++] = i;
                visited[i] = true;
            }
        }
        for (int head = 0; head < tail; head++) {
            int i = queue[head], color = pixels[i];
            int x = i % SIZE, y = i / SIZE;
            int background = fit == null ? base : fit.color(x - fit.art.left, y - fit.art.top);
            int red = (color >>> 16 & 255) - (background >>> 16 & 255);
            int green = (color >>> 8 & 255) - (background >>> 8 & 255);
            int blue = (color & 255) - (background & 255);
            int threshold = fit == null ? 6400 : 576;
            if ((color >>> 24) > 24 && red * red + green * green + blue * blue > threshold) continue;
            pixels[i] = 0;
            if (x > 0 && !visited[i - 1]) { visited[i - 1] = true; queue[tail++] = i - 1; }
            if (x < SIZE - 1 && !visited[i + 1]) { visited[i + 1] = true; queue[tail++] = i + 1; }
            if (y > 0 && !visited[i - SIZE]) { visited[i - SIZE] = true; queue[tail++] = i - SIZE; }
            if (y < SIZE - 1 && !visited[i + SIZE]) { visited[i + SIZE] = true; queue[tail++] = i + SIZE; }
        }
    }

    private static int perimeterColor(int[] pixels, float cx, float cy, float side) {
        // Quantise the 48 directions before walking them. A half-pixel sample must
        // land on the same side of the boundary with JVM floats and JS numbers.
        final int shift = 20, unit = 1 << shift;
        int centerX = (int) (cx * unit) + unit / 2;
        int centerY = (int) (cy * unit) + unit / 2;
        int[] reds = new int[48], greens = new int[48], blues = new int[48];
        int count = 0;
        for (int ray = 0; ray < 48; ray++) {
            double angle = ray * Math.PI * 2 / 48;
            int dx = (int) Math.round(Math.cos(angle) * unit);
            int dy = (int) Math.round(Math.sin(angle) * unit);
            for (int distance = (int) side; distance >= 0; distance--) {
                int x = (centerX + dx * distance) >> shift;
                int y = (centerY + dy * distance) >> shift;
                if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) continue;
                int color = pixels[y * SIZE + x];
                if ((color >>> 24) <= 240) continue;
                int inset = Math.max(0, distance - 3);
                int insideX = (centerX + dx * inset) >> shift;
                int insideY = (centerY + dy * inset) >> shift;
                color = pixels[insideY * SIZE + insideX];
                reds[count] = (color >>> 16 & 255);
                greens[count] = (color >>> 8 & 255);
                blues[count] = (color & 255);
                count++;
                break;
            }
        }
        Arrays.sort(reds, 0, count);
        Arrays.sort(greens, 0, count);
        Arrays.sort(blues, 0, count);
        return 0xff000000 | (reds[count / 2] << 16) | (greens[count / 2] << 8) | blues[count / 2];
    }
}
