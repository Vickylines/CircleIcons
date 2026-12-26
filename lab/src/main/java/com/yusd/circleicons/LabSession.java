package com.yusd.circleicons;

import android.app.Application;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import com.yusd.circleicons.lab.R;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Retained across rotations. No Activity or document contents are stored on disk. */
final class LabSession {
    private final Application app;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private int generation;
    private Uri pendingOutput;
    private boolean pendingLauncher;

    Uri input;
    boolean circular = true;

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
                    if (pendingOutput != null) {
                        export(pendingOutput, pendingLauncher);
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

    void export(Uri document, boolean launcher) {
        if (preview == null) {
            // The system can recreate this process while the document picker is open.
            pendingOutput = document;
            pendingLauncher = launcher;
            return;
        }
        Bitmap result = launcher ? preview.desktop(circular) : preview.glyph;
        update(R.string.saving, true);
        worker.execute(() -> {
            try {
                ImageFiles.save(app.getContentResolver(), document, result);
                main.post(() -> update(R.string.saved, false));
            } catch (IOException | SecurityException | IllegalArgumentException error) {
                main.post(() -> update(R.string.bad_output, false));
            }
        });
    }

    void close() {
        worker.shutdown();
    }
}
