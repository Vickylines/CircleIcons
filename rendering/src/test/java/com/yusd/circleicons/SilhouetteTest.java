package com.yusd.circleicons;

import static org.junit.Assert.*;

import org.junit.Test;

/** Independent bit-set oracle for every four-by-four silhouette. */
public final class SilhouetteTest {
    private static final int BOARD = 0xffff;
    private static final int EDGE = 0xf99f;

    private static int grow(int available, int seed, boolean ink) {
        int current = seed;
        while (true) {
            int horizontal = current | ((current & 0x7777) << 1) | ((current & 0xeeee) >>> 1);
            int adjacent = ink ? horizontal : current;
            int next = available & (horizontal | (adjacent << 4) | (adjacent >>> 4));
            if (next == current) return current;
            current = next;
        }
    }

    @Test public void everyBinaryRasterHasTheExpectedLabelsAreasAndHoles() {
        byte[] alpha = new byte[16];
        for (int pattern = 0; pattern <= BOARD; pattern++) {
            for (int i = 0; i < 16; i++)
                alpha[i] = (byte) ((pattern & (1 << i)) == 0 ? 127 : 128);
            compare(pattern, alpha, 1);
            compare(pattern, alpha, 2);
        }
    }

    private void compare(int pattern, byte[] alpha, int minimum) {
        Silhouette result = new Silhouette(alpha, 4, minimum);
        int left = BOARD, label = 0, parts = 0, total = 0;
        while (left != 0) {
            int seed = Integer.lowestOneBit(left);
            boolean ink = (pattern & seed) != 0;
            int region = grow(ink ? pattern : BOARD ^ pattern, seed, ink);
            left &= ~region;
            int size = Integer.bitCount(region);
            boolean keep = size >= minimum && (ink || (region & EDGE) == 0);
            if (keep) {
                label++;
                if (ink) parts++;
                assertEquals(ink, result.ink[label]);
                assertEquals(total, result.start[label]);
                total += size;
                assertEquals(total, result.start[label + 1]);
                int listed = 0;
                for (int j = result.start[label]; j < total; j++) listed |= 1 << result.pixels[j];
                assertEquals(region, listed);
            }
            for (int mask = region; mask != 0; mask &= mask - 1) {
                int i = Integer.numberOfTrailingZeros(mask);
                assertEquals(keep ? label : 0, result.labels[i]);
            }
        }
        assertEquals(parts, result.parts);
        assertEquals(label - parts, result.holes);
        assertEquals(total, result.start[label + 1]);
    }
}
