package com.yusd.circleicons;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.Animatable;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.DrawableWrapper;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.LevelListDrawable;
import android.graphics.drawable.StateListDrawable;
import android.graphics.drawable.Drawable;

final class DrawableRasterizer {
    static boolean isDynamic(Drawable drawable) {
        if (drawable instanceof Animatable || drawable instanceof LevelListDrawable
                || drawable instanceof StateListDrawable) return true;
        if (drawable instanceof DrawableWrapper)
            return isDynamic(((DrawableWrapper) drawable).getDrawable());
        if (drawable instanceof AdaptiveIconDrawable) {
            AdaptiveIconDrawable adaptive = (AdaptiveIconDrawable) drawable;
            return isDynamic(adaptive.getBackground()) || isDynamic(adaptive.getForeground());
        }
        if (drawable instanceof LayerDrawable) {
            LayerDrawable layers = (LayerDrawable) drawable;
            for (int i = 0; i < layers.getNumberOfLayers(); i++)
                if (isDynamic(layers.getDrawable(i))) return true;
        }
        return false;
    }

    static void draw(Drawable original, Canvas canvas, Rect target) {
        // Icon.loadDrawable may return a hardware bitmap even though normalization uses a software canvas.
        if (original instanceof BitmapDrawable
                && ((BitmapDrawable) original).getBitmap().getConfig() == Bitmap.Config.HARDWARE) {
            BitmapDrawable bitmap = (BitmapDrawable) original;
            Bitmap software = bitmap.getBitmap().copy(Bitmap.Config.ARGB_8888, false);
            canvas.drawBitmap(software, null, target, bitmap.getPaint());
            software.recycle();
            return;
        }
        Rect previous = new Rect(original.getBounds());
        try {
            original.setBounds(target);
            original.draw(canvas);
        } finally {
            original.setBounds(previous);
        }
    }
}
