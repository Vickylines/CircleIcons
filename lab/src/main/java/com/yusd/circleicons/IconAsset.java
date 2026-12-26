package com.yusd.circleicons;

import java.util.ArrayList;
import java.util.List;

/** A single resource catalogue for the Java and browser exporters. */
final class IconAsset {
    enum Kind { LAUNCHER, NOTIFICATION, BACKGROUND, FOREGROUND, THEMED, TEXT }

    final Kind kind;
    final String path;
    final int size;
    final String text;

    private IconAsset(String path, Kind kind, int size) {
        this.path = "res/" + path;
        this.kind = kind;
        this.size = size;
        this.text = "";
    }

    private IconAsset(String path, String text) {
        this.path = path;
        this.text = text;
        kind = Kind.TEXT;
        size = 0;
    }

    static List<IconAsset> files() {
        List<IconAsset> result = new ArrayList<>(16);
        String[] buckets = {"mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"};
        int[] sizes = {24, 36, 48, 72, 96};
        for (int i = 0; i < sizes.length; i++) {
            result.add(new IconAsset("mipmap-" + buckets[i] + "/ic_ci_launcher.png", Kind.LAUNCHER, sizes[i] * 2));
            result.add(new IconAsset("drawable-" + buckets[i] + "/ic_ci_notification.png", Kind.NOTIFICATION, sizes[i]));
        }
        result.add(new IconAsset("drawable-nodpi/ci_background.png", Kind.BACKGROUND, 432));
        result.add(new IconAsset("drawable-nodpi/ci_foreground.png", Kind.FOREGROUND, 432));
        result.add(new IconAsset("drawable-nodpi/ci_themed.png", Kind.THEMED, 432));
        result.add(new IconAsset("res/mipmap-anydpi-v26/ic_ci_launcher.xml", adaptive(false)));
        result.add(new IconAsset("res/mipmap-anydpi-v33/ic_ci_launcher.xml", adaptive(true)));
        result.add(new IconAsset("README.txt", INSTRUCTIONS));
        return result;
    }

    private static String adaptive(boolean monochrome) {
        return "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
                + "<adaptive-icon xmlns:android=\"http://schemas.android.com/apk/res/android\">\n"
                + "    <background android:drawable=\"@drawable/ci_background\" />\n"
                + "    <foreground android:drawable=\"@drawable/ci_foreground\" />\n"
                + (monochrome ? "    <monochrome android:drawable=\"@drawable/ci_themed\" />\n" : "")
                + "</adaptive-icon>\n";
    }

    private static final String INSTRUCTIONS = "CircleIcons  Android 图标资源\n\n"
            + "将 res 目录合并到 app/src/main/res。若项目已有同名图标，请先重命名并更新 XML 引用。\n"
            + "在 AndroidManifest.xml 的 application 元素上设置 android:icon=\"@mipmap/ic_ci_launcher\"。\n"
            + "通知使用 setSmallIcon(R.drawable.ic_ci_notification)，颜色由系统控制。\n\n"
            + "桌面图标提供 48 至 192 px 的五种密度。Android 8.0 起由启动器决定外轮廓。\n"
            + "Android 13 起，支持主题图标的启动器还可使用单色图层。\n"
            + "通知图标按 24 dp 输出，请在亮色和暗色状态栏中检查轮廓。\n\n"
            + "Merge res into app/src/main/res. Resolve duplicate names before copying.\n"
            + "Use android:icon=\"@mipmap/ic_ci_launcher\" in the application manifest.\n"
            + "Use setSmallIcon(R.drawable.ic_ci_notification) for notifications.\n"
            + "The launcher applies its own mask on Android 8.0+ and may use the themed layer on Android 13+.\n";
}
