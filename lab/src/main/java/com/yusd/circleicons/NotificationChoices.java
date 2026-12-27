package com.yusd.circleicons;

import android.os.Bundle;
import com.yusd.circleicons.IconAsset.Density;

import java.util.ArrayList;
import java.util.EnumSet;

/** Per-image choices survive rotation, process recreation and a cancelled picker. */
final class NotificationChoices {
    Density current = Density.MDPI;
    private final EnumSet<Density> offered = EnumSet.noneOf(Density.class);
    private final EnumSet<Density> chosen = EnumSet.noneOf(Density.class);
    private EnumSet<Density> previous;

    void bind(IconReview review, Bundle saved) {
        offered.clear();
        chosen.clear();
        previous = null;
        for (Density d : Density.values()) {
            if (review.notifications.get(d).proof.improved()) offered.add(d);
        }
        if (saved != null && saved.containsKey("corrections")) {
            current = Density.valueOf(saved.getString("density", Density.MDPI.name()));
            chosen.addAll(read(saved, "corrections"));
            if (saved.containsKey("beforeBatch")) previous = read(saved, "beforeBatch");
        }
    }

    boolean used(Density d) {
        return chosen.contains(d);
    }

    int count() {
        return chosen.size();
    }

    int remaining() {
        return offered.size() - chosen.size();
    }

    boolean canUndo() {
        return previous != null;
    }

    void choose(boolean apply) {
        previous = null;
        if (apply && offered.contains(current)) chosen.add(current);
        else chosen.remove(current);
    }

    void toggleBatch() {
        if (previous == null) {
            previous = chosen.clone();
            chosen.addAll(offered);
        } else {
            chosen.clear();
            chosen.addAll(previous);
            previous = null;
        }
    }

    void save(Bundle state) {
        state.putString("density", current.name());
        state.putStringArrayList("corrections", labels(chosen));
        if (previous != null) state.putStringArrayList("beforeBatch", labels(previous));
    }

    private static ArrayList<String> labels(EnumSet<Density> group) {
        ArrayList<String> result = new ArrayList<>(group.size());
        for (Density d : group) result.add(d.name());
        return result;
    }

    private EnumSet<Density> read(Bundle state, String key) {
        ArrayList<String> names = state.getStringArrayList(key);
        EnumSet<Density> restored = EnumSet.noneOf(Density.class);
        for (Density d : offered) if (names.contains(d.name())) restored.add(d);
        return restored;
    }
}
