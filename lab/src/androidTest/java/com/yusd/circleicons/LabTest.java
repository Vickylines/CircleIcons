package com.yusd.circleicons;

import static org.junit.Assert.*;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import androidx.test.platform.app.InstrumentationRegistry;
import com.yusd.circleicons.lab.R;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

/** Runs against the ordinary user-facing APK, without the system module or its framework. */
public final class LabTest {
    private final Instrumentation driver = InstrumentationRegistry.getInstrumentation();
    private final Context target = driver.getTargetContext();
    private LabActivity activity;

    private void waitFor(BooleanSupplier condition) {
        long deadline = SystemClock.uptimeMillis() + 8000;
        AtomicBoolean result = new AtomicBoolean();
        do {
            driver.runOnMainSync(() -> result.set(condition.getAsBoolean()));
            if (result.get()) return;
            SystemClock.sleep(24);
        } while (SystemClock.uptimeMillis() < deadline);
        fail("Timed out waiting for the preview");
    }

    private boolean ready() {
        return activity.findViewById(R.id.save_notification).isEnabled();
    }

    @Before public void launch() {
        Intent intent = new Intent(target, LabActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        activity = (LabActivity) driver.startActivitySync(intent);
        waitFor(() -> ready() && activity.findViewById(R.id.launcher).getWidth() > 0);
    }

    @After public void close() {
        driver.runOnMainSync(activity::finish);
        driver.waitForIdleSync();
    }

    @Test public void moduleFreeAndPermissionFree() throws Exception {
        PackageInfo info = target.getPackageManager().getPackageInfo(target.getPackageName(),
                PackageManager.GET_PERMISSIONS | PackageManager.GET_PROVIDERS);
        assertEquals("com.yusd.circleicons.lab", info.packageName);
        assertNull(info.requestedPermissions);
        assertNull(info.providers);
        assertTrue(new File(target.getApplicationInfo().sourceDir).isFile());
        try {
            Class.forName("com.yusd.circleicons.IconHook", false, target.getClassLoader());
            fail("Hook classes must stay outside the lab APK");
        } catch (ClassNotFoundException expected) {
            try (java.io.InputStream notice = target.getAssets().open("licenses/NOTICE.txt")) {
                assertTrue(notice.read() >= 0);
            }
        }
    }

    private View item(int id, int index) {
        View view = ((ViewGroup) activity.findViewById(id)).getChildAt(index);
        return id == R.id.samples ? ((ViewGroup) view).getChildAt(0) : view;
    }

    private void select(int id, int index) {
        driver.runOnMainSync(() -> assertTrue(item(id, index).performClick()));
        waitFor(() -> ready() && item(id, index).isSelected());
    }

    @Test public void denseCloudHasVisibleWhiteInkOnADarkPlate() {
        IconPreview cloud = new IconPreview(target.getResources(), Samples.CLOUD.draw(IconPreview.SIZE));
        assertTrue(android.graphics.Color.red(cloud.launcher.getPixel(216, 48)) < 120);
        assertEquals(0xffffffff, cloud.launcher.getPixel(216, 216));
    }

    @Test public void orbitRetainsItsGradientOnTheLauncher() {
        IconPreview orbit = new IconPreview(target.getResources(), Samples.ORBIT.draw(IconPreview.SIZE));
        int a = orbit.launcher.getPixel(90, 90), b = orbit.launcher.getPixel(342, 342);
        assertTrue(android.graphics.Color.red(b) - android.graphics.Color.red(a) > 58);
        int center = android.graphics.Color.red(orbit.launcher.getPixel(216, 216));
        assertTrue("Background shows through the ring", center > 100 && center < 168);
    }

    @Test public void samplesAndTints() throws Exception {
        for (int i = 0; i < Samples.values().length; i++) {
            select(R.id.samples, i);
            String key = Samples.values()[i].name().toLowerCase(java.util.Locale.ROOT);
            IconPreview reference = new IconPreview(target.getResources(), Samples.values()[i].draw(IconPreview.SIZE));
            assertTrue(key + " lost its silhouette " + reference.coverage, reference.coverage > 2 && reference.coverage < 60);
            png(key + "-source", reference.original);
            png(key + "-launcher", reference.launcher);
            png(key + "-round", reference.round);
            png(key + "-glyph", reference.glyph);
            for (int tone = 0; tone < 3; tone++) {
                select(R.id.tones, tone);
                if (tone == i % 3) capture(key);
            }
        }
    }

    @Test public void newActivityRetainsSampleAndTint() {
        select(R.id.samples, 2);
        select(R.id.tones, 1);
        select(R.id.shapes, 1);
        Instrumentation.ActivityMonitor monitor = driver.addMonitor(LabActivity.class.getName(), null, false);
        try {
            driver.runOnMainSync(activity::recreate);
            Activity reopened = driver.waitForMonitorWithTimeout(monitor, 6000);
            assertNotNull(reopened);
            activity = (LabActivity) reopened;
            waitFor(() -> ready() && item(R.id.samples, 2).isSelected() && item(R.id.tones, 1).isSelected()
                    && item(R.id.shapes, 1).isSelected());
        } finally {
            driver.removeMonitor(monitor);
        }
    }

    private void document(String action, int button, File file, int resultCode) {
        Intent data = resultCode == Activity.RESULT_OK ? new Intent().setData(Uri.fromFile(file)) : null;
        IntentFilter filter = new IntentFilter(action);
        filter.addCategory(Intent.CATEGORY_OPENABLE);
        try {
            filter.addDataType("image/*");
        } catch (IntentFilter.MalformedMimeTypeException error) {
            throw new AssertionError(error);
        }
        Instrumentation.ActivityMonitor monitor = driver.addMonitor(filter,
                new Instrumentation.ActivityResult(resultCode, data), true);
        try {
            driver.runOnMainSync(() -> activity.findViewById(button).performClick());
            driver.waitForIdleSync();
            assertEquals(action, 1, monitor.getHits());
        } finally {
            driver.removeMonitor(monitor);
        }
    }

    private void feedback(int message) {
        waitFor(() -> ready() && ((TextView) activity.findViewById(R.id.feedback)).getText()
                .toString().equals(activity.getString(message)));
    }

    @Test public void importCancelAndExportUseActualPixels() throws Exception {
        File input = File.createTempFile("plate", ".png", target.getCacheDir());
        Bitmap image = Samples.ORBIT.draw(1728);
        try (FileOutputStream out = new FileOutputStream(input)) {
            assertTrue(image.compress(Bitmap.CompressFormat.PNG, 100, out));
        }
        image.recycle();
        document(Intent.ACTION_OPEN_DOCUMENT, R.id.open, input, Activity.RESULT_OK);
        waitFor(() -> ready() && !item(R.id.samples, 0).isSelected());
        document(Intent.ACTION_OPEN_DOCUMENT, R.id.open, input, Activity.RESULT_CANCELED);
        driver.runOnMainSync(() -> assertFalse(item(R.id.samples, 0).isSelected()));
        IconPreview reference = new IconPreview(target.getResources(),
                ImageFiles.open(target.getContentResolver(), Uri.fromFile(input)));
        for (int id : new int[]{R.id.save_launcher, R.id.save_notification}) {
            File file = File.createTempFile("export", ".png", target.getCacheDir());
            document(Intent.ACTION_CREATE_DOCUMENT, id, file, Activity.RESULT_OK);
            feedback(R.string.saved);
            Bitmap exported = BitmapFactory.decodeFile(file.getAbsolutePath());
            assertNotNull(exported);
            Bitmap expected = id == R.id.save_launcher ? reference.round : reference.glyph;
            assertTrue("Exported PNG and renderer differ", expected.sameAs(exported));
        }
    }

    @Test public void systemMaskCanBeExportedWithoutRoundClipping() throws Exception {
        select(R.id.shapes, 1);
        File file = File.createTempFile("native", ".png", target.getCacheDir());
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_launcher, file, Activity.RESULT_OK);
        feedback(R.string.saved);
        IconPreview expected = new IconPreview(target.getResources(), Samples.PAPER.draw(IconPreview.SIZE));
        assertTrue(expected.launcher.sameAs(BitmapFactory.decodeFile(file.getAbsolutePath())));
        assertEquals(0, android.graphics.Color.alpha(expected.round.getPixel(12, 12)));
        assertEquals(expected.launcher.getPixel(215, 215), expected.round.getPixel(215, 215));
    }

    @Test public void malformedImageKeepsPreviousResult() throws Exception {
        File empty = File.createTempFile("empty", ".png", target.getCacheDir());
        document(Intent.ACTION_OPEN_DOCUMENT, R.id.open, empty, Activity.RESULT_OK);
        feedback(R.string.bad_image);
        driver.runOnMainSync(() -> assertTrue(item(R.id.samples, 0).isSelected()));
    }

    private void capture(String name) throws IOException {
        driver.waitForIdleSync();
        AtomicReference<Bitmap> shot = new AtomicReference<>();
        driver.runOnMainSync(() -> {
            View scroll = activity.findViewById(R.id.lab_scroll);
            View root = ((ViewGroup) scroll).getChildAt(0);
            Bitmap image = Bitmap.createBitmap(root.getWidth(), root.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(image);
            canvas.drawColor(activity.getColor(R.color.page));
            root.jumpDrawablesToCurrentState();
            root.draw(canvas);
            shot.set(image);
        });
        png(name, shot.get());
    }

    private void png(String name, Bitmap image) throws IOException {
        try (FileOutputStream out = new FileOutputStream(new File(target.getFilesDir(), name + ".png"))) {
            assertTrue(image.compress(Bitmap.CompressFormat.PNG, 100, out));
        }
    }
}
