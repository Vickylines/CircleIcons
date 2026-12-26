/*
 * Copyright (C) 2024 The Android Open Source Project
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.yusd.circleicons;

/** AOSP monochrome contrast stretch shared by Android and the offline preview. */
final class MonoContrast {
    static boolean stretch(byte[] alpha, int edgeSize) {
        int min = 0xFF;
        int max = 0;
        for (byte b : alpha) {
            min = Math.min(min, b & 0xFF);
            max = Math.max(max, b & 0xFF);
        }

        if (min < max) {
            // rescale pixels to increase contrast
            float range = max - min;

            // A bright background needs the opposite polarity.
            int sum = 0;
            for (int i = 0; i < edgeSize; i++) {
                sum += (alpha[i] & 0xFF);
                sum += (alpha[alpha.length - 1 - i] & 0xFF);
            }
            float edgeAverage = sum / (edgeSize * 2f);
            float edgeMapped = (edgeAverage - min) / range;
            boolean flipColor = edgeMapped > .5f;

            for (int i = 0; i < alpha.length; i++) {
                int p = alpha[i] & 0xFF;
                int p2 = Math.round((p - min) * 0xFF / range);
                alpha[i] = flipColor ? (byte) (255 - p2) : (byte) (p2);
            }
            return true;
        }
        return false;
    }
}
