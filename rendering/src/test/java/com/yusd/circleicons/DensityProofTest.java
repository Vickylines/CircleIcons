package com.yusd.circleicons;

import static org.junit.Assert.*;

import java.util.Arrays;
import java.util.Random;
import org.junit.Test;

/** Check the same Android resources as the laboratory and both offline exporters. */
public final class DensityProofTest {
    private static final int[] SIDES = {24, 36, 48, 72, 96};
    private static final int AREA = 256 * 256;

    @Test public void averagingPreservesTheAreaOfEachOutputPixel() {
        byte[] master = new byte[AREA];
        for (int side : SIDES) {
            for (int level : new int[] {0, 1, 64, 127, 128, 191, 254, 255}) {
                Arrays.fill(master, (byte) level);
                byte[] tile = GlyphProof.average(master, side);
                assertEquals(side * side, tile.length);
                for (byte alpha : tile) assertEquals(level, alpha & 255);
            }
            new Random(9815).nextBytes(master);
            long total = 0, projected = 0;
            for (byte alpha : master) total += alpha & 255;
            for (byte alpha : GlyphProof.average(master, side)) projected += alpha & 255;
            // Every target pixel rounds at most half a level.
            assertTrue(Math.abs(total * side * side - projected * AREA) <= (long) side * side * AREA / 2);
        }
    }

    @Test public void aTinyCounterBecomesVisibleAtTheDensityWhereItCanBeRepresented() {
        byte[] master = new byte[AREA];
        for (int side : SIDES) {
            int smallest = (int) Math.ceil(.25 * AREA / (side * side));
            Arrays.fill(master, (byte) 255);
            Arrays.fill(master, 32080, 32080 + smallest - 1, (byte) 0);
            assertEquals(0, new GlyphDetail(master, side).source.holes);
            master[32080 + smallest - 1] = 0;
            GlyphDetail detail = new GlyphDetail(master, side);
            assertEquals(1, detail.source.holes);
            byte[] white = new byte[side * side];
            Arrays.fill(white, (byte) 255);
            GlyphDetail.Reading lost = detail.read(white);
            assertEquals(1, lost.closed);
            assertEquals(0, lost.lost);
            assertEquals(side * side, lost.flags.length);
        }
    }

    @Test public void scalingOneResourceCantChangeItsMasterOrOtherDensities() {
        byte[] master = new byte[AREA];
        for (int y = 30; y < 220; y++) for (int x = 15; x < 240; x++) {
            if (x < 20 || x >= 235 || y < 37 || y >= 214 || (x < 108 && y % 42 < 6))
                master[y * 256 + x] = (byte) 255;
        }
        byte[] original = master.clone();
        for (int side : SIDES) {
            byte[] tile = GlyphProof.average(master, side);
            byte[] before = tile.clone();
            GlyphProof proof = new GlyphProof(master, tile);
            assertArrayEquals(original, master);
            assertArrayEquals(before, tile);
            assertTrue(proof.after.preserves(proof.before));
            assertEquals(side * side, proof.output.length);
            int difference = 0;
            for (int i = 0; i < tile.length; i++)
                difference += Math.abs((tile[i] & 255) - (proof.output[i] & 255));
            assertEquals(proof.delta, difference);
            assertEquals(proof.improved(), difference != 0);
            GlyphDetail.Reading saved = new GlyphDetail(original, side).read(proof.output);
            assertEquals(proof.after.unmatched(), saved.unmatched());
            assertArrayEquals(proof.after.flags, saved.flags);
        }
    }
}
