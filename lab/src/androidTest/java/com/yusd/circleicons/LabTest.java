package com.yusd.circleicons;

import static org.junit.Assert.*;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ScrollView;
import com.yusd.circleicons.IconAsset.Density;
import com.yusd.circleicons.lab.R;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;

/** Runs against the ordinary user-facing APK, without the system module or its framework. */
public final class LabTest extends LabFixture {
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
            String key = Samples.values()[i].name().toLowerCase(Locale.ROOT);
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
            capture("proof-" + sample.name().toLowerCase(Locale.ROOT));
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

    @Test public void saveMessageTracksContentRatherThanTheVisibleSize() throws Exception {
        select(R.id.samples, Samples.ORBIT.ordinal());
        select(R.id.modes, 1);
        File zip = File.createTempFile("choices", ".zip", target.getCacheDir());
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, zip, Activity.RESULT_OK);
        feedback(R.string.pack_saved);
        select(R.id.densities, Density.XXXHDPI.ordinal());
        feedback(R.string.pack_saved);
        pressGroup();
        feedback(R.string.changed_pack);
        recreate();
        feedback(R.string.changed_pack);
        pressGroup();
        feedback(R.string.pack_saved);
        select(R.id.shapes, 1);
        feedback(R.string.changed_pack);
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_pack, zip, Activity.RESULT_CANCELED);
        feedback(R.string.changed_pack);
        select(R.id.shapes, 0);
        feedback(R.string.pack_saved);

        File file = File.createTempFile("launcher", ".png", target.getCacheDir());
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_launcher, file, Activity.RESULT_OK);
        feedback(R.string.saved);
        pressGroup();
        feedback(R.string.saved);
        select(R.id.shapes, 1);
        feedback(R.string.changed_launcher);
        select(R.id.shapes, 0);
        feedback(R.string.saved);
        document(Intent.ACTION_CREATE_DOCUMENT, R.id.save_notification, file, Activity.RESULT_OK);
        feedback(R.string.saved);
        select(R.id.shapes, 1);
        pressGroup();
        feedback(R.string.saved);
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

    @Test public void selectedAdjustmentFollowsRotation() throws Exception {
        select(R.id.modes, 1);
        suggestion(false);
        toggle(R.id.correct_small, true);
        boolean portrait = activity.getResources().getConfiguration().orientation ==
                Configuration.ORIENTATION_PORTRAIT;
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
                Rect bounds = new Rect();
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

    private Rect visibleBounds(View view) {
        Rect bounds = new Rect();
        assertTrue(view.getGlobalVisibleRect(bounds));
        assertEquals(view.getWidth(), bounds.width());
        assertEquals(view.getHeight(), bounds.height());
        return bounds;
    }

    @Test public void allExportsStayInReachWhenScrollingThroughDensities() throws Exception {
        LabRunner fixture = (LabRunner) driver;
        try {
            for (Locale language : new Locale[]{Locale.US, Locale.SIMPLIFIED_CHINESE}) {
                fixture.compact(language, language == Locale.US);
                fixture.preview.fontScale = 1f;
                fixture.preview.screenHeightDp = 640;
                recreate();
                waitFor(() -> ready() && activity.findViewById(R.id.save_pack).getWidth() > 0);
                select(R.id.modes, 0);
                select(R.id.samples, Samples.ORBIT.ordinal());
                int[] ids = {R.id.save_launcher, R.id.save_notification, R.id.save_pack};
                Rect[] position = new Rect[ids.length];
                driver.runOnMainSync(() -> {
                    View footer = activity.findViewById(R.id.export_bar);
                    assertNotNull(footer);
                    completeLabels(footer);
                    int target = Math.round(48 * activity.getResources().getDisplayMetrics().density);
                    for (int i = 0; i < ids.length; i++) {
                        View button = activity.findViewById(ids[i]);
                        position[i] = visibleBounds(button);
                        assertTrue(button.isEnabled());
                        assertTrue(position[i].height() >= target);
                        if (i > 0) assertTrue(position[i].left >= position[i - 1].right);
                    }
                });
                select(R.id.modes, 1);
                select(R.id.densities, Density.XXXHDPI.ordinal());
                ScrollView scroll = activity.findViewById(R.id.lab_scroll);
                driver.runOnMainSync(() -> scroll.scrollTo(0, scroll.getChildAt(0).getHeight()));
                driver.waitForIdleSync();
                driver.runOnMainSync(() -> {
                    completeLabels(scroll);
                    assertTrue(visibleBounds(scroll).bottom <= position[0].top);
                    for (int i = 0; i < ids.length; i++) {
                        assertEquals(position[i], visibleBounds(activity.findViewById(ids[i])));
                    }
                    visibleBounds(item(R.id.samples, Samples.ORBIT.ordinal()));
                });
                capture("actions-" + language.getLanguage());
            }
        } finally {
            fixture.preview = null;
        }
    }

    @Test public void localeAndThemeChangesPreserveDensityAndGroupUndo() throws Exception {
        LabRunner fixture = (LabRunner) driver;
        try {
            for (Locale language : new Locale[]{Locale.US, Locale.SIMPLIFIED_CHINESE}) {
                select(R.id.modes, 1);
                select(R.id.samples, Samples.ORBIT.ordinal());
                select(R.id.densities, Density.XXXHDPI.ordinal());
                pressGroup();
                Configuration display = new Configuration();
                display.setLocale(language);
                display.uiMode = language == Locale.US ? Configuration.UI_MODE_NIGHT_YES
                        : Configuration.UI_MODE_NIGHT_NO;
                fixture.preview = display;
                recreate();
                waitFor(this::ready);
                driver.runOnMainSync(() -> {
                    Configuration c = activity.getResources().getConfiguration();
                    assertEquals(language.getLanguage(), c.getLocales().get(0).getLanguage());
                    assertEquals(display.uiMode, c.uiMode & Configuration.UI_MODE_NIGHT_MASK);
                    assertTrue(item(R.id.samples, Samples.ORBIT.ordinal()).isSelected());
                    assertTrue(item(R.id.densities, Density.XXXHDPI.ordinal()).isSelected());
                    android.widget.Button undo = activity.findViewById(R.id.apply_densities);
                    assertEquals(activity.getString(R.string.undo_densities), undo.getText().toString());
                    completeLabels(activity.findViewById(R.id.lab_scroll));
                });
                pressGroup();
                String suffix = "-" + language.getLanguage();
                capture("proof-orbit" + suffix);
                driver.runOnMainSync(() -> assertFalse(((android.widget.CheckBox)
                        activity.findViewById(R.id.correct_small)).isChecked()));
                select(R.id.samples, Samples.TICKET.ordinal());
                select(R.id.densities, Density.MDPI.ordinal());
                capture("proof-ticket" + suffix);
                select(R.id.modes, 0);
                select(R.id.samples, Samples.PAPER.ordinal());
                capture("paper" + suffix);
            }
        } finally {
            fixture.preview = null;
        }
    }

    @Test public void largeTextFitsBothModesInEnglishAndChinese() throws Exception {
        LabRunner fixture = (LabRunner) driver;
        try {
            select(R.id.samples, Samples.ORBIT.ordinal());
            for (Locale language : new Locale[]{
                    Locale.US, Locale.SIMPLIFIED_CHINESE}) {
                fixture.compact(language, language == Locale.US);
                recreate();
                waitFor(this::ready);
                for (int i = 0; i < 2; i++) {
                    select(R.id.modes, i);
                    capture("compact-" + language.getLanguage() + "-" + i);
                    driver.runOnMainSync(() -> {
                        Configuration c = activity.getResources().getConfiguration();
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
            View footer = activity.findViewById(R.id.export_bar);
            int height = root.getHeight() + (footer == null ? 0 : footer.getHeight());
            Bitmap image = Bitmap.createBitmap(root.getWidth(), height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(image);
            canvas.drawColor(activity.getColor(R.color.page));
            root.jumpDrawablesToCurrentState();
            root.draw(canvas);
            if (footer != null) {
                canvas.translate(0, root.getHeight());
                footer.jumpDrawablesToCurrentState();
                footer.draw(canvas);
            }
            shot.set(image);
        });
        png(name, shot.get());
    }
}