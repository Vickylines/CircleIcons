package com.yusd.circleicons;

import java.util.Arrays;

/** Inspection points for highlighted regions and individual changed pixels. */
final class GlyphRegions {
    private GlyphRegions() {}

    /** Every changed alpha, greatest change first. Ties follow reading order. */
    static int[] changes(byte[] original, byte[] candidate) {
        int count = 0;
        for (int i = 0; i < original.length; i++) if (original[i] != candidate[i]) count++;
        int[] order = new int[count];
        int n = 0;
        for (int i = 0; i < original.length; i++) {
            int delta = Math.abs((original[i] & 255) - (candidate[i] & 255));
            if (delta > 0) order[n++] = (255 - delta) * original.length + i;
        }
        Arrays.sort(order);
        for (int i = 0; i < count; i++) order[i] %= original.length;
        return order;
    }

    static int[] locate(byte[] flags, byte[] original, byte[] candidate) {
        int side = (int) Math.sqrt(flags.length);
        byte[] remaining = highlights(flags, original, candidate, side);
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
            points[count++] = focus(queue, length, sumX, sumY, flags, original, candidate, side);
        }
        return Arrays.copyOf(points, count);
    }

    // A repair may separate two merged strokes by changing the one pixel
    // just outside a projected stroke. Include only its immediate boundary.
    private static byte[] highlights(byte[] flags, byte[] original, byte[] candidate, int side) {
        byte[] result = flags.clone();
        for (int i = 0; i < flags.length; i++) {
            if (flags[i] != 0 || ((original[i] & 255) >= 128) == ((candidate[i] & 255) >= 128)) continue;
            int x = i % side, y = i / side;
            for (int row = Math.max(0, y - 1); row <= Math.min(side - 1, y + 1); row++) {
                for (int col = Math.max(0, x - 1); col <= Math.min(side - 1, x + 1); col++) {
                    result[i] |= flags[row * side + col];
                }
            }
        }
        return result;
    }

    // Prefer a flagged crossing, then a boundary crossing. Break ties by absolute
    // alpha change, proximity to the region centre and finally reading order.
    private static int focus(int[] cells, int n, int sumX, int sumY,
                             byte[] flags, byte[] raw, byte[] tuned, int side) {
        int selected = -1, best = -1;
        long nearest = Long.MAX_VALUE;
        for (int j = 0; j < n; j++) {
            int i = cells[j], a = raw[i] & 255, b = tuned[i] & 255;
            int score = Math.abs(a - b);
            if ((a >= 128) != (b >= 128)) score += flags[i] == 0 ? 256 : 512;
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
