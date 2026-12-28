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
            int row = i - i % side;
            end = appendRuns(alpha, row, side, i, i + 1, solid, label, end);
            // Each insertion appends a complete horizontal run. Use the
            // component's own pixel list as the queue, without a second bitmap.
            for (int cursor = first; cursor < end;) {
                int left = pixels[cursor++];
                row = left - left % side;
                int right = left + 1;
                while (cursor < end && right < row + side && pixels[cursor] == right) {
                    right++;
                    cursor++;
                }
                if (left == row || right == row + side || row == 0 || row + side == alpha.length)
                    border = true;
                // Diagonal contact joins ink. An opening in a hole must
                // share an edge, so transparent runs only use direct overlap.
                if (solid) {
                    if (left > row) left--;
                    if (right < row + side) right++;
                }
                if (row > 0)
                    end = appendRuns(alpha, row - side, side, left - side, right - side, solid, label, end);
                if (row + side < alpha.length)
                    end = appendRuns(alpha, row + side, side, left + side, right + side, solid, label, end);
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

    // An edge pixel is simple when its removal or insertion leaves one
    // connected ink arc around the centre. Count starts in the four
    // clockwise sectors, joining diagonals only for ink.
    static boolean simple(byte[] alpha, int side, int cell) {
        int x = cell % side, y = cell / side;
        boolean n = y > 0, s = y + 1 < side, w = x > 0, e = x + 1 < side;
        boolean north = n && alpha[cell - side] < 0;
        boolean east = e && alpha[cell + 1] < 0;
        boolean south = s && alpha[cell + side] < 0;
        boolean west = w && alpha[cell - 1] < 0;
        // Java bytes with the high bit set represent alpha 128 through 255.
        int arcs = 0;
        if (!north && (east || n && e && alpha[cell - side + 1] < 0)) arcs++;
        if (!east && (south || e && s && alpha[cell + side + 1] < 0)) arcs++;
        if (!south && (west || s && w && alpha[cell + side - 1] < 0)) arcs++;
        if (!west && (north || w && n && alpha[cell - side - 1] < 0)) arcs++;
        return arcs == 1;
    }

    private int appendRuns(byte[] alpha, int row, int side, int from, int limit,
                           boolean solid, int label, int end) {
        int i = from;
        while (i < limit) {
            if (labels[i] != 0 || ((alpha[i] & 255) >= 128) != solid) {
                i++;
                continue;
            }
            // A matching horizontal neighbour always belongs to this run.
            // Runs are labelled in full, even when only the middle overlaps.
            int first = i;
            while (first > row && ((alpha[first - 1] & 255) >= 128) == solid) first--;
            do {
                i++;
            } while (i < row + side && ((alpha[i] & 255) >= 128) == solid);
            for (int p = first; p < i; p++) {
                labels[p] = label;
                pixels[end++] = p;
            }
        }
        return end;
    }

    int count() {
        return parts + holes;
    }
}
