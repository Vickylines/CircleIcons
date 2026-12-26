package com.yusd.circleicons;

import static org.junit.Assert.*;

import java.util.Arrays;
import org.junit.Test;

public final class MaskProofTest {
    private final byte[] fg = new byte[432 * 432];
    private final byte[] mask = new byte[fg.length];
    private final byte[] flags = new byte[fg.length];

    @Test public void outerMarginAndClippingAreIndependent() {
        Arrays.fill(mask, (byte) 255);
        int inside = 216 * 432 + 347, outside = inside + 1;
        fg[inside] = fg[outside] = (byte) 255;
        mask[inside] = (byte) 128;
        MaskProof p = new MaskProof(fg,mask,flags);
        assertEquals(510,p.ink);
        assertEquals(255,p.outside);
        assertEquals(127,p.clipped);
        assertEquals(MaskProof.CLIPPED,flags[inside]);
        assertEquals(MaskProof.OUTSIDE,flags[outside]);
    }

    @Test public void weightedCoverageRoundsOncePerPixel() {
        Arrays.fill(fg,(byte) 128);
        Arrays.fill(mask,(byte) 128);
        MaskProof p = new MaskProof(fg,mask,flags);
        assertEquals(128 * fg.length,p.ink);
        assertEquals(64 * fg.length,p.clipped);
        assertEquals(2 * 431 * 431,p.diameterSquared);
        assertEquals(MaskProof.CLIPPED | MaskProof.OUTSIDE,flags[0]);
        assertEquals(flags[0],flags[flags.length - 1]);
    }

    @Test public void emptyLayerClearsEveryOverlayPixel() {
        Arrays.fill(flags, (byte) 3);
        MaskProof p = new MaskProof(fg,mask,flags);
        assertEquals(0,p.ink);
        assertEquals(0,p.clipped);
        assertEquals(0,p.outside);
        assertArrayEquals(fg, flags);
    }
}
