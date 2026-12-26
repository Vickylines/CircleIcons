package com.yusd.circleicons;

/**
 * Label an alpha silhouette with complementary connectivity. Diagonal strokes
 * touch, but two diagonally adjacent transparent pixels do not open a hole.
 * Label zero is reserved for the outside and sub-resolution specks.
 */
final class Silhouette {
    final int[] labels;
    final boolean[] ink;
    final int[] start;
    final int[] pixels;
    int parts;
    int holes;

    Silhouette(byte[] alpha, int side, int minimumArea) {
        labels = new int[alpha.length];
        ink = new boolean[alpha.length / minimumArea + 1];
        start = new int[ink.length + 1];
        pixels = new int[alpha.length];
        int end = 0;
        for (int i = 0; i < alpha.length; i++) {
            if (labels[i] != 0) continue;
            int label = parts + holes + 1;
            int first = end;
            boolean solid = (alpha[i] & 255) >= 128;
            boolean border = false;
            pixels[end++] = i;
            labels[i] = label;
            for (int j = first; j < end; j++) {
                int p = pixels[j];
                int x = p % side, y = p / side;
                if (x == 0 || y == 0 || x == side - 1 || y == side - 1) border = true;
                for (int dy = -1; dy <= 1; dy++) {
                    if (y + dy < 0 || y + dy >= side) continue;
                    for (int dx = -1; dx <= 1; dx++) {
                        if (x + dx < 0 || x + dx >= side) continue;
                        if (!solid && dx != 0 && dy != 0) continue;
                        int cell = p + dy * side + dx;
                        if (labels[cell] == 0 && ((alpha[cell] & 255) >= 128) == solid) {
                            pixels[end++] = cell;
                            labels[cell] = label;
                        }
                    }
                }
            }
            if ((!solid && border) || end - first < minimumArea) {
                while (end > first) labels[pixels[--end]] = -1;
            } else {
                ink[label] = solid;
                start[label] = first;
                if (solid) parts++;
                else holes++;
            }
        }
        start[parts + holes + 1] = end;
        for (int i = 0; i < labels.length; i++) if (labels[i] < 0) labels[i] = 0;
    }

    int count() {
        return parts + holes;
    }
}
