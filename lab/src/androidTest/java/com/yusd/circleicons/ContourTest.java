package com.yusd.circleicons;

import static org.junit.Assert.*;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.widget.CheckBox;
import android.widget.SeekBar;
import android.widget.TextView;

import com.yusd.circleicons.IconAsset.Density;
import com.yusd.circleicons.lab.R;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicReference;
import java.util.zip.ZipFile;
import org.junit.Test;

public final class ContourTest extends LabFixture {
    private void awaitChart() {
        waitFor(() -> activity.contours() != null && activity.contours().isShowing()
                && activity.contours().findViewById(R.id.contour_seek) != null
                && activity.contours().findViewById(R.id.contour_seek).getWidth() > 0);
        driver.waitForIdleSync();
    }

    private void open() {
        driver.runOnMainSync(() -> assertTrue(activity.findViewById(R.id.open_contours).performClick()));
        awaitChart();
    }

    private void press(int id) {
        driver.runOnMainSync(() -> {
            View button = activity.contours().findViewById(id);
            assertTrue(button.isEnabled() && button.performClick());
        });
        driver.waitForIdleSync();
    }

    private void capture(String file) throws IOException {
        AtomicReference<Bitmap> image = new AtomicReference<>();
        driver.runOnMainSync(() -> {
            View root = activity.contours().findViewById(R.id.contour_root);
            completeLabels(root);
            SeekBar slider = bar();
            float unit = slider.getResources().getDisplayMetrics().density;
            assertTrue("The slider needs a full touch target", slider.getHeight() >= 48 * unit);
            Bitmap track = Bitmap.createBitmap(slider.getWidth(), slider.getHeight(), Bitmap.Config.ARGB_8888);
            slider.jumpDrawablesToCurrentState();
            slider.draw(new Canvas(track));
            int green = 0, hatching = 0, marker = 0;
            for (int y = 0; y < track.getHeight(); y += 2) for (int x = 0; x < track.getWidth(); x++) {
                int pixel = track.getPixel(x, y);
                if (pixel == 0xff187165) green++;
                if (pixel == 0xfff3c58d || pixel == 0xff8a4718) hatching++;
                if (pixel == 0xff14292d) marker++;
            }
            assertTrue("Draw both bands", (green + hatching) * 8 > track.getWidth() * track.getHeight());
            assertTrue("Draw the opacity marker", marker > 0);
            root.jumpDrawablesToCurrentState();
            Bitmap shot = Bitmap.createBitmap(root.getWidth(), root.getHeight(), Bitmap.Config.ARGB_8888);
            root.draw(new Canvas(shot));
            image.set(shot);
        });
        png(file, image.get());
    }

    private SeekBar bar() {
        return activity.contours().findViewById(R.id.contour_seek);
    }

    private void label(int id, int string, int count) {
        TextView text = activity.contours().findViewById(id);
        assertEquals(activity.getString(string, count), text.getText().toString());
    }

    private void verify(ContourScale chart, int level) {
        driver.runOnMainSync(() -> {
            assertEquals(level, bar().getProgress());
            assertEquals(level, activity.contours().threshold());
            label(R.id.contour_level, R.string.contour_level, level);
            label(R.id.contour_master_parts, R.string.contour_parts, chart.master.parts(level));
            label(R.id.contour_master_holes, R.string.contour_holes, chart.master.holes(level));
            label(R.id.contour_before_parts, R.string.contour_parts, chart.before.parts(level));
            label(R.id.contour_before_holes, R.string.contour_holes, chart.before.holes(level));
            label(R.id.contour_after_parts, R.string.contour_parts, chart.after.parts(level));
            label(R.id.contour_after_holes, R.string.contour_holes, chart.after.holes(level));
            assertEquals(chart.first(level) > 1, activity.contours().findViewById(R.id.contour_prev).isEnabled());
            assertEquals(chart.last(level) < 255, activity.contours().findViewById(R.id.contour_next).isEnabled());
        });
    }

    private IconReview review() {
        select(R.id.samples, Samples.ORBIT.ordinal());
        select(R.id.modes, 1);
        return new IconPreview(target.getResources(), Samples.ORBIT.draw(IconPreview.SIZE)).review;
    }

    @Test public void compareAllSizesWithoutChangingExports() throws IOException {
        driver.runOnMainSync(() -> assertFalse(activity.findViewById(R.id.open_contours).isShown()));
        IconReview review = review();
        for (Density density : Density.values()) {
            select(R.id.densities, density.ordinal());
            NotificationTile tile = review.notifications.get(density);
            ContourScale chart = tile.contours();
            assertEquals(tile.proof.parts, chart.master.parts(128));
            assertEquals(tile.proof.holes, chart.master.holes(128));
            assertEquals(tile.proof.after.parts, chart.after.parts(128));
            assertEquals(tile.proof.after.holes, chart.after.holes(128));
            open();
            verify(chart, 128);
            if (density == Density.MDPI) capture("contours-24");
            if (chart.first(128) > 1) {
                press(R.id.contour_prev);
                verify(chart, chart.first(128) - 1);
                press(R.id.contour_next);
                verify(chart, chart.first(128));
            }
            for (int level : new int[]{1, 63, 115, 116, 127, 128, 129, 200, 255}) {
                driver.runOnMainSync(() -> bar().setProgress(level));
                verify(chart, level);
            }
            press(R.id.contour_reset);
            verify(chart, 128);
            press(R.id.contour_close);
            waitFor(() -> activity.contours() == null);
            driver.runOnMainSync(() -> assertFalse(((CheckBox) activity.findViewById(R.id.correct_small)).isChecked()));
        }
        File pack = new File(target.getFilesDir(), "contour-project.zip");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, pack, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        try (ZipFile zip = new ZipFile(pack)) {
            for (Density d : Density.values()) {
                Bitmap exported = resource(zip, notification(d));
                assertTrue(exported.sameAs(review.notifications.get(d).original));
            }
        }
    }

    @Test public void dragKeyboardRotateAndExport() throws IOException {
        IconReview review = review();
        NotificationTile tile = review.notifications.get(Density.MDPI);
        ContourScale chart = tile.contours();
        open();
        driver.runOnMainSync(() -> {
            SeekBar seek = bar();
            long start = SystemClock.uptimeMillis();
            float x = seek.getWidth() / 2f, y = seek.getHeight() / 2f;
            for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP}) {
                MotionEvent event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, x, y, 0);
                assertTrue(seek.dispatchTouchEvent(event));
                event.recycle();
                x = 1;
            }
            assertEquals(1, seek.getProgress());
            assertTrue(seek.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_RIGHT)));
        });
        driver.waitForIdleSync();
        verify(chart, 2);
        driver.runOnMainSync(() -> bar().setProgress(116));
        boolean portrait = target.getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT;
        int landscape = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE, upright = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        orientation(portrait ? landscape : upright);
        awaitChart();
        verify(chart, 116);
        capture("contours-rotated");
        orientation(portrait ? upright : landscape);
        awaitChart();
        verify(chart, 116);
        File csv = new File(target.getFilesDir(), "contour-check.csv");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.contour_save, csv, Activity.RESULT_CANCELED);
        verify(chart, 116);
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.contour_save, csv, Activity.RESULT_OK);
        feedback(R.string.contour_saved);
        verify(chart, 116);
        String[] rows = new String(Files.readAllBytes(csv.toPath()), StandardCharsets.UTF_8).split("\r\n");
        assertEquals(256, rows.length);
        assertTrue(rows[0].startsWith("\ufeff"));
        assertEquals(7, rows[0].split(",").length);
        assertTrue(rows[0].contains("24 px"));
        for (int level = 1; level <= 255; level++) {
            StringBuilder expected = new StringBuilder(Integer.toString(level));
            for (ContourScale.Layer layer : new ContourScale.Layer[]{chart.master, chart.before, chart.after})
                expected.append(',').append(layer.parts(level)).append(',').append(layer.holes(level));
            assertEquals(expected.toString(), rows[level]);
        }
        press(R.id.contour_close);
    }

    @Test public void countLabelsStayVisibleWithLargeText() throws IOException {
        review();
        LabRunner fixture = (LabRunner) driver;
        try {
            for (Locale language : new Locale[]{Locale.US, Locale.SIMPLIFIED_CHINESE}) {
                fixture.compact(language, language == Locale.US);
                recreate();
                waitFor(this::ready);
                open();
                capture("contours-" + language.getLanguage());
                driver.runOnMainSync(() -> bar().setProgress(255));
                driver.waitForIdleSync();
                driver.runOnMainSync(() -> completeLabels(activity.contours().findViewById(R.id.contour_root)));
                press(R.id.contour_close);
            }
        } finally {
            fixture.preview = null;
        }
    }
}
