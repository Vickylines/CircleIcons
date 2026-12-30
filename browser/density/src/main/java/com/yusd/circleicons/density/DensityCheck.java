package com.yusd.circleicons.density;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.content.res.TypedArray;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.util.TypedValue;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.zip.GZIPOutputStream;

/** Read the notification resources Android selected after AAPT compilation. */
public final class DensityCheck extends Instrumentation {
    private int stride;
    private boolean verify;
    private final HashMap<String, Integer> plates = new HashMap<>();
    private final TypedValue source = new TypedValue();
    private final int[] pixels = new int[96 * 96];
    // The drawable may defer upscaling until draw(). Always use the 24 dp
    // canvas rather than assuming the decoded bitmap already has this size.
    private final Canvas canvas = new Canvas();
    private Bitmap target;
    private final HashMap<Integer, byte[]> previous = new HashMap<>();

    @Override
    public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        stride = Integer.parseInt(arguments.getString("step", "10"));
        verify = arguments.getString("mode", "scan").equals("verify");
        start();
    }

    @Override
    public void onStart() {
        Bundle report = new Bundle();
        try {
            int count = inspect();
            report.putInt("samples", count);
            report.putString("density", "OK");
            finish(Activity.RESULT_OK, report);
        } catch (Exception e) {
            report.putString("error", e.toString());
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private int inspect() throws Exception {
        Context context = getTargetContext();
        JSONObject plan;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                context.getAssets().open("plan.json"), StandardCharsets.UTF_8))) {
            plan = new JSONObject(reader.readLine());
        }
        JSONArray icons = plan.getJSONArray("names");
        int[] grid = numbers(plan.getJSONArray("grid"));
        int[] anchors = numbers(plan.getJSONArray("anchors"));
        if (stride <= 0 || (anchors[anchors.length - 1] - anchors[0]) % stride != 0) {
            throw new IllegalArgumentException("Step must divide the density range");
        }
        plan.put("api", Build.VERSION.SDK_INT).put("android", Build.VERSION.RELEASE)
                .put("step", stride).put("verify", verify);
        Resources resources = context.getResources();
        TypedArray ids = resources.obtainTypedArray(R.array.plates);
        for (int i = 0; i < ids.length(); i++) {
            int id = ids.getResourceId(i, 0);
            plates.put(resources.getResourceEntryName(id), id);
        }
        ids.recycle();
        int count = 0;
        File output = new File(context.getFilesDir(), "run.jsonl.gz");
        try (Writer writer = new OutputStreamWriter(new GZIPOutputStream(
                new FileOutputStream(output)), StandardCharsets.UTF_8)) {
            writer.write(plan.toString());
            writer.write('\n');
            for (int d = anchors[0]; d <= anchors[anchors.length - 1]; d += stride) {
                Configuration config = new Configuration(context.getResources().getConfiguration());
                config.densityDpi = d;
                Resources res = context.createConfigurationContext(config).getResources();
                int low = anchors[0], high = anchors[anchors.length - 1];
                for (int a : anchors) {
                    if (a <= d) low = a;
                    if (a >= d) { high = a; break; }
                }
                int side = (24 * d + 80) / 160;
                if (target == null || target.getWidth() != side) {
                    target = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
                    canvas.setBitmap(target);
                    previous.clear();
                }
                boolean[] needed = new boolean[grid[grid.length - 1] + 1];
                needed[d] = true;
                if (!verify) {
                    for (int left : grid) if (low <= left && left < d) {
                        for (int right : grid) if (d < right && right <= high) {
                            selected(res, "pick_" + left + "_" + right);
                            if (source.density != left && source.density != right)
                                throw new IllegalStateException("Unexpected density " + source.density);
                            needed[source.density] = true;
                            JSONArray pair = new JSONArray().put(d).put(left).put(right).put(source.density);
                            writer.write(pair.toString());
                            writer.write('\n');
                        }
                    }
                }
                for (int i = 0; i < icons.length(); i++) {
                    sample(writer, res, "ic_ci_" + icons.getString(i) + "_notification", d, i, 0);
                    count++;
                    if (verify) continue;
                    for (int dpi : grid) if (needed[dpi]) {
                        sample(writer, res, "plate_" + i + "_" + dpi, d, i, dpi);
                        count++;
                    }
                }
            }
        }
        return count;
    }

    private static int[] numbers(JSONArray values) throws JSONException {
        int[] result = new int[values.length()];
        for (int i = 0; i < result.length; i++) result[i] = values.getInt(i);
        return result;
    }

    private int selected(Resources res, String name) {
        int id = plates.get(name);
        res.getValue(id, source, true);
        return id;
    }

    private void sample(Writer writer, Resources res, String name, int d, int index,
                        int requested) throws Exception {
        int id = selected(res, name);
        Drawable image = res.getDrawable(id, null);
        int side = target.getWidth();
        target.eraseColor(0);
        image.setBounds(0, 0, side, side);
        image.draw(canvas);
        target.getPixels(pixels, 0, side, 0, 0, side, side);
        byte[] alpha = new byte[side * side];
        for (int i = 0; i < alpha.length; i++) alpha[i] = (byte) (pixels[i] >>> 24);
        // A repeat references the last observation of this icon and source
        // at the same canvas size. Comparison includes every alpha byte.
        byte[] last = previous.put(id, alpha);
        String data = Arrays.equals(alpha, last) ? "" : Base64.encodeToString(alpha, Base64.NO_WRAP);
        JSONArray row = new JSONArray().put(d).put(index).put(requested).put(source.density)
                .put(side).put(data);
        writer.write(row.toString());
        writer.write('\n');
    }
}
