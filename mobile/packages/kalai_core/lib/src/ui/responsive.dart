import 'package:flutter/material.dart';

import 'glass.dart';

/// Keeps the phone's text-size setting but stops very large sizes from breaking layouts:
/// text grows up to [max] times, which still helps people who use bigger text.
Widget clampTextScale(BuildContext context, Widget? child, {double max = 1.15}) {
  final media = MediaQuery.of(context);
  return MediaQuery(
    data: media.copyWith(textScaler: media.textScaler.clamp(minScaleFactor: 0.9, maxScaleFactor: max)),
    child: child ?? const SizedBox.shrink(),
  );
}

/// One item of [CompactNavBar].
class CompactNavItem {
  const CompactNavItem(this.icon, this.selectedIcon, this.label);
  final IconData icon;
  final IconData selectedIcon;
  final String label;
}

/// A bottom bar whose labels always fit on one line: each label shrinks to its slot's width,
/// so five sections fit on a narrow phone with large text, and nothing wraps or overflows.
class CompactNavBar extends StatelessWidget {
  const CompactNavBar({super.key, required this.items, required this.selected, required this.onSelected});
  final List<CompactNavItem> items;
  final int selected;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return GlassBar(
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 66,
          child: Row(
            children: [
              for (final (i, item) in items.indexed)
                Expanded(
                  child: Semantics(
                    selected: i == selected,
                    button: true,
                    label: item.label,
                    child: InkWell(
                      onTap: () => onSelected(i),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 6),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            AnimatedContainer(
                              duration: const Duration(milliseconds: 200),
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                              // The current section: the websites' glowing violet-to-cyan pill.
                              decoration: BoxDecoration(
                                gradient: i == selected ? Glass.activeGradient : null,
                                boxShadow: i == selected ? Glass.activeGlow : null,
                                borderRadius: BorderRadius.circular(16),
                              ),
                              child: Icon(i == selected ? item.selectedIcon : item.icon,
                                  size: 24, color: i == selected ? Colors.white : scheme.onSurfaceVariant),
                            ),
                            const SizedBox(height: 4),
                            SizedBox(
                              height: 16,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Text(
                                  item.label,
                                  maxLines: 1,
                                  textScaler: TextScaler.noScaling,
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: i == selected ? FontWeight.w800 : FontWeight.w500,
                                    color: i == selected ? scheme.primary : scheme.onSurfaceVariant,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
