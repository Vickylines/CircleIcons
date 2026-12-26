package com.yusd.circleicons;

import static com.yusd.circleicons.PlateMask.Result.*;
import static org.junit.Assert.*;

import java.util.Arrays;
import java.util.Random;
import org.junit.Test;

/** Deterministic reference rasters, including RGB collisions and asymmetric padding. */
public final class PlateMaskTest {
    private static final int W = 128;

    private static int rgb(int r, int g, int b) {
        return 0xff000000 | r << 16 | g << 8 | b;
    }

    @Test public void emptySolidAndSparseShapesStayIntact() {
        int[] pixels = new int[W * W];
        assertTrue(new Artwork(pixels, W).empty());
        assertEquals(KEEP, PlateMask.extract(pixels, W));
        Arrays.fill(pixels, 0xffcc1122);
        assertEquals(KEEP, PlateMask.extract(pixels, W));
        Arrays.fill(pixels, 0);
        for (int i = 0; i < W; i++) pixels[i * (W + 1)] = 0xffffffff;
        int[] source = pixels.clone();
        assertEquals(KEEP, PlateMask.extract(pixels, W));
        assertArrayEquals(source, pixels);
    }

    @Test public void weightedLumaIgnoresTransparentPadding() {
        int[] pixels = new int[W * W];
        Arrays.fill(pixels, 0x01ffffff);
        pixels[17] = 0xff152739;
        Artwork dark = new Artwork(pixels, W);
        assertFalse(dark.light);
        assertEquals(17, dark.left);
        assertEquals(18, dark.right);
        pixels[17] = 0xffe6ffff;
        assertTrue(new Artwork(pixels, W).light);
    }

    @Test public void residualTracksOpacityAlongAnAntialiasedEdge() {
        int[] pixels = new int[W * W];
        Arrays.fill(pixels, 0xff002088);
        for (int y = 40; y < 88; y++) {
            Arrays.fill(pixels, y * W + 40, y * W + 88, 0xffee2088);
            pixels[y * W + 38] = 0xff442088;
            pixels[y * W + 39] = 0xff882088;
        }
        assertEquals(MASK, PlateMask.extract(pixels, W));
        int first = pixels[44 * W + 38] >>> 24;
        int second = pixels[44 * W + 39] >>> 24;
        assertTrue(first > 0 && second > first && second < 255);
        assertEquals(0xffffffff, pixels[44 * W + 40]);
    }

    @Test public void aSmoothRampWithoutAMarkKeepsItsSource() {
        int[] pixels = new int[W * W];
        for (int i = 0; i < pixels.length; i++) {
            int x = i % W, y = i / W;
            pixels[i] = rgb(x + y, 184 - x, 255 - y);
        }
        assertEquals(KEEP, PlateMask.extract(pixels, W));
    }

    @Test public void photographicEdgesUseTheGrayscalePath() {
        int[] pixels = new int[W * W];
        Arrays.fill(pixels, 0xff313625);
        Arrays.fill(pixels, 0, W * 24, 0xffeeeefa);
        assertEquals(MONOCHROME, PlateMask.extract(pixels, W));
    }

    @Test public void bitmapPaddingNeverBecomesAMark() {
        int[] pixels = new int[W * W];
        Arrays.fill(pixels, 0x000000ff);
        for (int y = 7; y < 100; y++) {
            Arrays.fill(pixels, y * W + 12, y * W + 91, 0xffff0000);
            if (y >= 42 && y <= 66) Arrays.fill(pixels, y * W + 29, y * W + 72, 0xff0000ff);
        }
        assertEquals(MASK, PlateMask.extract(pixels, W));
        for (int i = 0; i < pixels.length; i++) {
            int x = i % W, y = i / W;
            assertEquals(x >= 29 && x < 72 && y >= 42 && y <= 66 ? -1 : 0, pixels[i]);
        }
    }

    @Test public void nearUniformNoiseDoesNotCreateANotificationShape() {
        int[] pixels = new int[W * W];
        Random random = new Random(310);
        for (int i = 0; i < pixels.length; i++)
            pixels[i] = rgb(80 + random.nextInt(8), 140 + random.nextInt(8), 195 + random.nextInt(8));
        pixels[W * 22] = 0xffffffff;
        assertEquals(KEEP, PlateMask.extract(pixels, W));
    }

    @Test public void ringsOnLinearBackgroundsKeepBothContours() {
        Random random = new Random(8327);
        for (int sample = 0; sample < 160; sample++) {
            int w = 64 + random.nextInt(65), h = 64 + random.nextInt(65);
            int[] pixels = new int[w * h];
            int dx = random.nextInt(111) - 55, dy = random.nextInt(111) - 55;
            boolean[] ring = new boolean[pixels.length];
            for (int i = 0; i < pixels.length; i++) {
                int x = i % w, y = i / w;
                int offset = dx * x / w + dy * y / h;
                double r = Math.hypot(x - w / 2, y - h / 2) / Math.min(w, h);
                ring[i] = r > .17 && r < .32;
                pixels[i] = ring[i] ? 0xfffff8f0 : rgb(114 + offset, 120 - offset, 138 + offset);
            }
            assertEquals(MASK, PlateMask.extract(pixels, w));
            for (int i = 0; i < pixels.length; i++) {
                if (ring[i]) assertTrue((pixels[i] >>> 24) > 200);
                else assertEquals(0, pixels[i]);
            }
        }
    }
}
