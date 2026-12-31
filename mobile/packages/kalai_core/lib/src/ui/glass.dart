import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import 'theme.dart';

/// The glassmorphism used on the websites' side menus, for the apps.
///
/// Every screen sits on [GlassBackdrop]: the theme's background with soft violet and cyan glows.
/// Glass surfaces ([GlassPanel], [GlassBar] and the theme's cards) let those glows show through a
/// strong blur, with a bright edge and a soft shine along the top. The tint is light enough to see
/// through and deep enough that every word stays crisp: white on dark glass, ink on light glass.
class Glass {
  const Glass._();

  static bool isDark(BuildContext context) => Theme.of(context).brightness == Brightness.dark;

  /// The pane itself: a see-through tint with a shine along the top.
  static Gradient fill(bool dark) => dark
      ? const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0x47513BAA), Color(0x6B0C1028)],
        )
      : const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xB8FFFFFF), Color(0x8CF4F0FF)],
        );

  static Color edge(bool dark) => dark ? const Color(0x2EFFFFFF) : const Color(0xD9FFFFFF);

  /// The current item in a menu or bar, as on the websites: a glowing violet-to-cyan pill.
  static const activeGradient = LinearGradient(colors: [Color(0xD98B5CF6), Color(0x8C38D9F8)]);
  static List<BoxShadow> activeGlow = [BoxShadow(color: KalaiColors.violet.withValues(alpha: 0.45), blurRadius: 18, offset: const Offset(0, 6))];
}

/// The theme's background with the websites' colour glows, behind every screen.
class GlassBackdrop extends StatelessWidget {
  const GlassBackdrop({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final dark = Glass.isDark(context);
    Widget glow(Alignment at, double size, Color color) => Align(
          alignment: at,
          child: IgnorePointer(
            child: Container(
              width: size,
              height: size,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
              ),
            ),
          ),
        );
    return ColoredBox(
      color: dark ? KalaiColors.ink : const Color(0xFFF3F2FB),
      child: Stack(
        fit: StackFit.expand,
        children: [
          glow(const Alignment(-1.4, -1.1), 520, dark ? const Color(0x668B5CF6) : const Color(0x66A78BFA)),
          glow(const Alignment(1.5, -0.2), 460, dark ? const Color(0x336D3BE6) : const Color(0x40C4B5FD)),
          glow(const Alignment(-1.3, 1.2), 480, dark ? const Color(0x3D38D9F8) : const Color(0x5967E8F9)),
          child,
        ],
      ),
    );
  }
}

/// A frosted glass pane: the side menu, sheets and floating panels.
class GlassPanel extends StatelessWidget {
  const GlassPanel({super.key, required this.child, this.borderRadius = const BorderRadius.all(Radius.circular(28)), this.blur = 26});
  final Widget child;
  final BorderRadius borderRadius;
  final double blur;

  @override
  Widget build(BuildContext context) {
    final dark = Glass.isDark(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        boxShadow: [BoxShadow(color: dark ? const Color(0x99030514) : const Color(0x3330245C), blurRadius: 40, offset: const Offset(0, 18))],
      ),
      child: ClipRRect(
        borderRadius: borderRadius,
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: blur, sigmaY: blur),
          child: DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: borderRadius,
              gradient: Glass.fill(dark),
              border: Border.all(color: Glass.edge(dark)),
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// The bottom bar on glass: rounded at the top, floating over the page's glows.
class GlassBar extends StatelessWidget {
  const GlassBar({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => GlassPanel(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        child: Material(type: MaterialType.transparency, child: child),
      );
}
