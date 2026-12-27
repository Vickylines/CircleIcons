package com.yusd.circleicons;

import java.util.Arrays;

/** One inspection point for each eight-connected group of highlighted pixels. */
final class GlyphRegions {
    private GlyphRegions() {}

    static int[] locate(byte[] flags, byte[] original, byte[] candidate) {
        int side = (int) Math.sqrt(flags.length);
        byte[] remaining = flags.clone();
        int[] queue = new int[flags.length];
        int[] points = new int[flags.length];
        int count = 0;
        for (int start = 0; start < remaining.length; start++) {
            if (remaining[start] == 0) continue;
            remaining[start] = 0;
            queue[0] = start;
            int length = 1, sumX = 0, sumY = 0;
            for (int p = 0; p < length; p++) {
                int x = queue[p] % side, y = queue[p] / side;
                sumX += x;
                sumY += y;
                for (int row = Math.max(0, y - 1); row <= Math.min(side - 1, y + 1); row++) {
                    for (int col = Math.max(0, x - 1); col <= Math.min(side - 1, x + 1); col++) {
                        int i = row * side + col;
                        if (remaining[i] == 0) continue;
                        remaining[i] = 0;
                        queue[length++] = i;
                    }
                }
            }
            points[count++] = focus(queue, length, sumX, sumY, original, candidate, side);
        }
        return Arrays.copyOf(points, count);
    }

    // Start with a pixel that changes the silhouette. Break ties by absolute
    // alpha change, proximity to the region centre and finally reading order.
    private static int focus(int[] cells, int n, int sumX, int sumY, byte[] raw, byte[] tuned, int side) {
        int selected = -1, best = -1;
        long nearest = Long.MAX_VALUE;
        for (int j = 0; j < n; j++) {
            int i = cells[j], a = raw[i] & 255, b = tuned[i] & 255;
            int score = Math.abs(a - b) + ((a >= 128) != (b >= 128) ? 256 : 0);
            long dx = (i % side) * n - sumX, dy = (i / side) * n - sumY;
            long distance = dx * dx + dy * dy;
            if (score > best || (score == best && (distance < nearest || (distance == nearest && i < selected)))) {
                selected = i;
                best = score;
                nearest = distance;
            }
        }
        return selected;
    }
}
