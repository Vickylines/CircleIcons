package com.yusd.circleicons;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Shader;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.Rect;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import com.yusd.circleicons.lab.R;

/** Both previews use the same normalizers as the installed module. */
final class IconPreview {
    static final int SIZE = 432;
    final Bitmap original, launcher, round, glyph;
    final AdaptiveIconDrawable layers;
    final IconReview review;
    final int coverage;
    final int explanation;

    IconPreview(Resources resources, Bitmap source) {
        original = source;
        Drawable input = new BitmapDrawable(resources, original);
        Drawable adapted = CircleNormalizer.adapt(input);
        if (!(adapted instanceof AdaptiveIconDrawable)) throw new IllegalArgumentException("Empty artwork");
        layers = (AdaptiveIconDrawable) adapted;
        launcher = render(layers, SIZE);
        round = circular(launcher);
        Drawable status = StatusIconNormalizer.adapt(input, resources);
        Bitmap mask = render(status, 256);
        glyph = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888);
        new Canvas(glyph).drawBitmap(mask, 0, 0, tint(Color.WHITE));
        mask.recycle();

        int[] row = new int[256];
        long alpha = 0;
        for (int y = 0; y < 256; y++) {
            glyph.getPixels(row, 0, 256, 0, y, 256, 1);
            for (int color : row) alpha += color >>> 24;
        }
        coverage = Math.round(100f * alpha / (255 * 256 * 256));
        explanation = status != input ? R.string.extracted
                : coverage == 100 ? R.string.opaque : R.string.original_shape;
        review = new IconReview(resources, this);
    }

    Bitmap desktop(boolean circular, boolean fit) {
        if (fit) return review.desktop(circular);
        return circular ? round : launcher;
    }

    static Bitmap circular(Bitmap launcher) {
        Bitmap result = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        Paint circle = new Paint(Paint.ANTI_ALIAS_FLAG);
        circle.setShader(new BitmapShader(launcher, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(result).drawCircle(SIZE / 2f, SIZE / 2f, SIZE / 2f, circle);
        return result;
    }

    static Paint tint(int color) {
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setColorFilter(new PorterDuffColorFilter(color, PorterDuff.Mode.SRC_IN));
        return paint;
    }

    static Bitmap render(Drawable drawable, int size) {
        Bitmap image = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        DrawableRasterizer.draw(drawable, new Canvas(image), new Rect(0, 0, size, size));
        return image;
    }
}
