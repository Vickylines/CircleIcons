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
        emit(IconAsset.files(), receiver);
    }

    @JSExport
    public static void projectAssets(String name, AssetReceiver receiver) {
        emit(IconAsset.named(name), receiver);
    }

    private static void emit(java.util.List<IconAsset> assets, AssetReceiver receiver) {
        for (IconAsset asset : assets) {
            receiver.add(asset.path, asset.kind.name(), asset.size, asset.text);
        }
    }

    @JSExport
    public static void measureMask(Int8Array foreground, Int8Array aperture, Int8Array flags, Int32Array info) {
        MaskProof p = new MaskProof(foreground.toJavaArray(), aperture.toJavaArray(), flags.toJavaArray());
        int[] values = info.toJavaArray();
        values[0] = p.ink;
        values[1] = p.outside;
        values[2] = p.clipped;
        values[3] = p.diameterSquared;
    }

    /** Each density uses the actual platform export. Only the chosen alpha values are returned. */
    @JSExport
    public static void proofGlyph(Int8Array master, Int8Array small, Int8Array flags, Int32Array info) {
        evaluate(new GlyphMaster(master.toJavaArray()), small, flags, info, true);
    }

    /** Share just the 256 px component scan. Each call gets its own area cut-off and projection. */
    @JSExport
    public static GlyphReader reviewGlyph(Int8Array master) {
        GlyphMaster source = new GlyphMaster(master.toJavaArray());
        return (pixels, flags, info) -> evaluate(source, pixels, flags, info, true);
    }

    @JSExport
    public static GlyphReader reviewLegacyGlyph(Int8Array master) {
        GlyphMaster source = new GlyphMaster(master.toJavaArray());
        return (pixels, flags, info) -> evaluate(source, pixels, flags, info, false);
    }

    @JSFunctor
    public interface SavedPair extends JSObject {
        void read(Int8Array original, Int8Array restored, Int8Array marks, Int32Array counters);
    }

    /** Measure the archived pair as saved, even if a newer renderer prefers a different cut. */
    @JSExport
    public static SavedPair inspectSavedGlyph(Int8Array master) {
        GlyphMaster source = new GlyphMaster(master.toJavaArray());
        return (original, restored, flags, info) -> {
            byte[] a = original.toJavaArray(), b = restored.toJavaArray();
            GlyphDetail detail = new GlyphDetail(source, (int) Math.sqrt(a.length));
            int delta = 0;
            for (int i = 0; i < a.length; i++) delta += Math.abs((a[i] & 255) - (b[i] & 255));
            GlyphDetail.Reading before = detail.read(a);
            GlyphDetail.Reading after = delta == 0 ? before : detail.read(b);
            present(detail.parts, detail.holes, delta, before, after, flags, info);
        };
    }

    private static void evaluate(GlyphMaster source, Int8Array small, Int8Array flags, Int32Array info,
                                 boolean refine) {
        byte[] target = small.toJavaArray();
        GlyphProof p = new GlyphProof(source, target, refine);
        present(p.parts, p.holes, p.delta, p.before, p.after, flags, info);
        if (p.improved()) System.arraycopy(p.output, 0, target, 0, target.length);
    }

    private static void present(int parts, int holes, int delta, GlyphDetail.Reading before,
                                GlyphDetail.Reading after, Int8Array flags, Int32Array info) {
        int[] values = info.toJavaArray();
        values[0] = parts;
        values[1] = holes;
        values[2] = delta;
        putReading(before, values, 3);
        putReading(after, values, 10);
        byte[] marks = flags.toJavaArray();
        int size = before.flags.length;
        System.arraycopy(before.flags, 0, marks, 0, size);
        System.arraycopy(after.flags, 0, marks, size, size);
    }

    /** Compare the same component counts over alpha 1..255 for master and density. */
    @JSExport
    public static void contourProfile(Int8Array pixels, int targetSide, Int32Array values) {
        byte[] alpha = pixels.toJavaArray();
        int width = (int) Math.sqrt(alpha.length);
        int minimum = width == GlyphDetail.SOURCE ? GlyphMaster.minimum(targetSide) : 1;
        ContourProfile.measure(alpha, width, minimum, values.toJavaArray());
    }

    /** Return the number of representative pixels written into the caller's buffer. */
    @JSExport
    public static int locateRegions(Int8Array flags, Int8Array original, Int8Array candidate, Int32Array indices) {
        int[] points = GlyphRegions.locate(flags.toJavaArray(), original.toJavaArray(), candidate.toJavaArray());
        System.arraycopy(points, 0, indices.toJavaArray(), 0, points.length);
        return points.length;
    }

    /** All edited cells, largest alpha shift first, including manual edits. */
    @JSExport
    public static int locateEdits(Int8Array original, Int8Array candidate, Int32Array indices) {
        int[] cells = GlyphRegions.changes(original.toJavaArray(), candidate.toJavaArray());
        System.arraycopy(cells, 0, indices.toJavaArray(), 0, cells.length);
        return cells.length;
    }

    @JSFunctor
    public interface GlyphReader extends JSObject {
        void read(Int8Array pixels, Int8Array marks, Int32Array counters);
    }

    /** Keep one projection for the lifetime of an open pixel editor. */
    @JSExport
    public static GlyphReader inspectGlyph(Int8Array master, int side) {
        GlyphDetail detail = new GlyphDetail(master.toJavaArray(), side);
        return (pixels, marks, counters) -> {
            GlyphDetail.Reading current = detail.read(pixels.toJavaArray());
            System.arraycopy(current.flags, 0, marks.toJavaArray(), 0, current.flags.length);
            putReading(current, counters.toJavaArray(), 0);
        };
    }

    private static void putReading(GlyphDetail.Reading reading, int[] info, int offset) {
        info[offset] = reading.parts;
        info[offset+1] = reading.holes;
        info[offset+2] = reading.lost;
        info[offset+3] = reading.closed;
        info[offset+4] = reading.extraParts;
        info[offset+5] = reading.extraHoles;
        info[offset+6] = reading.thin;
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
