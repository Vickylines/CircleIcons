package com.yusd.circleicons;

import android.app.Application;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import com.yusd.circleicons.lab.R;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Retained across rotations. No Activity or document contents are stored on disk. */
final class LabSession {
    private final Application app;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private int generation;
    private Uri pendingOutput;
    private ExportKind pendingKind;
    private ResourcePack written;
    private ExportKind writtenAs;

    Uri input;
    boolean circular = true;
    boolean reviewing, fit;
    final NotificationChoices corrections = new NotificationChoices();

    Runnable onChange;
    Samples selected;
    IconPreview preview;
    int tone = 0;
    int message;
    boolean busy;

    LabSession(Application app) {
        this.app = app;
    }

    private void update(int text, boolean working) {
        message = text;
        busy = working;
        if (onChange != null) onChange.run();
    }

    void load(Samples sample, Uri document) {
        load(sample, document, null);
    }

    void load(Samples sample, Uri document, Bundle saved) {
        int id = ++generation;
        update(document == null ? R.string.loading_label : R.string.loading, true);
        worker.execute(() -> {
            try {
                Bitmap source = sample != null ? sample.draw(IconPreview.SIZE)
                        : ImageFiles.open(app.getContentResolver(), document);
                IconPreview result = new IconPreview(app.getResources(), source);
                main.post(() -> {
                    if (generation != id) return;
                    input = document;
                    selected = sample;
                    preview = result;
                    written = null;
                    writtenAs = null;
                    fit = saved != null && saved.getBoolean("fit") && result.review.scale < 100;
                    corrections.bind(result.review, saved);
                    if (pendingOutput != null) {
                        export(pendingOutput, pendingKind);
                        pendingOutput = null;
                    } else update(0, false);
                });
            } catch (IOException | SecurityException | IllegalArgumentException error) {
                main.post(() -> {
                    if (generation != id) return;
                    pendingOutput = null;
                    update(R.string.bad_image, false);
                });
            }
        });
    }

    int feedback() {
        if (message == R.string.pack_saved && !written.matches(circular, fit, corrections)) {
            return R.string.changed_pack;
        }
        if (message == R.string.saved && writtenAs == ExportKind.LAUNCHER
                && written.desktop != preview.desktop(circular, fit)) {
            return R.string.changed_launcher;
        }
        return message;
    }

    private void saved(ExportKind kind, ResourcePack pack) {
        written = pack;
        writtenAs = kind;
        update(kind == ExportKind.ANDROID ? R.string.pack_saved : R.string.saved, false);
    }

    void prepareContours(NotificationTile tile, Consumer<ContourScale> callback) {
        worker.execute(() -> {
            ContourScale scale = tile.contours();
            main.post(() -> callback.accept(scale));
        });
    }

    private void exportContours(Uri uri) {
        NotificationTile tile = preview.review.notifications.get(corrections.current);
        int side = corrections.current.side;
        String column = app.getString(tile.proof.improved() ? R.string.contour_fixed : R.string.contour_retained);
        String header = app.getString(R.string.contour_columns, side, column);
        update(R.string.saving, true);
        worker.execute(() -> {
            String csv = tile.contours().csv(header);
            try (OutputStream out = app.getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException("CSV export failed");
                out.write(csv.getBytes(StandardCharsets.UTF_8));
            } catch (IOException | SecurityException | IllegalArgumentException error) {
                main.post(() -> update(R.string.bad_output, false));
                return;
            }
            main.post(() -> update(R.string.contour_saved, false));
        });
    }

    void export(Uri document, ExportKind kind) {
        if (preview == null) {
            // The system can recreate this process while the document picker is open.
            pendingOutput = document;
            pendingKind = kind;
            return;
        }
        if (kind == ExportKind.CONTOURS) {
            exportContours(document);
            return;
        }
        IconPreview result = preview;
        ResourcePack pack = new ResourcePack(result, circular, fit, corrections);
        update(R.string.saving, true);
        worker.execute(() -> {
            try {
                if (kind == ExportKind.ANDROID) {
                    pack.save(app.getContentResolver(), document);
                } else {
                    Bitmap image = kind == ExportKind.LAUNCHER ? pack.desktop : result.glyph;
                    ImageFiles.save(app.getContentResolver(), document, image);
                }
                main.post(() -> saved(kind, pack));
            } catch (IOException | SecurityException | IllegalArgumentException error) {
                main.post(() -> update(R.string.bad_output, false));
            }
        });
    }

    void close() {
        worker.shutdown();
    }
}
