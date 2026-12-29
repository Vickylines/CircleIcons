package com.yusd.circleicons;

import java.util.Arrays;

/**
 * Counts at every nonzero alpha threshold. Sweep opaque pixels from high to
 * low and voids from low to high. A pixel enters each disjoint set once.
 */
final class ContourProfile {
    static final int LEVELS = 255;
    private final int side, minimum, outside;
    private final int[] heads = new int[256];
    private final int[] next, forest;
    private int count;

    private ContourProfile(byte[] alpha, int side, int minimum) {
        this.side = side;
        this.minimum = minimum;
        outside = alpha.length;
        forest = new int[outside + 1];
        next = new int[outside];
        Arrays.fill(heads, -1);
        for (int i = 0; i < outside; i++) {
            int bucket = alpha[i] & 255;
            next[i] = heads[bucket];
            heads[bucket] = i;
        }
    }

    /** Interleaved strokes and enclosed holes for thresholds 1 through 255. */
    static void measure(byte[] alpha, int side, int minimum, int[] result) {
        ContourProfile profile = new ContourProfile(alpha, side, minimum);
        for (int level = LEVELS; level >= 1; level--) {
            profile.activate(level, true);
            result[(level - 1) * 2] = profile.count;
        }
        Arrays.fill(profile.forest, 0);
        profile.forest[profile.outside] = -1;
        profile.count = 0;
        for (int level = 1; level <= LEVELS; level++) {
            // A void at threshold t contains all pixels strictly below t.
            profile.activate(level - 1, false);
            result[(level - 1) * 2 + 1] = profile.count;
        }
    }

    private void activate(int bucket, boolean solid) {
        for (int i = heads[bucket]; i >= 0; i = next[i]) {
            forest[i] = -1;
            if (minimum == 1) count++;
            int x = i % side;
            boolean left = x > 0, right = x + 1 < side;
            boolean above = i >= side, below = i + side < outside;
            if (!solid && !(above && below && left && right)) join(i, outside);
            if (left) join(i, i - 1);
            if (right) join(i, i + 1);
            if (above) join(i, i - side);
            if (below) join(i, i + side);
            if (!solid) continue;
            if (above && left) join(i, i - side - 1);
            if (above && right) join(i, i - side + 1);
            if (below && left) join(i, i + side - 1);
            if (below && right) join(i, i + side + 1);
        }
    }

    // Zero denotes an inactive pixel. A negative root stores the component
    // size, and a positive entry points to its parent plus one.
    private int root(int i) {
        int top = i;
        while (forest[top] > 0) top = forest[top] - 1;
        while (i != top) {
            int parent = forest[i] - 1;
            forest[i] = top + 1;
            i = parent;
        }
        return top;
    }

    private void join(int i, int neighbour) {
        if (forest[neighbour] == 0) return;
        int a = root(i), b = root(neighbour);
        if (a == b) return;
        if (b == outside || a != outside && forest[b] < forest[a]) {
            int swap = a;
            a = b;
            b = swap;
        }
        // An outside component never becomes a hole, regardless of its area.
        if (a != outside && -forest[a] >= minimum) count--;
        if (-forest[b] >= minimum) count--;
        forest[a] += forest[b];
        forest[b] = a + 1;
        if (a != outside && -forest[a] >= minimum) count++;
    }
}
