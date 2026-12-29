package com.yusd.circleicons;

import org.junit.Test;

import java.util.Random;

import static org.junit.Assert.*;

public class ContourRepairTest {
    // A one-unit channel between two diamonds. The thumbnail samples pixel
    // centres; the master uses the area of four quarter-pixel samples.
    private static byte[] diamond(int side, int grid) {
        byte[] alpha = new byte[side * side];
        double scale = 24.0 / (side * grid);
        for (int y = 0; y < side; y++) for (int x = 0; x < side; x++) {
            int hits = 0;
            for (int p = 0; p < grid; p++) for (int q = 0; q < grid; q++) {
                double offset = Math.abs((x * grid + p + .5) * scale - 12)
                        + Math.abs((y * grid + q + .5) * scale - 12 - .21);
                if (offset < 10 && (offset >= 8.32 || offset <= 6.92)) hits++;
            }
            alpha[y * side + x] = (byte) ((255 * hits + grid * grid / 2) / (grid * grid));
        }
        return alpha;
    }

    private static int error(byte[] pixels, byte[] expected) {
        int total = 0;
        for (int i = 0; i < pixels.length; i++) total += Math.abs((pixels[i] & 255) - (expected[i] & 255));
        return total;
    }

    @Test public void opensBothSidesOfADiagonalChannelTogether() {
        byte[] source = diamond(256, 2), small = diamond(24, 1);
        byte[] witness = diamond(24, 8);
        GlyphMaster master = new GlyphMaster(source);
        GlyphProof previous = new GlyphProof(master, small, false);
        GlyphProof current = new GlyphProof(master, small);
        assertEquals(1, previous.after.unmatched());
        assertTrue(current.after.intact());
        assertEquals(2, current.after.parts);
        assertEquals(1, current.after.holes);
        assertTrue(current.after.keepsMatches(previous.after));
        assertTrue(error(current.output, witness) < error(previous.output, witness));
        assertArrayEquals(source, diamond(256, 2));
        assertArrayEquals(small, diamond(24, 1));
        assertEquals(current.delta, error(current.output, small));
    }

    private static byte[] transform(byte[] pixels, int side, int direction) {
        byte[] result = new byte[pixels.length];
        for (int y = 0; y < side; y++) for (int x = 0; x < side; x++) {
            int col = (direction & 1) == 0 ? x : side - x - 1;
            int row = (direction & 2) == 0 ? y : side - y - 1;
            int index = (direction & 4) == 0 ? row * side + col : col * side + row;
            result[index] = pixels[y * side + x];
        }
        return result;
    }

    @Test public void rotatedAndReflectedDiamondsKeepTheSameChannel() {
        byte[] source = diamond(256, 2), small = diamond(24, 1);
        GlyphProof reference = new GlyphProof(source, small);
        int[] previous = {1,1,7,7,6,6,6,6};
        for (int direction = 0; direction < 8; direction++) {
            GlyphMaster master = new GlyphMaster(transform(source, 256, direction));
            byte[] rotated = transform(small, 24, direction);
            GlyphProof original = new GlyphProof(master, rotated, false);
            GlyphProof result = new GlyphProof(master, rotated);
            assertEquals(previous[direction], original.after.unmatched());
            assertTrue(result.after.intact());
            assertArrayEquals(transform(reference.output, 24, direction), result.output);
        }
    }

    @Test public void equalTotalsCannotTradeOneMatchedFeatureForAnother() {
        byte[] master = new byte[256 * 256];
        for (int y = 60; y < 96; y++) for (int x = 60; x < 96; x++) {
            master[y * 256 + x] = -1;
            master[y * 256 + x + 110] = -1;
        }
        GlyphDetail detail = new GlyphDetail(master, 24);
        byte[] left = new byte[576], right = new byte[576];
        left[7 * 24 + 7] = -1;
        right[7 * 24 + 17] = -1;
        GlyphDetail.Reading a = detail.read(left), b = detail.read(right);
        assertEquals(1, a.lost);
        assertEquals(a.lost, b.lost);
        assertFalse(a.keepsMatches(b));
        assertFalse(b.keepsMatches(a));
    }

    @Test public void repeatedEditsPreserveMatchesAndProjectedCoverage() {
        Random random = new Random(22729L);
        byte[] alpha = diamond(256, 2);
        GlyphMaster master = new GlyphMaster(alpha);
        for (int side : new int[]{24,36,48,72,96}) {
            byte[] reference = GlyphProof.average(alpha, side);
            for (int k = 0; k < 8; k++) {
                byte[] small = diamond(side, 1);
                for (int i = 0; i < 6; i++) small[random.nextInt(small.length)] = (byte) random.nextInt(256);
                GlyphProof old = new GlyphProof(master, small, false);
                GlyphProof next = new GlyphProof(master, small);
                assertTrue(next.after.preserves(old.after));
                assertTrue(next.after.keepsMatches(old.after));
                assertTrue(error(next.output, reference) <= error(old.output, reference));
                if (old.after.unmatched() == next.after.unmatched()) assertArrayEquals(old.output, next.output);
                assertEquals(next.delta, error(next.output, small));
            }
        }
    }
}
