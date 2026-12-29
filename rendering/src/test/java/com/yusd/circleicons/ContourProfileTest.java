package com.yusd.circleicons;

import org.junit.Test;

import java.util.Arrays;
import java.util.Random;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

/** Independent cutoff and flood fill for every level of the sweep. */
public class ContourProfileTest {
    private void compare(byte[] alpha, int side, int minimum) {
        byte[] original = alpha.clone();
        int[] profile = new int[510];
        ContourProfile.measure(alpha, side, minimum, profile);
        byte[] binary = new byte[alpha.length];
        for (int cutoff = 1; cutoff <= 255; cutoff++) {
            for (int i = 0; i < alpha.length; i++)
                binary[i] = (alpha[i] & 255) >= cutoff ? (byte) 255 : 0;
            Silhouette truth = new Silhouette(binary, side, minimum);
            int index = (cutoff - 1) * 2;
            assertEquals("stroke threshold " + cutoff, truth.parts, profile[index]);
            assertEquals("hole threshold " + cutoff, truth.holes, profile[index + 1]);
        }
        assertArrayEquals(original, alpha);
    }

    @Test public void endpointsTiesAndSinglePixels() {
        for (int level : new int[]{0,1,127,128,254,255}) {
            compare(new byte[]{(byte) level}, 1, 1);
            byte[] flat = new byte[9 * 9];
            Arrays.fill(flat, (byte) level);
            compare(flat, 9, 1);
            compare(flat, 9, 5);
        }
    }

    @Test public void diagonalInkSealsTheVoidUntilAnEdgeOpens() {
        byte[] ring = {0,(byte) 180,0, (byte) 150,0,(byte) 255, 0,(byte) 220,0};
        int[] values = new int[510];
        ContourProfile.measure(ring, 3, 1, values);
        assertEquals(1, values[2 * (150 - 1) + 1]);
        assertEquals(0, values[2 * (151 - 1) + 1]);
        assertEquals(1, values[508]);
        compare(ring, 3, 1);
        compare(ring, 3, 2);
    }

    @Test public void allLevelsFollowTheOriginalRegionLabeller() {
        Random random = new Random(15892L);
        for (int side : new int[]{4,7,24,36,48,72,96}) {
            byte[] values = new byte[side * side];
            random.nextBytes(values);
            compare(values, side, 1);
            for (int i = 0; i < values.length; i++) values[i] = (byte) ((values[i] & 7) * 36);
            compare(values, side, Math.min(7, side));
        }
    }

    @Test public void masterCutoffIgnoresSpecksThatBecomeVisibleAtLargerDensities() {
        byte[] source = new byte[256 * 256];
        for (int i = 0; i < 25; i++) source[2000 + 19 * i] = (byte) 255;
        Arrays.fill(source, 32000, 32012, (byte) 181);
        Arrays.fill(source, 32100, 32129, (byte) 205);
        int[] counts = new int[510];
        ContourProfile.measure(source, 256, GlyphMaster.minimum(24), counts);
        assertEquals(1, counts[254]);
        ContourProfile.measure(source, 256, GlyphMaster.minimum(96), counts);
        assertEquals(2, counts[254]);
        compare(source, 256, GlyphMaster.minimum(48));
    }
}
