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

    /** A complete notification ladder and its matching 48 dp launcher assets. */
    enum Density {
        MDPI("mdpi", 24), HDPI("hdpi", 36), XHDPI("xhdpi", 48),
        XXHDPI("xxhdpi", 72), XXXHDPI("xxxhdpi", 96);

        final String directory;
        final int side;

        Density(String directory, int side) {
            this.directory = directory;
            this.side = side;
        }
    }

    static List<IconAsset> files() {
        List<IconAsset> result = resources("ci");
        result.add(new IconAsset("README.txt", INSTRUCTIONS));
        return result;
    }

    /** A shared project has one resource tree and one guide for the whole set. */
    static List<IconAsset> named(String key) {
        return resources("ci_" + key);
    }

    private static List<IconAsset> resources(String name) {
        List<IconAsset> result = new ArrayList<>(16);
        String launcher = "/ic_" + name + "_launcher";
        String notification = "/ic_" + name + "_notification";
        for (Density density : Density.values()) {
            result.add(new IconAsset("mipmap-" + density.directory + launcher + ".png",
                    Kind.LAUNCHER, density.side * 2));
            result.add(new IconAsset("drawable-" + density.directory + notification + ".png",
                    Kind.NOTIFICATION, density.side));
        }
        String path = "drawable-nodpi/" + name;
        result.add(new IconAsset(path + "_background.png", Kind.BACKGROUND, 432));
        result.add(new IconAsset(path + "_foreground.png", Kind.FOREGROUND, 432));
        result.add(new IconAsset(path + "_themed.png", Kind.THEMED, 432));
        result.add(new IconAsset("res/mipmap-anydpi-v26" + launcher + ".xml", adaptive(name, false)));
        result.add(new IconAsset("res/mipmap-anydpi-v33" + launcher + ".xml", adaptive(name, true)));
        return result;
    }

    private static String adaptive(String name, boolean monochrome) {
        String layer = "android:drawable=\"@drawable/" + name;
        return "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
                + "<adaptive-icon xmlns:android=\"http://schemas.android.com/apk/res/android\">\n"
                + "    <background " + layer + "_background\" />\n"
                + "    <foreground " + layer + "_foreground\" />\n"
                + (monochrome ? "    <monochrome " + layer + "_themed\" />\n" : "")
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
