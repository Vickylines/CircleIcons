package com.yusd.circleicons;

import static org.junit.Assert.assertArrayEquals;

import java.util.Arrays;
import org.junit.Test;

public final class GlyphRegionsTest {
    @Test public void groupsDiagonalNeighboursWithoutWrappingTheRaster() {
        byte[] flags = new byte[24 * 24];
        flags[0] = flags[25] = flags[50] = GlyphDetail.THIN;
        flags[11] = GlyphDetail.LOST;
        flags[23] = GlyphDetail.EXTRA;
        flags[72] = GlyphDetail.CLOSED;
        byte[] before = flags.clone();
        byte[] pixels = new byte[flags.length];
        assertArrayEquals(new int[]{25, 11, 23, 72}, GlyphRegions.locate(flags, pixels, pixels));
        assertArrayEquals(before, flags);
        flags[24] = GlyphDetail.THIN;
        assertArrayEquals(new int[]{25, 11, 23, 72}, GlyphRegions.locate(flags, pixels, pixels));
    }

    @Test public void silhouetteCrossingWinsOverABiggerAlphaChange() {
        byte[] raw = new byte[36 * 36], tuned = raw.clone(), flags = raw.clone();
        flags[10] = flags[11] = flags[12] = GlyphDetail.CLOSED;
        raw[10] = 127;
        raw[12] = -128;
        tuned[11] = 101;
        tuned[12] = 127;
        assertArrayEquals(new int[]{12}, GlyphRegions.locate(flags, raw, tuned));
        tuned[10] = -68;
        assertArrayEquals(new int[]{10}, GlyphRegions.locate(flags, raw, tuned));
        assertArrayEquals(new int[]{10}, GlyphRegions.locate(flags, tuned, raw));
    }

    @Test public void anEmptyOrSolid96PixelIconHasStableNavigation() {
        byte[] flags = new byte[96 * 96], raw = new byte[flags.length];
        assertArrayEquals(new int[0], GlyphRegions.locate(flags, raw, raw));
        Arrays.fill(flags, (byte) GlyphDetail.LOST);
        assertArrayEquals(new int[]{47 * 96 + 47}, GlyphRegions.locate(flags, raw, raw));
    }

    @Test public void preservesAFlaggedCellWhenTheCentreIsTransparent() {
        byte[] flags = new byte[72 * 72], raw = new byte[flags.length];
        for (int i : new int[]{10, 81, 83, 154}) flags[i] = GlyphDetail.EXTRA;
        assertArrayEquals(new int[]{10}, GlyphRegions.locate(flags, raw, raw));
    }
}
