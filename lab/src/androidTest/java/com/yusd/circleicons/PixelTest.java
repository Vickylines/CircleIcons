package com.yusd.circleicons;

import static org.junit.Assert.*;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.widget.CheckBox;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.ViewAnimator;

import com.yusd.circleicons.IconAsset.Density;
import com.yusd.circleicons.lab.R;

import java.io.File;
import java.io.IOException;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicReference;
import java.util.zip.ZipFile;

import org.junit.Test;

public final class PixelTest extends LabFixture {
    private void awaitDialog() {
        waitFor(() -> activity.inspector() != null && activity.inspector().isShowing()
                && activity.inspector().findViewById(R.id.pixel_before).getWidth() > 0);
    }

    private void open() {
        driver.runOnMainSync(() -> {
            View button = activity.findViewById(R.id.inspect_pixels);
            assertTrue(button.isShown() && button.isEnabled());
            assertTrue(button.performClick());
        });
        awaitDialog();
    }

    private void press(int id) {
        driver.runOnMainSync(() -> assertTrue(activity.inspector().findViewById(id).performClick()));
        driver.waitForIdleSync();
    }

    private String label(int id) {
        return ((TextView) activity.inspector().findViewById(id)).getText().toString();
    }

    private void checkCell(NotificationTile tile, int x, int y) {
        driver.runOnMainSync(() -> {
            assertEquals(activity.getString(R.string.pixel_point, x, y), label(R.id.pixel_coords));
            assertEquals(activity.getString(R.string.pixel_old, " ", tile.original.getPixel(x, y) >>> 24),
                    label(R.id.pixel_before_alpha));
            assertEquals(activity.getString(R.string.pixel_new, " ", tile.suggested.getPixel(x, y) >>> 24),
                    label(R.id.pixel_after_alpha));
        });
    }

    private void toggle(int id) {
        driver.runOnMainSync(() -> {
            CheckBox option = activity.inspector().findViewById(id);
            assertTrue(option.isShown() && option.isEnabled());
            boolean active = option.isChecked();
            option.performClick();
            assertEquals(!active, option.isChecked());
        });
        driver.waitForIdleSync();
    }

    private void checkMask(int id, Bitmap source) {
        driver.runOnMainSync(() -> {
            PixelDialog dialog = activity.inspector();
            assertTrue(((CheckBox) dialog.findViewById(R.id.pixel_mask)).isChecked());
            View grid = dialog.findViewById(id);
            int width = grid.getWidth();
            Bitmap bitmap = Bitmap.createBitmap(width, width, Bitmap.Config.ARGB_8888);
            grid.draw(new Canvas(bitmap));
            int cell = (width - Math.round(12 * grid.getResources().getDisplayMetrics().density)) / 11;
            int first = (width - 11 * cell) / 2 + cell / 2;
            Bundle position = dialog.position();
            int left = position.getInt("left"), top = position.getInt("top");
            for (int y = 0; y < 11; y++) {
                for (int x = 0; x < 11; x++) {
                    int opacity = source.getPixel(left + x, top + y) >>> 24;
                    int actual = bitmap.getPixel(first + x * cell, first + y * cell);
                    assertEquals(opacity >= 128 ? 0xffffffff : 0xff1c2a30, actual);
                }
            }
            bitmap.recycle();
        });
    }

    private void drag(int id, float start, float end) {
        driver.runOnMainSync(() -> {
            View grid = activity.inspector().findViewById(id);
            long time = SystemClock.uptimeMillis();
            for (int cmd : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP}) {
                float at = (cmd == MotionEvent.ACTION_DOWN ? start : end) * grid.getWidth();
                MotionEvent e = MotionEvent.obtain(time, time, cmd, at, at, 0);
                assertTrue(grid.dispatchTouchEvent(e));
                e.recycle();
            }
        });
    }

    private void capture(String name) throws IOException {
        driver.waitForIdleSync();
        AtomicReference<Bitmap> result = new AtomicReference<>();
        driver.runOnMainSync(() -> {
            View root = activity.inspector().findViewById(R.id.inspection_root);
            completeLabels(root);
            Bitmap shot = Bitmap.createBitmap(root.getWidth(), root.getHeight(), Bitmap.Config.ARGB_8888);
            root.jumpDrawablesToCurrentState();
            root.draw(new Canvas(shot));
            result.set(shot);
        });
        png(name, result.get());
    }

    private IconReview review(Samples sample) {
        select(R.id.samples, sample.ordinal());
        select(R.id.modes, 1);
        return new IconPreview(target.getResources(), sample.draw(IconPreview.SIZE)).review;
    }

    @Test public void tapDragAndArrowsInspectTheSamePixelInBothImages() throws IOException {
        driver.runOnMainSync(() -> assertFalse(activity.findViewById(R.id.inspect_pixels).isShown()));
        IconReview review = review(Samples.ORBIT);
        for (Density d : Density.values()) {
            select(R.id.densities, d.ordinal());
            NotificationTile tile = review.notifications.get(d);
            open();
            int[] points = GlyphRegions.locate(tile.proof.before.flags,
                    IconReview.alpha(tile.original), IconReview.alpha(tile.suggested));
            for (int point : points) {
                checkCell(tile, point % d.side, point / d.side);
                if (points.length > 1) press(R.id.pixel_next);
            }
            if (points.length > 1) {
                press(R.id.pixel_prev);
                int last = points[points.length - 1];
                checkCell(tile, last % d.side, last / d.side);
                press(R.id.pixel_next);
            }
            if (d == Density.MDPI || d == Density.XXXHDPI) capture("pixels-" + d.side);
            toggle(R.id.pixel_mask);
            checkMask(R.id.pixel_before, tile.original);
            checkMask(R.id.pixel_after, tile.suggested);
            if (d == Density.XXXHDPI) capture("pixels-mask");
            toggle(R.id.pixel_mask);
            drag(R.id.pixel_map, .5f, 1f);
            checkCell(tile, d.side - 1, d.side - 1);
            drag(R.id.pixel_before, 0, 0);
            checkCell(tile, d.side - 11, d.side - 11);
            drag(R.id.pixel_after, .5f, .5f);
            checkCell(tile, d.side - 6, d.side - 6);
            drag(R.id.pixel_map, .5f, 0);
            checkCell(tile, 0, 0);
            driver.runOnMainSync(() -> {
                View grid = activity.inspector().findViewById(R.id.pixel_after);
                for (int code : new int[]{KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT,
                        KeyEvent.KEYCODE_DPAD_DOWN}) {
                    assertTrue(grid.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code)));
                    grid.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
                }
            });
            checkCell(tile, 1, 1);
            if (points.length != 0) {
                press(R.id.pixel_next);
                checkCell(tile, points[0] % d.side, points[0] / d.side);
            }
            press(R.id.pixel_done);
            driver.runOnMainSync(() -> assertFalse(((CheckBox) activity.findViewById(R.id.correct_small)).isChecked()));
        }
    }

    private static int change(NotificationTile tile, int side, int index) {
        int x = index % side, y = index / side;
        return Math.abs((tile.original.getPixel(x, y) >>> 24) - (tile.suggested.getPixel(x, y) >>> 24));
    }

    @Test public void inspectEveryChangedPixelAndRestoreEachRouteAfterRecreation() throws IOException {
        for (Samples sample : new Samples[]{Samples.ORBIT, Samples.FILM, Samples.TICKET}) {
            IconReview item = review(sample);
            for (Density d : Density.values()) {
                NotificationTile tile = item.notifications.get(d);
                if (!tile.proof.improved()) continue;
                java.util.List<Integer> sorted = new java.util.ArrayList<>();
                for (int i = 0; i < d.side * d.side; i++) {
                    if (change(tile,d.side,i) > 0) sorted.add(i);
                }
                if (sorted.size() < 2) continue;
                sorted.sort((a,b) -> change(tile,d.side,b) - change(tile,d.side,a));
                select(R.id.densities, d.ordinal());
                open();
                String firstRegion = label(R.id.pixel_coords);
                toggle(R.id.pixel_edits);
                for (int i : sorted) {
                    checkCell(tile, i % d.side, i / d.side);
                    press(R.id.pixel_next);
                }
                press(R.id.pixel_prev);
                int last = sorted.get(sorted.size() - 1);
                checkCell(tile, last % d.side, last / d.side);
                toggle(R.id.pixel_mask);
                recreate();
                awaitDialog();
                checkCell(tile, last % d.side, last / d.side);
                driver.runOnMainSync(() -> {
                    CheckBox mode = activity.inspector().findViewById(R.id.pixel_edits);
                    assertTrue(mode.isChecked());
                    assertEquals(activity.getString(R.string.pixel_edits, sorted.size()), mode.getText().toString());
                });
                capture("pixel-edits");
                toggle(R.id.pixel_edits);
                assertEquals(firstRegion, label(R.id.pixel_coords));
                toggle(R.id.pixel_edits);
                checkCell(tile, last % d.side, last / d.side);
                press(R.id.pixel_done);
                return;
            }
        }
        fail("Expected at least one multi-pixel repair among the three samples");
    }

    @Test public void rotateAndRecreateThenExportTheInspectedSize() throws IOException {
        IconReview review = review(Samples.ORBIT);
        Density density = Density.MDPI;
        for (Density d : Density.values()) if (review.notifications.get(d).proof.improved()) density = d;
        NotificationTile tile = review.notifications.get(density);
        assertTrue(tile.proof.improved());
        select(R.id.densities, density.ordinal());
        open();
        drag(R.id.pixel_map, .25f, .504f);
        drag(R.id.pixel_before, 0, 0);
        int cell = density.side / 2 - 5;
        checkCell(tile, cell, cell);
        toggle(R.id.pixel_mask);
        recreate();
        awaitDialog();
        checkCell(tile, cell, cell);
        driver.runOnMainSync(() -> {
            Bundle position = activity.inspector().position();
            assertEquals(cell, position.getInt("left"));
            assertEquals(cell, position.getInt("top"));
        });
        boolean portrait = activity.getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT;
        int landscape = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
        int upright = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        orientation(portrait ? landscape : upright);
        awaitDialog();
        checkCell(tile, cell, cell);
        checkMask(R.id.pixel_before, tile.original);
        checkMask(R.id.pixel_after, tile.suggested);
        capture("pixels-rotated");
        press(R.id.pixel_apply);
        orientation(portrait ? upright : landscape);
        driver.runOnMainSync(() -> {
            activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            assertNull(activity.inspector());
            assertTrue(((CheckBox) activity.findViewById(R.id.correct_small)).isChecked());
        });
        File file = new File(target.getFilesDir(), "pixel-selection.zip");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, file, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        try (ZipFile zip = new ZipFile(file)) {
            for (Density d : Density.values()) {
                Bitmap image = resource(zip, notification(d));
                Bitmap expected = d == density ? tile.suggested : review.notifications.get(d).original;
                assertTrue(d.directory, image.sameAs(expected));
                image.recycle();
            }
        }
        open();
        press(R.id.pixel_apply);
        driver.runOnMainSync(() -> assertFalse(((CheckBox) activity.findViewById(R.id.correct_small)).isChecked()));
    }

    @Test public void intactIconAllowsInspectionWithoutOfferingAnEdit() {
        NotificationTile tile = review(Samples.CLOUD).notifications.get(Density.MDPI);
        assertTrue(tile.proof.before.intact());
        open();
        checkCell(tile, 12, 12);
        driver.runOnMainSync(() -> {
            assertNull(activity.inspector().findViewById(R.id.pixel_apply));
            assertFalse(activity.inspector().findViewById(R.id.pixel_next).isShown());
        });
        drag(R.id.pixel_map, .5f, 1f);
        checkCell(tile, 23, 23);
        press(R.id.pixel_map);
        checkCell(tile, 12, 12);
        press(R.id.pixel_done);
    }

    private Rect checkReason(int expected) {
        AtomicReference<Rect> position = new AtomicReference<>();
        driver.runOnMainSync(() -> {
            ViewAnimator reasons = activity.inspector().findViewById(R.id.pixel_reason);
            TextView label = (TextView) reasons.getCurrentView();
            assertEquals(activity.getString(expected), label.getText().toString());
            assertTrue(label.isShown());
            position.set(visibleBounds(reasons));
        });
        return position.get();
    }

    private Rect checkAction() {
        AtomicReference<Rect> position = new AtomicReference<>();
        driver.runOnMainSync(() -> {
            PixelDialog dialog = activity.inspector();
            View action = dialog.findViewById(R.id.pixel_apply);
            assertTrue(action.isEnabled());
            for (int id : new int[]{R.id.pixel_before_alpha, R.id.pixel_after_alpha}) {
                TextView value = dialog.findViewById(id);
                assertEquals(value.getText().toString(), 2, value.getLineCount());
            }
            for (int id : new int[]{R.id.pixel_mask, R.id.pixel_edits}) {
                TextView control = dialog.findViewById(id);
                assertEquals(control.getText().toString(), 1, control.getLineCount());
            }
            Rect bounds = visibleBounds(action);
            ScrollView panel = dialog.findViewById(R.id.pixel_scroll);
            assertTrue(visibleBounds(panel).bottom <= bounds.top);
            position.set(bounds);
        });
        return position.get();
    }

    @Test public void largeTextCanReadTheMapAndTheCaptions() throws IOException {
        checkLargeText(1.7f, "pixels-");
        checkLargeText(2f, "zoom-");
    }

    private void checkLargeText(float size, String prefix) throws IOException {
        LabRunner fixture = (LabRunner) driver;
        try {
            review(Samples.ORBIT);
            for (Locale language : new Locale[]{Locale.US, Locale.SIMPLIFIED_CHINESE}) {
                fixture.compact(language, language == Locale.US);
                fixture.preview.fontScale = size;
                recreate();
                waitFor(this::ready);
                open();
                Rect initial = checkAction();
                Rect caption = checkReason(R.string.pixel_lost);
                capture(prefix + language.getLanguage());
                toggle(R.id.pixel_edits);
                assertEquals(initial, checkAction());
                toggle(R.id.pixel_edits);
                drag(R.id.pixel_map, .5f, 1f);
                capture(prefix + language.getLanguage() + "-free");
                assertEquals(caption, checkReason(R.string.pixel_equal));
                assertEquals(initial, checkAction());
                driver.runOnMainSync(() -> {
                    ScrollView panel = activity.inspector().findViewById(R.id.pixel_scroll);
                    panel.scrollTo(0, panel.getChildAt(0).getHeight());
                });
                driver.waitForIdleSync();
                assertEquals(initial, checkAction());
                press(R.id.pixel_done);
            }
        } finally {
            fixture.preview = null;
        }
    }
}
