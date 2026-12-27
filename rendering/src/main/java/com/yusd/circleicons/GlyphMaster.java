package com.yusd.circleicons;

import java.util.Arrays;

import static com.yusd.circleicons.GlyphDetail.MDPI;
import static com.yusd.circleicons.GlyphDetail.SOURCE;

/** Keep the master components in scan order while projecting several notification sizes. */
final class GlyphMaster {
    final byte[] alpha;
    final boolean[] ink;
    final int[] start, pixels;

    GlyphMaster(byte[] alpha) {
        if (alpha.length != SOURCE * SOURCE) throw new IllegalArgumentException("Expected a 256 px master");
        this.alpha = alpha;
        // The largest target retains the smallest features. Area filtering
        // happens after flood fill, so it never changes component membership.
        Silhouette source = new Silhouette(alpha, SOURCE, minimum(4 * MDPI));
        int limit = source.count() + 1;
        ink = Arrays.copyOf(source.ink, limit);
        start = Arrays.copyOf(source.start, limit + 1);
        pixels = Arrays.copyOf(source.pixels, start[limit]);
    }

    int area(int region) {
        return start[region + 1] - start[region];
    }

    // Smallest whole number of source pixels covering a quarter target pixel.
    static int minimum(int side) {
        int denominator = 4 * side * side;
        return (SOURCE * SOURCE + denominator - 1) / denominator;
    }
}
