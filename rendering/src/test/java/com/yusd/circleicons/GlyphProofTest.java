package com.yusd.circleicons;

import static org.junit.Assert.*;

import java.util.Arrays;
import java.util.Random;
import org.junit.Test;

public final class GlyphProofTest {
    private static byte[] canvas() { return new byte[256 * 256]; }

    private static void box(byte[] alpha, int x, int y, int w, int h, int a) {
        for (int row = y; row < y + h; row++)
            Arrays.fill(alpha, row * 256 + x, row * 256 + x + w, (byte) a);
    }

    private static byte[] large(byte[] small) {
        byte[] out = canvas();
        for (int i = 0; i < out.length; i++)
            out[i] = small[(i / 256 * 24 + 12) / 256 * 24 + (i % 256 * 24 + 12) / 256];
        return out;
    }

    @Test public void areaIntegrationPreservesFlatTilesAndSharedBoundaries() {
        byte[] source = canvas();
        for (int value : new int[]{0, 1, 87, 127, 128, 254, 255}) {
            Arrays.fill(source, (byte) value);
            for (byte a : GlyphProof.average(source, 24)) assertEquals(value, a & 255);
        }
        source = canvas();
        box(source, 0, 0, 16, 256, 255);
        byte[] avg = GlyphProof.average(source, 24);
        for (int i = 0; i < 24; i++) {
            assertEquals(255, avg[i * 24] & 255);
            assertEquals(128, avg[i * 24 + 1] & 255);
            assertEquals(0, avg[i * 24 + 2]);
        }
    }

    @Test public void diagonalConnectivityIsComplementary() {
        byte[] raster = new byte[9];
        for (int i : new int[]{1, 3, 5, 7}) raster[i] = -1;
        Silhouette diamond = new Silhouette(raster, 3, 1);
        assertEquals(1, diamond.parts);
        assertEquals(1, diamond.holes);
        raster[1] = 127;
        assertEquals(0, new Silhouette(raster, 3, 1).holes);
        raster[1] = (byte) 128;
        assertEquals(1, new Silhouette(raster, 3, 1).holes);
    }

    @Test public void equalHoleCountsAtDifferentPositionsAreNotAValidMatch() {
        byte[] tile = new byte[576];
        Arrays.fill(tile, (byte) 255);
        int left = 12 * 24 + 4, right = 12 * 24 + 20;
        tile[left] = 0;
        byte[] large = large(tile);
        tile[left] = -1;
        tile[right] = 0;
        GlyphProof proof = new GlyphProof(large, tile);
        assertEquals(1, proof.before.holes);
        assertEquals(1, proof.before.closed);
        assertEquals(1, proof.before.extraHoles);
        assertTrue((proof.before.flags[left] & GlyphDetail.CLOSED) != 0);
        assertTrue((proof.before.flags[right] & GlyphDetail.EXTRA) != 0);
        assertTrue(proof.after.intact());
        assertTrue(proof.improved());
    }

    @Test public void splitAndMergedStrokesPointToDifferentErrors() {
        byte[] joined = new byte[576];
        Arrays.fill(joined, 12 * 24 + 3, 12 * 24 + 20, (byte) 255);
        byte[] two = joined.clone();
        two[12 * 24 + 10] = 0;
        GlyphDetail.Reading join = new GlyphDetail(large(two)).read(joined);
        assertEquals(1, join.lost);
        assertEquals(0, join.extraParts);
        GlyphDetail.Reading split = new GlyphDetail(large(joined)).read(two);
        assertEquals(0, split.lost);
        assertEquals(1, split.extraParts);
    }

    @Test public void simplePointAgreesWithFullLabellingOfAllEightNeighbourhoods() {
        for (int mask = 0; mask < 256; mask++) {
            byte[] pixels = new byte[9];
            for (int i = 0; i < 8; i++) {
                pixels[i < 4 ? i : i + 1] = (byte) ((mask >> i & 1) == 1 ? 128 : 127);
            }
            Silhouette empty = new Silhouette(pixels, 3, 1);
            boolean simple = Silhouette.simple(pixels, 3, 4);
            pixels[4] = (byte) 255;
            Silhouette full = new Silhouette(pixels, 3, 1);
            assertEquals("neighbours " + mask, empty.parts == full.parts && empty.holes == full.holes, simple);
            assertEquals(simple, Silhouette.simple(pixels, 3, 4));
        }
    }

    @Test public void aRepairChangesOnlyMaskCrossingsAndReportsTheirExactCostAtEveryDensity() {
        Random random = new Random(42);
        for (int side : new int[]{24, 36, 48, 72, 96}) {
            byte[] master = canvas();
            box(master, 22, 22, 212, 212, 230);
            box(master, 60, 60, 36, 36, 0);
            box(master, 160, 160, 36, 36, 0);
            byte[] coverage = GlyphProof.average(master, side);
            byte[] input = coverage.clone();
            for (int i = 0; i < input.length; i++) {
                // A slightly different downsampler changes coverage all along
                // the outer edge. Only the two filled counters need attention.
                if ((input[i] & 255) >= 128) input[i] = (byte) (210 + random.nextInt(22));
            }
            for (int c : new int[]{78, 178}) {
                int centre = c * side / 256, radius = side / 10;
                for (int y = centre - radius; y <= centre + radius; y++) {
                    Arrays.fill(input, y * side + centre - radius, y * side + centre + radius + 1, (byte) 165);
                }
            }
            GlyphProof p = new GlyphProof(master, input);
            assertEquals(2, p.before.closed);
            assertTrue("side " + side, p.after.intact());
            int interior = 0;
            for (int i = 0; i < input.length; i++) {
                if (coverage[i] == 0 && input[i] < 0) {
                    assertTrue("open interior at " + i, p.output[i] >= 0);
                    interior++;
                }
            }
            assertTrue(interior > 2);
            verifyEdits(master, input, p);
        }
    }

    private static void verifyEdits(byte[] source, byte[] raw, GlyphProof p) {
        int cost = 0;
        for (int i = 0; i < raw.length; i++) {
            if (raw[i] == p.output[i]) continue;
            assertTrue((raw[i] ^ p.output[i]) < 0);
            cost += Math.abs((raw[i] & 255) - (p.output[i] & 255));
        }
        assertEquals(cost, p.delta);
        GlyphDetail.Reading check = new GlyphDetail(source, (int) Math.sqrt(raw.length)).read(p.output);
        assertTrue(p.after.preserves(check) && check.preserves(p.after));
        assertArrayEquals(check.flags, p.after.flags);
    }

    @Test public void oneWeakEdgeCanBeRepairedWithoutChangingTheRestOfTheGlyph() {
        byte[] tile = new byte[24 * 24];
        for (int i = 5; i <= 18; i++) {
            tile[5 * 24 + i] = tile[18 * 24 + i] = -1;
            tile[i * 24 + 5] = tile[i * 24 + 18] = -1;
        }
        int opening = 5 * 24 + 12;
        tile[opening] = (byte) 140;
        byte[] master = large(tile);
        tile[opening] = 127;
        GlyphProof proof = new GlyphProof(master, tile);
        assertEquals(1, proof.before.closed);
        assertTrue(proof.after.intact());
        assertEquals(17, proof.delta);
        tile[opening] = (byte) 144;
        assertArrayEquals(tile, proof.output);
    }

    @Test public void retainIsolatedDotAndOpenSmallCounter() {
        byte[] source = canvas();
        box(source, 22, 96, 160, 120, 255);
        box(source, 55, 120, 7, 6, 0);
        box(source, 205, 77, 7, 6, 255);
        byte[] thumbnail = GlyphProof.average(source, 24);
        GlyphProof proof = new GlyphProof(source, thumbnail);
        assertEquals(1, proof.before.lost);
        assertEquals(1, proof.before.closed);
        assertTrue(proof.after.intact());
        assertTrue(proof.improved());
        assertTrue(proof.delta > 0);
        assertTrue(new GlyphProof(source,proof.output).before.intact());
    }

    @Test public void aSmallGapBetweenAdjacentPartsOrHolesCanBeRestoredLocally() {
        for (int polarity : new int[]{0, 255}) {
            byte[] source = canvas();
            Arrays.fill(source, (byte) polarity);
            box(source, 50, 32, 96, 31, 255 - polarity);
            box(source, 50, 66, 96, 31, 255 - polarity);
            byte[] small = GlyphProof.average(source, 24);
            GlyphDetail detail = new GlyphDetail(source);
            assertEquals(1,detail.read(small).unmatched());
            for (boolean side : new boolean[]{false,true}) {
                byte[] edited = detail.separate(small,side);
                assertTrue(detail.read(edited).intact());
                for (int i=0; i<edited.length; i++) {
                    if (edited[i]!=small[i]) assertEquals(side ? 5 : 6,i/24);
                }
            }
        }
    }

    @Test public void connectedHairlineNeedsCoverageAsWellAsOneConnectedComponent() {
        byte[] source = canvas();
        box(source, 50, 72, 112, 112, 255);
        box(source, 160, 117, 70, 4, 255);
        GlyphProof proof = new GlyphProof(source, GlyphProof.average(source, 24));
        assertEquals(0, proof.before.unmatched());
        assertTrue(proof.before.thin > 0);
        assertTrue(proof.after.thin < proof.before.thin);
        assertTrue(proof.after.preserves(proof.before));
    }

    @Test public void untouchedFullEmptyAndSubpixelNoiseStayByteIdentical() {
        for (int a : new int[]{0,255}) {
            byte[] source = canvas();
            Arrays.fill(source, (byte) a);
            source[33500] = (byte) (255 - a);
            byte[] small = GlyphProof.average(source, 24);
            GlyphProof p = new GlyphProof(source,small);
            assertEquals(0, p.delta);
            assertFalse(p.improved());
            assertSame(small, p.output);
            assertTrue(p.before.intact());
        }
    }

    @Test public void randomArtworksPreserveInputsBoundErrorAndImproveStrictlyOrStayUnchanged() {
        Random r = new Random(20261226);
        int changes = 0;
        for (int test = 0; test < 80; test++) {
            byte[] source = canvas();
            for (int n = 0; n < 45; n++)
                box(source, r.nextInt(205), r.nextInt(205), 1 + r.nextInt(50), 1 + r.nextInt(50),
                        r.nextInt(3) == 0 ? 0 : 255);
            byte[] original = source.clone();
            byte[] small = GlyphProof.average(source, 24);
            int amount = 0;
            for (byte a : small) amount += a & 255;
            byte[] copy = small.clone();
            GlyphProof p = new GlyphProof(source, small);
            assertArrayEquals(original, source);
            assertArrayEquals(copy, small);
            assertTrue(p.delta <= Math.max(255, amount / 5));
            verifyEdits(source, small, p);
            assertTrue(p.after.preserves(p.before));
            if (p.improved()) {
                assertTrue(p.after.unmatched() < p.before.unmatched() || p.after.thin < p.before.thin);
                changes++;
            } else assertArrayEquals(copy,p.output);
            assertArrayEquals(p.output,new GlyphProof(source, small).output);
        }
        assertTrue(changes > 0);
    }

    @Test public void denseHighFrequencyRasterHasBoundedComponentStorage() {
        byte[] source = canvas();
        for (int i = 0; i < source.length; i++)
            if ((i / 256 + i % 256) % 2 == 0) source[i] = -1;
        GlyphDetail d = new GlyphDetail(source);
        assertEquals(1,d.parts);
        assertEquals(0,d.holes);
        assertEquals(0,d.read(GlyphProof.average(source, 24)).closed);
    }
}
