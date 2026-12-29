package com.yusd.circleicons;

import static org.junit.Assert.*;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import androidx.test.platform.app.InstrumentationRegistry;
import com.yusd.circleicons.IconAsset.Density;
import com.yusd.circleicons.lab.R;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.ZipFile;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import org.junit.After;
import org.junit.Before;

/** Drive the standalone lab through its actual controls. */
public abstract class LabFixture {
    final Instrumentation driver = InstrumentationRegistry.getInstrumentation();
    final Context target = driver.getTargetContext();
    LabActivity activity;

    void waitFor(BooleanSupplier condition) {
        long deadline = SystemClock.uptimeMillis() + 8000;
        AtomicBoolean result = new AtomicBoolean();
        do {
            driver.runOnMainSync(() -> result.set(condition.getAsBoolean()));
            if (result.get()) return;
            SystemClock.sleep(24);
        } while (SystemClock.uptimeMillis() < deadline);
        fail("Timed out waiting for the preview");
    }

    boolean ready() {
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

    View item(int id, int index) {
        View view = ((ViewGroup) activity.findViewById(id)).getChildAt(index);
        return id == R.id.samples ? ((ViewGroup) view).getChildAt(0) : view;
    }

    void select(int id, int index) {
        driver.runOnMainSync(() -> assertTrue(item(id, index).performClick()));
        waitFor(() -> ready() && item(id, index).isSelected());
    }

    void recreate() {
        Instrumentation.ActivityMonitor monitor = driver.addMonitor(LabActivity.class.getName(), null, false);
        try {
            driver.runOnMainSync(activity::recreate);
            Activity reopened = driver.waitForMonitorWithTimeout(monitor, 6000);
            assertNotNull(reopened);
            activity = (LabActivity) reopened;
        } finally {
            driver.removeMonitor(monitor);
        }
    }

    Rect visibleBounds(View view) {
        Rect bounds = new Rect();
        assertTrue(view.getGlobalVisibleRect(bounds));
        assertEquals(view.getWidth(), bounds.width());
        assertEquals(view.getHeight(), bounds.height());
        return bounds;
    }

    void completeLabels(View view) {
        if (view.getVisibility() != View.VISIBLE) return;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) completeLabels(group.getChildAt(i));
        }
        if (!(view instanceof TextView)) return;
        TextView text = (TextView) view;
        android.text.Layout layout = text.getLayout();
        String name = text.getText().toString();
        if (name.isEmpty()) return;
        assertNotNull(name, layout);
        int width = text.getWidth() - text.getCompoundPaddingLeft() - text.getCompoundPaddingRight();
        int height = text.getHeight() - text.getCompoundPaddingTop() - text.getCompoundPaddingBottom();
        assertTrue("Height " + name + ": " + height + "/" + layout.getHeight(),
                height + 2 >= layout.getHeight());
        for (int i = 0; i < layout.getLineCount(); i++) {
            assertEquals(name, 0, layout.getEllipsisCount(i));
            assertTrue("Width " + name + ": " + width + "/" + layout.getLineMax(i),
                    width + 2 >= layout.getLineMax(i));
        }
    }

    void orientation(int direction) {
        Instrumentation.ActivityMonitor monitor = driver.addMonitor(LabActivity.class.getName(), null, false);
        try {
            driver.runOnMainSync(() -> activity.setRequestedOrientation(direction));
            Activity next = driver.waitForMonitorWithTimeout(monitor, 8000);
            assertNotNull("Activity rotated", next);
            activity = (LabActivity) next;
            waitFor(this::ready);
        } finally {
            driver.removeMonitor(monitor);
        }
    }

    void document(String action, int button, File file, int resultCode) {
        Intent data = resultCode == Activity.RESULT_OK ? new Intent().setData(Uri.fromFile(file)) : null;
        IntentFilter filter = new IntentFilter(action);
        filter.addCategory(Intent.CATEGORY_OPENABLE);
        try {
            filter.addDataType(button == R.id.contour_save ? "text/csv"
                    : button == R.id.save_pack ? "application/zip" : "image/*");
        } catch (IntentFilter.MalformedMimeTypeException error) {
            throw new AssertionError(error);
        }
        Instrumentation.ActivityMonitor monitor = driver.addMonitor(filter,
                new Instrumentation.ActivityResult(resultCode, data), true);
        try {
            driver.runOnMainSync(() -> {
                View control = button == R.id.contour_save ? activity.contours().findViewById(button)
                        : activity.findViewById(button);
                assertTrue(control.performClick());
            });
            driver.waitForIdleSync();
            assertEquals(action, 1, monitor.getHits());
        } finally {
            driver.removeMonitor(monitor);
        }
    }

    void feedback(int message) {
        waitFor(() -> ready() && ((TextView) activity.findViewById(R.id.feedback)).getText()
                .toString().equals(activity.getString(message)));
    }

    Bitmap resource(ZipFile archive, String path) throws IOException {
        try (InputStream input = archive.getInputStream(archive.getEntry(path))) {
            Bitmap image = BitmapFactory.decodeStream(input);
            assertNotNull(path, image);
            return image;
        }
    }

    static String notification(Density density) {
        return "res/drawable-" + density.directory + "/ic_ci_notification.png";
    }

    void png(String name, Bitmap image) throws IOException {
        try (FileOutputStream out = new FileOutputStream(new File(target.getFilesDir(), name + ".png"))) {
            assertTrue(image.compress(Bitmap.CompressFormat.PNG, 100, out));
        }
    }
}
