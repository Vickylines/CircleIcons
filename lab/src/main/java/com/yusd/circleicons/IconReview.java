package com.yusd.circleicons;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.BitmapDrawable;
import java.util.Arrays;

import static com.yusd.circleicons.IconPreview.SIZE;

/** Computed once on the session worker. Export and preview share the selected rasters. */
final class IconReview {
    final GlyphProof glyph;
    final Bitmap thumbnail, suggested, marked;
    final MaskProof circle, system;
    final Bitmap circleMap, systemMap;
    final Bitmap foreground, launcher, round;
    final int scale;

    IconReview(Resources resources, IconPreview source) {
        thumbnail = Bitmap.createScaledBitmap(source.glyph, GlyphDetail.MDPI, GlyphDetail.MDPI, true);
        glyph = new GlyphProof(alpha(source.glyph), alpha(thumbnail));
        suggested = glyph.improved() ? white(glyph.output) : thumbnail;
        marked = thumbnail.copy(Bitmap.Config.ARGB_8888, true);
        for (int i = 0; i < glyph.before.flags.length; i++) {
            int flag = glyph.before.flags[i];
            if (flag != 0) marked.setPixel(i % GlyphDetail.MDPI, i / GlyphDetail.MDPI,
                    (flag & GlyphDetail.EXTRA) == 0 ? 0xffffb14e : 0xffe87841);
        }

        Bitmap base = IconPreview.render(source.layers.getBackground(), SIZE);
        Bitmap mark = IconPreview.render(source.layers.getForeground(), SIZE);
        byte[] mask = aperture(source.round);
        byte[] shape = aperture(source.launcher);
        byte[] ink = alpha(mark);
        byte[] flags = new byte[ink.length];
        circle = new MaskProof(ink, mask, flags);
        circleMap = overlay(base, mark, flags);
        boolean same = Arrays.equals(mask, shape);
        system = same ? circle : new MaskProof(ink, shape, flags);
        systemMap = same ? circleMap : overlay(base, mark, flags);

        int ratio = 100;
        Bitmap fitted = null;
        if (circle.outside + circle.clipped + system.clipped > 0) {
            int estimate = (int) (MaskProof.SAFE_DIAMETER * 100 / Math.sqrt(circle.diameterSquared));
            for (int candidate = Math.min(99, estimate); candidate >= 60; candidate--) {
                Bitmap smaller = shrink(mark, candidate);
                byte[] pixels = alpha(smaller);
                MaskProof check = new MaskProof(pixels, mask, flags);
                if (check.outside == 0 && check.clipped == 0
                        && (same || new MaskProof(pixels, shape, flags).clipped == 0)) {
                    fitted = smaller;
                    ratio = candidate;
                    break;
                }
                smaller.recycle();
            }
        }
        scale = ratio;
        if (fitted == null) {
            foreground = mark;
            launcher = source.launcher;
            round = source.round;
        } else {
            foreground = fitted;
            mark.recycle();
            AdaptiveIconDrawable adapted = new AdaptiveIconDrawable(
                    new BitmapDrawable(resources, base), new BitmapDrawable(resources, fitted));
            launcher = IconPreview.render(adapted, SIZE);
            round = IconPreview.circular(launcher);
        }
        base.recycle();
    }

    Bitmap desktop(boolean circular) {
        return circular ? round : launcher;
    }

    static byte[] alpha(Bitmap image) {
        int width = image.getWidth();
        int[] row = new int[width];
        byte[] bytes = new byte[width * image.getHeight()];
        for (int y = 0; y < image.getHeight(); y++) {
            image.getPixels(row, 0, width, 0, y, width, 1);
            for (int x = 0; x < width; x++) bytes[width * y + x] = (byte) (row[x] >>> 24);
        }
        return bytes;
    }

    static byte[] aperture(Bitmap image) {
        Bitmap mask = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        // The visible 72 dp viewport maps to the centre of a 108 dp layer.
        int margin = SIZE / 6;
        Rect bounds = new Rect(margin, margin, SIZE - margin, SIZE - margin);
        new Canvas(mask).drawBitmap(image, null, bounds, new Paint(Paint.FILTER_BITMAP_FLAG));
        byte[] values = alpha(mask);
        mask.recycle();
        return values;
    }

    private static Bitmap shrink(Bitmap input, int percent) {
        float inset = SIZE * (100 - percent) / 200f;
        Bitmap result = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        RectF bounds = new RectF(inset, inset, SIZE - inset, SIZE - inset);
        new Canvas(result).drawBitmap(input, null, bounds, new Paint(Paint.FILTER_BITMAP_FLAG));
        return result;
    }

    private static Bitmap overlay(Bitmap base, Bitmap mark, byte[] flags) {
        Bitmap result = base.copy(Bitmap.Config.ARGB_8888, true);
        Canvas canvas = new Canvas(result);
        canvas.drawBitmap(mark, 0, 0, null);
        int[] row = new int[SIZE];
        for (int y = 0; y < SIZE; y++) {
            result.getPixels(row, 0, SIZE, 0, y, SIZE, 1);
            for (int x = 0; x < SIZE; x++) {
                int flag = flags[y * SIZE + x];
                if (flag != 0) row[x] = (flag & MaskProof.CLIPPED) == 0 ? 0xffffab1c : 0xffe94258;
            }
            result.setPixels(row, 0, SIZE, 0, y, SIZE, 1);
        }
        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setStyle(Paint.Style.STROKE);
        line.setPathEffect(new DashPathEffect(new float[]{12f, 8f}, 0));
        line.setStrokeWidth(7f);
        line.setColor(0x77102825);
        canvas.drawCircle(SIZE / 2f, SIZE / 2f, MaskProof.SAFE_DIAMETER / 2f, line);
        line.setStrokeWidth(3f);
        line.setColor(0xffffffff);
        canvas.drawCircle(SIZE / 2f, SIZE / 2f, MaskProof.SAFE_DIAMETER / 2f, line);
        return result;
    }

    private static Bitmap white(byte[] alpha) {
        int[] pixels = new int[alpha.length];
        for (int i = 0; i < alpha.length; i++) pixels[i] = (alpha[i] << 24) | 0xffffff;
        return Bitmap.createBitmap(pixels, GlyphDetail.MDPI, GlyphDetail.MDPI, Bitmap.Config.ARGB_8888);
    }
}
