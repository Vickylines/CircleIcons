package com.yusd.circleicons;

import org.teavm.jso.typedarrays.Int32Array;
import org.teavm.jso.typedarrays.Float64Array;
import org.teavm.jso.typedarrays.Int8Array;
import org.teavm.jso.JSExport;
import org.teavm.jso.JSFunctor;
import org.teavm.jso.JSObject;

import java.util.Arrays;

/** Narrow pixel bridge. JS owns decoding and compositing, Java owns the artwork analysis. */
public final class BrowserRenderer {
    @JSFunctor
    public interface AssetReceiver extends JSObject {
        void add(String path, String kind, int size, String text);
    }

    @JSExport
    public static void iconAssets(AssetReceiver receiver) {
        for (IconAsset asset : IconAsset.files()) {
            receiver.add(asset.path, asset.kind.name(), asset.size, asset.text);
        }
    }

    @JSExport
    public static String extractMask(Int32Array input) {
        int[] pixels = input.toJavaArray();
        if (pixels.length != 128 * 128) throw new IllegalArgumentException("128 px mask");
        return PlateMask.extract(pixels, 128).name();
    }

    /** Returns the crop and its normalised size. The input becomes the foreground. */
    @JSExport
    public static String prepareIcon(Int32Array input, Int32Array ramp, Float64Array bounds) {
        int[] pixels = input.toJavaArray();
        int[] background = ramp.toJavaArray();
        double[] box = bounds.toJavaArray();
        if (pixels.length != 256 * 256 || background.length != 64 * 64 || box.length != 6)
            throw new IllegalArgumentException("256 px foreground, 64 px background, six coordinates");
        LauncherPlan plan = LauncherPlan.prepare(pixels);
        if (plan == null) return "EMPTY";
        box[0] = plan.left;
        box[1] = plan.top;
        box[2] = plan.width;
        box[3] = plan.height;
        box[4] = plan.widthFraction;
        box[5] = plan.heightFraction;
        if (plan.gradient()) {
            System.arraycopy(plan.ramp(64, .25f), 0, background, 0, background.length);
            return "GRADIENT";
        }
        Arrays.fill(background, plan.base);
        return plan.plate ? "SOLID" : "ALPHA";
    }

    /** The centre 96 rows are surrounded by 16 rows of edge samples on each side. */
    @JSExport
    public static void stretchContrast(Int8Array input) {
        byte[] alpha = input.toJavaArray();
        if (alpha.length != 128 * 128) throw new IllegalArgumentException("128 px alpha");
        MonoContrast.stretch(alpha, 128 * 16);
    }
}
