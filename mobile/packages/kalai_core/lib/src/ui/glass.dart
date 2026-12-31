import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

/// Frosted glass, as on the websites' side menus: whatever is behind shows through a blur, tinted
/// towards the theme's own background (deep violet when dark, near-white when light) so every
/// word on it keeps full contrast in both themes.
class GlassPanel extends StatelessWidget {
  const GlassPanel({super.key, required this.child, this.borderRadius = const BorderRadius.horizontal(right: Radius.circular(28))});
  final Widget child;
  final BorderRadius borderRadius;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return ClipRRect(
      borderRadius: borderRadius,
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: borderRadius,
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: dark
                  ? const [Color(0xD92A2066), Color(0xE60A0E24)]
                  : const [Color(0xF2FFFFFF), Color(0xE6EEE8FF)],
            ),
            border: Border(right: BorderSide(color: dark ? const Color(0x1FFFFFFF) : const Color(0x1A10152C))),
          ),
          child: child,
        ),
      ),
    );
  }
}
