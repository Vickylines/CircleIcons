package com.yusd.circleicons;

/** Request codes remain stable when the system recreates the activity during document selection. */
enum ExportKind {
    LAUNCHER(2, "launcher.png", "image/png"),
    NOTIFICATION(3, "notification.png", "image/png"),
    ANDROID(4, "android.zip", "application/zip"),
    CONTOURS(5, "contours.csv", "text/csv");

    final int request;
    final String filename, mime;

    ExportKind(int request, String name, String mime) {
        this.request = request;
        this.filename = "circleicons-" + name;
        this.mime = mime;
    }
}
