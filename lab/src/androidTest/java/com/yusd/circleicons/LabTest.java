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
import com.yusd.circleicons.IconAsset.Density;
import com.yusd.circleicons.lab.R;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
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

    @Test public void previewAndCorrectionAreMeasuredOnActualAndroidThumbnails() throws Exception {
        select(R.id.modes, 1);
        int fitted = 0, adjusted = 0;
        StringBuilder counts = new StringBuilder("icon,side,before,after,thinBefore,thinAfter\n");
        for (Samples sample : Samples.values()) {
            select(R.id.samples, sample.ordinal());
            IconPreview art = new IconPreview(target.getResources(), sample.draw(IconPreview.SIZE));
            IconReview result = art.review;
            for (Density d : Density.values()) {
                NotificationTile tile = result.notifications.get(d);
                Bitmap expected = Bitmap.createScaledBitmap(art.glyph, d.side, d.side, true);
                assertTrue(expected.sameAs(tile.original));
                GlyphProof g = tile.proof;
                assertTrue(g.after.preserves(g.before));
                assertArrayEquals(g.output, IconReview.alpha(tile.suggested));
                if (g.improved()) adjusted++;
                counts.append(sample.name()).append(',').append(d.side).append(',')
                        .append(g.before.unmatched()).append(',').append(g.after.unmatched()).append(',')
                        .append(g.before.thin).append(',').append(g.after.thin).append('\n');
                select(R.id.densities, d.ordinal());
                driver.runOnMainSync(() -> {
                    View step = item(R.id.densities, d.ordinal());
                    assertTrue(step.getContentDescription().toString().contains(d.directory));
                    assertEquals(g.improved(), activity.findViewById(R.id.correct_small).isShown());
                    assertFalse(((android.widget.CheckBox) activity.findViewById(R.id.correct_small)).isChecked());
                });
                if (sample == Samples.ORBIT) capture("orbit-" + d.directory);
                expected.recycle();
            }
            select(R.id.densities, Density.MDPI.ordinal());
            if (result.scale < 100) {
                fitted++;
                for (Bitmap desktop : new Bitmap[]{art.launcher, art.round}) {
                    byte[] input = IconReview.alpha(result.foreground);
                    MaskProof proof = new MaskProof(input, IconReview.aperture(desktop), new byte[input.length]);
                    assertEquals(sample.name(), 0, proof.outside);
                    assertEquals(sample.name(), 0, proof.clipped);
                }
            }
            driver.runOnMainSync(() -> {
                assertEquals(result.scale < 100, activity.findViewById(R.id.fit_layer).isShown());
                assertFalse(((android.widget.CheckBox) activity.findViewById(R.id.fit_layer)).isChecked());
            });
            capture("proof-" + sample.name().toLowerCase(java.util.Locale.ROOT));
        }
        try (FileOutputStream out = new FileOutputStream(new File(target.getFilesDir(), "notification-check.csv"))) {
            out.write(counts.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        assertTrue("The sample set exercises launcher resizing", fitted > 0);
        assertTrue("The sample set exercises thumbnail repair", adjusted > 0);
    }

    @Test public void contentStaysWithinANarrowerViewport() {
        ViewGroup scroll = activity.findViewById(R.id.lab_scroll);
        ViewGroup frame = (ViewGroup) scroll.getChildAt(0);
        View column = frame.getChildAt(0);
        int width = Math.round(scroll.getWidth() * .8f);
        driver.runOnMainSync(() -> {
            ViewGroup.LayoutParams params = frame.getLayoutParams();
            params.width = width;
            frame.setLayoutParams(params);
        });
        waitFor(() -> frame.getWidth() == width);
        driver.runOnMainSync(() -> {
            assertTrue(column.getLeft() >= 0);
            assertTrue(column.getRight() <= frame.getWidth());
        });
    }

    @Test public void newActivityRetainsSampleAndTint() {
        select(R.id.samples, 2);
        select(R.id.tones, 1);
        select(R.id.shapes, 1);
        recreate();
        waitFor(() -> ready() && item(R.id.samples, 2).isSelected() && item(R.id.tones, 1).isSelected()
                && item(R.id.shapes, 1).isSelected());
    }

    private void recreate() {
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

    private void document(String action, int button, File file, int resultCode) {
        Intent data = resultCode == Activity.RESULT_OK ? new Intent().setData(Uri.fromFile(file)) : null;
        IntentFilter filter = new IntentFilter(action);
        filter.addCategory(Intent.CATEGORY_OPENABLE);
        try {
            filter.addDataType(button == R.id.save_pack ? "application/zip" : "image/*");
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

    private void checkPack(File file) throws IOException {
        try (ZipFile archive = new ZipFile(file)) {
            assertEquals(16, archive.size());
            for (IconAsset asset : IconAsset.files()) {
                ZipEntry entry = archive.getEntry(asset.path);
                assertNotNull(asset.path, entry);
                try (InputStream input = archive.getInputStream(entry)) {
                    if (asset.kind == IconAsset.Kind.TEXT) {
                        assertEquals(asset.text, new java.util.Scanner(input, "UTF-8").useDelimiter("\\A").next());
                    } else {
                        Bitmap image = BitmapFactory.decodeStream(input);
                        assertNotNull(asset.path, image);
                        assertEquals(asset.path, asset.size, image.getWidth());
                        assertEquals(asset.path, asset.size, image.getHeight());
                        image.recycle();
                    }
                }
            }
        }
    }

    @Test public void packExportPreservesSelectionOnCancelAndRecreation() throws Exception {
        select(R.id.samples, 1);
        File pack = new File(target.getFilesDir(), "android-resources.zip");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, pack, Activity.RESULT_CANCELED);
        waitFor(() -> ready() && item(R.id.samples, 1).isSelected());
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, pack, Activity.RESULT_OK);
        recreate();
        feedback(R.string.pack_saved);
        driver.runOnMainSync(() -> assertTrue(item(R.id.samples, 1).isSelected()));
        checkPack(pack);
        // Exporting layers must leave the displayed notification available.
        File after = File.createTempFile("after-pack", ".png", target.getCacheDir());
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_notification, after, Activity.RESULT_OK);
        feedback(R.string.saved);
        Bitmap exported = BitmapFactory.decodeFile(after.getAbsolutePath());
        IconPreview sample = new IconPreview(target.getResources(), Samples.ORBIT.draw(IconPreview.SIZE));
        assertTrue(sample.glyph.sameAs(exported));
    }

    @Test public void pendingZipKeepsItsTypeWhenPreviewIsRecreated() throws Exception {
        File pack = File.createTempFile("pending-pack", ".zip", target.getCacheDir());
        LabSession session = new LabSession(activity.getApplication());
        try {
            driver.runOnMainSync(() -> {
                session.load(Samples.PAPER, null);
                session.export(Uri.fromFile(pack), ExportKind.ANDROID);
            });
            waitFor(() -> !session.busy && session.message == R.string.pack_saved);
            checkPack(pack);
        } finally {
            session.close();
        }
    }

    @Test public void malformedImageKeepsPreviousResult() throws Exception {
        File empty = File.createTempFile("empty", ".png", target.getCacheDir());
        document(Intent.ACTION_OPEN_DOCUMENT, R.id.open, empty, Activity.RESULT_OK);
        feedback(R.string.bad_image);
        driver.runOnMainSync(() -> assertTrue(item(R.id.samples, 0).isSelected()));
    }

    private IconPreview suggestion(boolean fit) {
        Samples[] order = fit ? new Samples[]{Samples.CLOUD, Samples.TICKET, Samples.PAPER}
                : new Samples[]{Samples.ORBIT, Samples.PAPER, Samples.FLOWER, Samples.FILM};
        for (Samples sample : order) {
            IconPreview art = new IconPreview(target.getResources(), sample.draw(IconPreview.SIZE));
            if (fit ? art.review.scale < 100 : art.review.notifications.get(Density.MDPI).proof.improved()) {
                select(R.id.samples, sample.ordinal());
                return art;
            }
        }
        throw new AssertionError("Expected a demonstration of " + (fit ? "cropping" : "small glyphs"));
    }

    private void toggle(int id, boolean selected) {
        driver.runOnMainSync(() -> {
            android.widget.CheckBox option = activity.findViewById(id);
            assertTrue(option.isShown() && option.isEnabled());
            if (option.isChecked() != selected) assertTrue(option.performClick());
            assertEquals(selected, option.isChecked());
        });
    }

    private void selected(int id) {
        waitFor(() -> ready() && item(R.id.modes, 1).isSelected()
                && ((android.widget.CheckBox) activity.findViewById(id)).isChecked());
    }

    private Bitmap resource(ZipFile archive, String path) throws IOException {
        try (InputStream input = archive.getInputStream(archive.getEntry(path))) {
            Bitmap image = BitmapFactory.decodeStream(input);
            assertNotNull(path, image);
            return image;
        }
    }

    private void checkSelection(boolean fit) throws Exception {
        select(R.id.modes, 1);
        IconPreview expected = suggestion(fit);
        int id = fit ? R.id.fit_layer : R.id.correct_small;
        File before = File.createTempFile("raw", ".zip", target.getCacheDir());
        File adjusted = new File(target.getFilesDir(), (fit ? "adjusted-launcher" : "adjusted-glyph") + ".zip");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, before, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        toggle(id, true);
        select(R.id.modes, 0);
        select(R.id.modes, 1);
        recreate();
        selected(id);
        capture(fit ? "chosen-launcher" : "chosen-glyph");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, adjusted, Activity.RESULT_CANCELED);
        selected(id);
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, adjusted, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        checkPack(adjusted);
        int changes = 0;
        try (ZipFile raw = new ZipFile(before); ZipFile result = new ZipFile(adjusted)) {
            for (IconAsset asset : IconAsset.files()) {
                if (asset.kind == IconAsset.Kind.TEXT) continue;
                Bitmap a = resource(raw, asset.path);
                Bitmap b = resource(result, asset.path);
                if (!a.sameAs(b)) changes++;
                if (fit && asset.kind == IconAsset.Kind.FOREGROUND) {
                    assertTrue(asset.path, b.sameAs(expected.review.foreground));
                } else if (fit && asset.kind == IconAsset.Kind.LAUNCHER) {
                    Bitmap desktop = Bitmap.createScaledBitmap(expected.review.round, asset.size, asset.size, true);
                    assertTrue(asset.path, b.sameAs(desktop));
                } else if (!fit && asset.kind == IconAsset.Kind.NOTIFICATION && asset.size == 24) {
                    assertTrue(asset.path, a.sameAs(expected.review.notifications.get(Density.MDPI).original));
                    assertTrue(asset.path, b.sameAs(expected.review.notifications.get(Density.MDPI).suggested));
                } else assertTrue("Unrelated changes in " + asset.path, a.sameAs(b));
                a.recycle();
                b.recycle();
            }
        }
        if (fit) assertTrue(changes > 1);
        else assertEquals(1, changes);
        File output = File.createTempFile("selected", ".png", target.getCacheDir());
        document(Intent.ACTION_CREATE_DOCUMENT, fit ? R.id.save_launcher : R.id.save_notification,
                output, Activity.RESULT_OK);
        feedback(R.string.saved);
        Bitmap png = BitmapFactory.decodeFile(output.getAbsolutePath());
        assertTrue((fit ? expected.review.round : expected.glyph).sameAs(png));
        toggle(id, false);
        select(R.id.samples, Samples.CLOUD.ordinal());
        driver.runOnMainSync(() -> assertFalse(((android.widget.CheckBox) activity.findViewById(id)).isChecked()));
    }

    @Test public void fittedLauncherUpdatesAdaptiveLayerAndFiveDensityImages() throws Exception {
        checkSelection(true);
    }

    @Test public void suggestedGlyphOnlyUpdatesTheMdpiNotification() throws Exception {
        checkSelection(false);
    }

    private static String notification(Density density) {
        return "res/drawable-" + density.directory + "/ic_ci_notification.png";
    }

    private void verifySelection(File file, IconReview review, Set<Density> applied) throws IOException {
        checkPack(file);
        try (ZipFile zip = new ZipFile(file)) {
            for (Density d : Density.values()) {
                Bitmap actual = resource(zip, notification(d));
                NotificationTile tile = review.notifications.get(d);
                Bitmap expected = applied.contains(d) ? tile.suggested : tile.original;
                assertTrue(notification(d), expected.sameAs(actual));
                actual.recycle();
            }
        }
    }

    private void pressGroup() {
        driver.runOnMainSync(() -> {
            View action = activity.findViewById(R.id.apply_densities);
            assertTrue(action.isShown() && action.isEnabled());
            assertTrue(action.performClick());
        });
    }

    @Test public void aSingleNonMdpiChoiceSurvivesBulkUndoAndExport() throws Exception {
        select(R.id.modes, 1);
        select(R.id.samples, Samples.ORBIT.ordinal());
        IconReview review = new IconPreview(target.getResources(), Samples.ORBIT.draw(IconPreview.SIZE)).review;
        EnumSet<Density> fixes = EnumSet.noneOf(Density.class);
        for (Density d : Density.values()) if (review.notifications.get(d).proof.improved()) fixes.add(d);
        assertTrue("Orbit has more than one correctable size", fixes.size() > 1);
        Density selected = Collections.max(fixes);
        select(R.id.densities, selected.ordinal());
        toggle(R.id.correct_small, true);
        pressGroup();
        select(R.id.modes, 0);
        recreate();
        select(R.id.modes, 1);
        selected(R.id.correct_small);
        driver.runOnMainSync(() -> assertTrue(item(R.id.densities, selected.ordinal()).isSelected()));
        File grouped = new File(target.getFilesDir(), "all-densities.zip");
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, grouped, Activity.RESULT_CANCELED);
        selected(R.id.correct_small);
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, grouped, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        verifySelection(grouped, review, fixes);
        capture("all-densities");
        pressGroup();
        selected(R.id.correct_small);
        File one = File.createTempFile("one-density", ".zip", target.getCacheDir());
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, one, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        verifySelection(one, review, EnumSet.of(selected));
        select(R.id.samples, Samples.CLOUD.ordinal());
        select(R.id.samples, Samples.ORBIT.ordinal());
        driver.runOnMainSync(() -> assertFalse(((android.widget.CheckBox)
                activity.findViewById(R.id.correct_small)).isChecked()));
    }

    @Test public void allSamplePacksContainTheReviewedNotificationPixels() throws Exception {
        int pixels = 0;
        for (Samples sample : Samples.values()) {
            IconPreview art = new IconPreview(target.getResources(), sample.draw(IconPreview.SIZE));
            NotificationChoices choices = new NotificationChoices();
            choices.bind(art.review, null);
            choices.toggleBatch();
            ResourcePack pack = new ResourcePack(art, true, false, choices);
            // Export owns the snapshot taken when the user picked Save.
            choices.toggleBatch();
            File file = File.createTempFile("selected-", ".zip", target.getCacheDir());
            pack.save(target.getContentResolver(), Uri.fromFile(file));
            verifySelection(file, art.review, EnumSet.allOf(Density.class));
            try (ZipFile zip = new ZipFile(file)) {
                byte[] master = IconReview.alpha(art.glyph);
                for (Density d : Density.values()) {
                    Bitmap image = resource(zip, notification(d));
                    GlyphDetail.Reading expected = art.review.notifications.get(d).proof.after;
                    GlyphDetail.Reading actual = new GlyphDetail(master, d.side).read(IconReview.alpha(image));
                    assertEquals(expected.unmatched(), actual.unmatched());
                    assertEquals(expected.thin, actual.thin);
                    pixels += image.getWidth() * image.getHeight();
                    image.recycle();
                }
            }
        }
        assertEquals(111456, pixels);
    }

    @Test public void restoredSelectionAndUndoSurviveADeferredZipResult() throws Exception {
        IconReview review = new IconPreview(target.getResources(), Samples.ORBIT.draw(IconPreview.SIZE)).review;
        NotificationChoices choices = new NotificationChoices();
        choices.bind(review, null);
        choices.current = Density.HDPI;
        choices.choose(true);
        choices.toggleBatch();
        android.os.Bundle state = new android.os.Bundle();
        choices.save(state);
        LabSession session = new LabSession((android.app.Application) target.getApplicationContext());
        File file = File.createTempFile("restored-", ".zip", target.getCacheDir());
        try {
            driver.runOnMainSync(() -> {
                session.load(Samples.ORBIT, null, state);
                session.export(Uri.fromFile(file), ExportKind.ANDROID);
            });
            waitFor(() -> !session.busy && session.message == R.string.pack_saved);
            verifySelection(file, review, EnumSet.allOf(Density.class));
            assertTrue(session.corrections.canUndo());
            assertEquals(Density.HDPI, session.corrections.current);
            session.corrections.toggleBatch();
            for (Density d : Density.values()) {
                assertEquals(d == Density.HDPI && review.notifications.get(d).proof.improved(), session.corrections.used(d));
            }
        } finally {
            session.close();
        }
    }

    private void completeLabels(View view) {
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

    private void orientation(int direction) {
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

    @Test public void selectedAdjustmentFollowsRotation() throws Exception {
        select(R.id.modes, 1);
        suggestion(false);
        toggle(R.id.correct_small, true);
        boolean portrait = activity.getResources().getConfiguration().orientation ==
                android.content.res.Configuration.ORIENTATION_PORTRAIT;
        int landscape = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
        int upright = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        orientation(portrait ? landscape : upright);
        selected(R.id.correct_small);
        capture("rotated");
        driver.runOnMainSync(() -> {
            View scroll = activity.findViewById(R.id.lab_scroll);
            completeLabels(scroll);
            if (activity.getResources().getConfiguration().screenWidthDp >= 720) {
                int[] launch = new int[2], save = new int[2];
                View pack = activity.findViewById(R.id.save_pack);
                activity.findViewById(R.id.launcher).getLocationInWindow(launch);
                pack.getLocationInWindow(save);
                assertTrue("Two columns in landscape", save[0] + pack.getWidth() <= launch[0]);
                int available = scroll.getHeight() - scroll.getPaddingTop() - scroll.getPaddingBottom();
                View choice = activity.findViewById(R.id.correct_small);
                android.graphics.Rect bounds = new android.graphics.Rect();
                assertTrue("Save action visible", pack.getGlobalVisibleRect(bounds));
                if (available >= activity.getResources().getDisplayMetrics().density * 365) {
                    assertEquals("Save action height", pack.getHeight(), bounds.height());
                    assertTrue("Choice visible", choice.getGlobalVisibleRect(bounds));
                }
            }
        });
        orientation(portrait ? upright : landscape);
        selected(R.id.correct_small);
        driver.runOnMainSync(() -> activity.setRequestedOrientation(
                android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
    }

    @Test public void largeTextFitsBothModesInEnglishAndChinese() throws Exception {
        LabRunner fixture = (LabRunner) driver;
        try {
            select(R.id.samples, Samples.ORBIT.ordinal());
            for (java.util.Locale language : new java.util.Locale[]{
                    java.util.Locale.US, java.util.Locale.SIMPLIFIED_CHINESE}) {
                fixture.compact(language, language == java.util.Locale.US);
                recreate();
                waitFor(this::ready);
                for (int i = 0; i < 2; i++) {
                    select(R.id.modes, i);
                    capture("compact-" + language.getLanguage() + "-" + i);
                    driver.runOnMainSync(() -> {
                        android.content.res.Configuration c = activity.getResources().getConfiguration();
                        assertEquals(320, c.screenWidthDp);
                        assertEquals(1.7f, c.fontScale, 0.01f);
                        assertEquals(language.getLanguage(), c.getLocales().get(0).getLanguage());
                        completeLabels(activity.findViewById(R.id.lab_scroll));
                    });
                }
            }
        } finally {
            fixture.preview = null;
        }
    }

    private void capture(String name) throws IOException {
        driver.waitForIdleSync();
        AtomicReference<Bitmap> shot = new AtomicReference<>();
        driver.runOnMainSync(() -> {
            View scroll = activity.findViewById(R.id.lab_scroll);
            ViewGroup root = (ViewGroup) ((ViewGroup) scroll).getChildAt(0);
            View body = root.getChildAt(0);
            assertTrue("content fits visible area", body.getLeft() >= 0 && body.getRight() <= root.getWidth());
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