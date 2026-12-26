package com.yusd.circleicons;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;

/** Repairs opaque artwork; SystemUI still owns the wallpaper/light/dark tint. */
public final class StatusIconNormalizer {
    private static final int SIZE = 128;

    public static Drawable adapt(Drawable original, Resources resources) {
        if (DrawableRasterizer.isDynamic(original)) return original;
        Bitmap flat = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        DrawableRasterizer.draw(original, new Canvas(flat), new Rect(0, 0, SIZE, SIZE));
        int[] pixels = new int[SIZE * SIZE];
        flat.getPixels(pixels, 0, SIZE, 0, 0, SIZE, SIZE);
        PlateMask.Result mode = PlateMask.extract(pixels, SIZE);
        if (mode == PlateMask.Result.KEEP) {
            flat.recycle();
            return original;
        }
        int size = Math.round(24 * resources.getDisplayMetrics().density);
        int width = original.getIntrinsicWidth() > 0 ? original.getIntrinsicWidth() : size;
        int height = original.getIntrinsicHeight() > 0 ? original.getIntrinsicHeight() : size;
        float scale = Math.min(1f, 256f / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
        Bitmap result = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        result.setDensity(resources.getDisplayMetrics().densityDpi);
        Canvas canvas = new Canvas(result);
        if (mode == PlateMask.Result.MASK) {
            flat.setPixels(pixels, 0, SIZE, 0, 0, SIZE, SIZE);
            canvas.drawBitmap(flat, null, new Rect(0, 0, width, height), new Paint(Paint.FILTER_BITMAP_FLAG));
        } else {
            AdaptiveIconDrawable adaptive = (AdaptiveIconDrawable) CircleNormalizer.adapt(
                    new BitmapDrawable(resources, flat));
            Drawable mono = new MonochromeIconFactory(96).wrap(adaptive);
            mono.setBounds(0, 0, width, height);
            mono.draw(canvas);
        }
        flat.recycle();
        return new BitmapDrawable(resources, result);
    }
}
