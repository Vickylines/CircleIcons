package com.yusd.circleicons;

import static org.junit.Assert.assertNotSame;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.os.Debug;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import org.junit.Test;

/** Repeatable CPU and ART allocation sample, never a speed gate for CI hosts. */
public final class NormalizationBenchmark {
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();

    @Test public void statusIconBatches() throws Exception {
        int[][] colors = {{0xffd53945, 0xffffffff}, {0xffffffff, 0xff111111}, {0xff223452, 0xffffcf61}};
        Drawable[] samples = new Drawable[colors.length];
        Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < samples.length; i++) {
            Bitmap image = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(image);
            canvas.drawColor(colors[i][0]);
            brush.setColor(colors[i][1]);
            canvas.drawCircle(60, 63, 31, brush);
            samples[i] = new BitmapDrawable(context.getResources(), image);
        }
        for (int i = 0; i < 4; i++) batch(samples);
        long[] times = new long[15], bytes = new long[times.length];
        for (int i = 0; i < times.length; i++) {
            long memory = allocated();
            long start = SystemClock.elapsedRealtimeNanos();
            batch(samples);
            times[i] = SystemClock.elapsedRealtimeNanos() - start;
            bytes[i] = allocated() - memory;
        }
        Arrays.sort(times);
        Arrays.sort(bytes);
        String json = String.format(Locale.ROOT,
                "{\"api\":%d,\"iconsPerBatch\":12,\"warmup\":4,\"batches\":15,"
                + "\"medianBatchMs\":%.3f,\"medianArtBytesPerIcon\":%d}",
                android.os.Build.VERSION.SDK_INT, times[7] / 1e6, bytes[7] / 12);
        try (FileOutputStream stream = new FileOutputStream(new File(context.getFilesDir(), "normalization.json"))) {
            stream.write(json.getBytes(StandardCharsets.UTF_8));
        }
    }

    private void batch(Drawable[] samples) {
        for (int n = 0; n < 4; n++) for (Drawable input : samples) {
            assertNotSame(input, StatusIconNormalizer.adapt(input, context.getResources()));
        }
    }

    private static long allocated() {
        return Long.parseLong(Debug.getRuntimeStat("art.gc.bytes-allocated"));
    }
}
