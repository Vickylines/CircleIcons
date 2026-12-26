package com.yusd.circleicons;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.graphics.Paint;
import androidx.exifinterface.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** Reads and writes a single document chosen by the user. */
final class ImageFiles {
    static Bitmap open(ContentResolver files, Uri uri) throws IOException {
        int size = IconPreview.SIZE;
        Bitmap decoded;
        Matrix transform = new Matrix();
        if (Build.VERSION.SDK_INT >= 28) {
            decoded = ImageDecoder.decodeBitmap(ImageDecoder.createSource(files, uri), (decoder, info, source) -> {
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                int edge = Math.max(info.getSize().getWidth(), info.getSize().getHeight());
                decoder.setTargetSampleSize(Math.max(1, edge / size));
            });
        } else {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            try (InputStream in = files.openInputStream(uri)) {
                BitmapFactory.decodeStream(in, null, options);
            }
            int edge = Math.max(options.outWidth, options.outHeight);
            options.inSampleSize = 1;
            while (edge / options.inSampleSize >= size * 2) options.inSampleSize *= 2;
            options.inJustDecodeBounds = false;
            try (InputStream in = files.openInputStream(uri)) {
                decoded = BitmapFactory.decodeStream(in, null, options);
            }
            if (decoded == null) throw new IOException("Image decoding failed");
            if ("image/jpeg".equals(files.getType(uri))) {
                try (InputStream in = files.openInputStream(uri)) {
                    int orientation = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
                    switch (orientation) {
                        case 2: transform.setScale(-1, 1); break;
                        case 3: transform.setRotate(180); break;
                        case 4: transform.setScale(1, -1); break;
                        case 5: transform.setRotate(90); transform.postScale(-1, 1); break;
                        case 6: transform.setRotate(90); break;
                        case 7: transform.setRotate(270); transform.postScale(-1, 1); break;
                        case 8: transform.setRotate(270); break;
                    }
                }
            }
        }
        Bitmap image = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        float scale = (float) size / Math.max(decoded.getWidth(), decoded.getHeight());
        transform.preTranslate(-decoded.getWidth() * .5f, -decoded.getHeight() * .5f);
        transform.postScale(scale, scale);
        transform.postTranslate(size * .5f, size * .5f);
        new Canvas(image).drawBitmap(decoded, transform, new Paint(Paint.FILTER_BITMAP_FLAG));
        decoded.recycle();
        return image;
    }

    static void save(ContentResolver files, Uri uri, Bitmap bitmap) throws IOException {
        try (OutputStream out = files.openOutputStream(uri, "wt")) {
            if (out == null || !bitmap.compress(Bitmap.CompressFormat.PNG, 100, out))
                throw new IOException("PNG export failed");
        }
    }
}
