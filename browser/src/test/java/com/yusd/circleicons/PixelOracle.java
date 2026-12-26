package com.yusd.circleicons;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

/** Small binary pipe used by kernel.mjs. All comparisons include the full scratch arrays. */
public final class PixelOracle {
    private static final int TILE = 256 * 256, MASK = 128 * 128, PLATE = 64 * 64;
    private static final BufferedInputStream IN = new BufferedInputStream(System.in);
    private static final BufferedOutputStream OUT = new BufferedOutputStream(System.out);

    public static void main(String[] args) throws IOException {
        int count = IN.read();
        int[] pixels = new int[TILE], mask = new int[MASK], background = new int[PLATE];
        byte[] alpha = new byte[MASK];
        ByteBuffer input = ByteBuffer.allocate(4 * (TILE + MASK) + MASK).order(ByteOrder.LITTLE_ENDIAN);
        ByteBuffer output = ByteBuffer.allocate(input.capacity() + 4 * PLATE + 2 + 6 * 8).order(ByteOrder.LITTLE_ENDIAN);
        for (int i = 0; i < count; i++) {
            IN.readNBytes(input.array(), 0, input.capacity());
            input.clear();
            input.asIntBuffer().get(pixels).get(mask);
            input.position(4 * (TILE + MASK)).get(alpha);
            LauncherPlan plan = LauncherPlan.prepare(pixels);
            PlateMask.Result mode = PlateMask.extract(mask, 128);
            MonoContrast.stretch(alpha, 128 * 16);
            output.clear();
            output.put((byte) (plan == null ? 0 : plan.gradient() ? 1 : plan.plate ? 2 : 3));
            output.put((byte) mode.ordinal());
            if (plan == null) {
                Arrays.fill(background, 0);
                for (int j = 0; j < 6; j++) output.putDouble(0);
            } else {
                output.putDouble(plan.left).putDouble(plan.top).putDouble(plan.width).putDouble(plan.height);
                output.putDouble(plan.widthFraction).putDouble(plan.heightFraction);
                if (plan.gradient()) background = plan.ramp(64, .25f);
                else Arrays.fill(background, plan.base);
            }
            output.asIntBuffer().put(pixels).put(mask).put(background);
            output.position(output.capacity() - alpha.length).put(alpha);
            OUT.write(output.array());
        }
        OUT.flush();
    }
}
