package com.yusd.circleicons;

import android.graphics.Bitmap;

import com.yusd.circleicons.IconAsset.Density;

/** The exact Android thumbnail and the alternative offered for one density. */
final class NotificationTile {
    final GlyphProof proof;
    final Bitmap original;
    final Bitmap suggested;
    final Bitmap marked;
    // Only the session worker creates and caches a profile, on first use.
    private ContourScale scale;
    private final byte[] source, small;

    NotificationTile(Bitmap glyph, GlyphMaster master, Density density) {
        int side = density.side;
        original = Bitmap.createScaledBitmap(glyph, side, side, true);
        source = master.alpha;
        small = IconReview.alpha(original);
        proof = new GlyphProof(master, small);
        suggested = proof.improved() ? white(proof.output, side) : original;
        if (proof.before.intact()) {
            marked = original;
        } else {
            marked = original.copy(Bitmap.Config.ARGB_8888, true);
            for (int i = 0; i < proof.before.flags.length; i++) {
                int flag = proof.before.flags[i];
                if (flag != 0) marked.setPixel(i % side, i / side,
                        (flag & GlyphDetail.EXTRA) == 0 ? 0xffffb14e : 0xffe87841);
            }
        }
    }

    ContourScale contours() {
        if (scale == null) scale = new ContourScale(source, small, proof.improved() ? proof.output : small);
        return scale;
    }

    private static Bitmap white(byte[] alpha, int side) {
        int[] pixels = new int[alpha.length];
        for (int i = 0; i < alpha.length; i++) pixels[i] = (alpha[i] << 24) | 0xffffff;
        return Bitmap.createBitmap(pixels, side, side, Bitmap.Config.ARGB_8888);
    }
}
