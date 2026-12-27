package com.yusd.circleicons;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.net.Uri;
import android.util.SparseArray;
import com.yusd.circleicons.IconAsset.Density;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Stream one file at a time to the document provider. Original image metadata never enters the archive. */
final class ResourcePack {
    final Bitmap desktop;
    private final IconPreview source;
    private final Bitmap foreground;
    private final SparseArray<Bitmap> notifications = new SparseArray<>();

    ResourcePack(IconPreview source, boolean circular, boolean fit, NotificationChoices corrections) {
        this.source = source;
        desktop = source.desktop(circular, fit);
        foreground = fit ? source.review.foreground : null;
        // Snapshot the chosen images before the worker opens the document.
        for (Density d : Density.values()) notifications.put(d.side, selected(d, corrections));
    }

    private Bitmap selected(Density d, NotificationChoices corrections) {
        NotificationTile tile = source.review.notifications.get(d);
        return corrections.used(d) ? tile.suggested : tile.original;
    }

    // The preview owns immutable bitmaps. An undo selects the same objects as the last export.
    boolean matches(boolean circular, boolean fit, NotificationChoices corrections) {
        if (desktop != source.desktop(circular, fit)) return false;
        for (Density d : Density.values()) {
            if (notifications.get(d.side) != selected(d, corrections)) return false;
        }
        return true;
    }

    void save(ContentResolver files, Uri target) throws IOException {
        OutputStream out = files.openOutputStream(target, "wt");
        if (out == null) throw new IOException("Could not open ZIP document");
        try (ZipOutputStream archive = new ZipOutputStream(out)) {
            archive.setLevel(Deflater.NO_COMPRESSION);
            for (IconAsset asset : IconAsset.files()) {
                ZipEntry entry = new ZipEntry(asset.path);
                entry.setTime(315532800000L);
                archive.putNextEntry(entry);
                if (asset.kind == IconAsset.Kind.TEXT) {
                    archive.write(asset.text.getBytes(StandardCharsets.UTF_8));
                } else {
                    Bitmap image = render(asset);
                    try {
                        if (!image.compress(Bitmap.CompressFormat.PNG, 100, archive))
                            throw new IOException("Could not encode " + asset.path);
                    } finally {
                        image.recycle();
                    }
                }
                archive.closeEntry();
            }
        }
    }

    private Bitmap render(IconAsset asset) {
        int size = asset.size;
        switch (asset.kind) {
            case LAUNCHER:
                return Bitmap.createScaledBitmap(desktop, size, size, true);
            case NOTIFICATION:
                return notifications.get(size).copy(Bitmap.Config.ARGB_8888, false);
            case BACKGROUND:
                return IconPreview.render(source.layers.getBackground(), size);
            case FOREGROUND:
                if (foreground != null) return foreground.copy(Bitmap.Config.ARGB_8888, false);
                return IconPreview.render(source.layers.getForeground(), size);
            case THEMED:
                Bitmap layer = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
                // Keep the mark within the inner 72 dp of the 108 dp layer.
                int mark = Math.round(size * (2f / 3f) * .88f);
                float offset = (size - mark) / 2f;
                Canvas canvas = new Canvas(layer);
                canvas.translate(offset, offset);
                canvas.scale((float) mark / source.glyph.getWidth(), (float) mark / source.glyph.getHeight());
                canvas.drawBitmap(source.glyph, 0, 0, new Paint(Paint.FILTER_BITMAP_FLAG));
                return layer;
            default: throw new IllegalArgumentException(asset.path);
        }
    }
}
