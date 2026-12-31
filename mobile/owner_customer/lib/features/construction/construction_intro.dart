import 'dart:async';

import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

/// The construction website's opening ("Scroll to enter"): a walk along the palm-lined path,
/// through the entrance doors, to the Kalai Constructions logo in the lobby, with the same
/// four lines appearing word by word (public/mnm/kalai-scroll-intro, src/components/mnm/ScrollIntro.tsx).
///
/// As on the website, the page's own scrolling moves the film: the intro is the first part of
/// the construction page, its picture stays in place while the finger scrolls through it, and the
/// page carries on below. "Skip intro" scrolls straight past it.
///
/// The first picture shows at once; the others load in the background in film order, and until a
/// picture is ready the one before it stays on screen.
class ConstructionIntro extends StatefulWidget {
  const ConstructionIntro({super.key, required this.controller, required this.viewportHeight, this.menu});

  /// The construction page's scroll position, which drives the film.
  final ScrollController controller;
  final double viewportHeight;

  /// The side menu button, shown over the film while the page's own bar is out of view.
  final Widget? menu;

  /// How far the finger scrolls through the film, in screen heights (the website uses a tall section too).
  static const screens = 4.0;
  static double heightFor(double viewportHeight) => viewportHeight * screens;

  /// Seen once each time the app is opened: coming back to Construction opens below the film,
  /// and scrolling up plays it again.
  static bool shownThisLaunch = false;

  static const frameCount = 67;
  static String frame(int i) => 'assets/intro/f${(i + 1).toString().padLeft(3, '0')}.webp';
  static const ending = 'assets/intro/ending.webp';

  @override
  State<ConstructionIntro> createState() => _ConstructionIntroState();
}

class _ConstructionIntroState extends State<ConstructionIntro> {
  // The website reaches the logo wall at 81.2% of the scroll (scroll-intro.js `HOLD`).
  static const _hold = 0.812;

  // The website's lines and when they show (data-from / data-to).
  static const _lines = [
    (0.0, 0.15, 'Every great place begins with a vision.', 'Yours could begin here.', false),
    (0.18, 0.32, 'We give it a foundation.', 'Planning, permitting and construction, managed by one team.', true),
    (0.345, 0.475, 'Built on trust. Made to last.', 'Durability and safety at every stage.', false),
    (0.5, 0.62, 'Step inside.', 'See what we can build together.', false),
  ];

  bool _loading = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_loading) return;
    _loading = true;
    unawaited(_loadInBackground());
  }

  /// One picture at a time, in film order, so the next ones are ready by the time the finger gets there.
  Future<void> _loadInBackground() async {
    for (var i = 1; i < ConstructionIntro.frameCount; i++) {
      if (!mounted) return;
      await precacheImage(AssetImage(ConstructionIntro.frame(i)), context);
    }
    if (mounted) await precacheImage(const AssetImage(ConstructionIntro.ending), context);
  }

  double get _length => ConstructionIntro.heightFor(widget.viewportHeight) - widget.viewportHeight;

  void _skip() {
    ConstructionIntro.shownThisLaunch = true;
    widget.controller.animateTo(ConstructionIntro.heightFor(widget.viewportHeight), duration: const Duration(milliseconds: 650), curve: Curves.easeInOutCubic);
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final inset = MediaQuery.paddingOf(context);
    final height = widget.viewportHeight;
    return SizedBox(
      height: ConstructionIntro.heightFor(height),
      child: AnimatedBuilder(
        animation: widget.controller,
        builder: (context, _) {
          final offset = widget.controller.hasClients ? widget.controller.offset : 0.0;
          // The picture stays in place while the section scrolls past it, like the website's sticky stage.
          final top = offset.clamp(0.0, _length);
          final p = (offset / _length).clamp(0.0, 1.0);
          if (p >= 0.999) ConstructionIntro.shownThisLaunch = true;
          final atEnd = p >= _hold;
          final index = ((p / _hold).clamp(0.0, 1.0) * (ConstructionIntro.frameCount - 1)).round();
          return Stack(
            children: [
              Positioned(
                top: top,
                left: 0,
                right: 0,
                height: height,
                child: ColoredBox(
                  color: Colors.black,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      Image.asset(
                        ConstructionIntro.frame(index),
                        fit: BoxFit.cover,
                        gaplessPlayback: true,
                        semanticLabel: 'A walk to a modern building at sunset',
                      ),
                      AnimatedOpacity(
                        opacity: atEnd ? 1 : 0,
                        duration: const Duration(milliseconds: 600),
                        child: Image.asset(
                          ConstructionIntro.ending,
                          fit: BoxFit.cover,
                          gaplessPlayback: true,
                          semanticLabel: 'The Kalai Constructions logo in the lobby',
                        ),
                      ),
                      const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0x55000000), Colors.transparent, Color(0x99000000)],
                            stops: [0, 0.45, 1],
                          ),
                        ),
                      ),
                      for (final (from, to, big, small, left) in _lines)
                        if (p >= from && p <= to)
                          Positioned(
                            left: 24,
                            right: 24,
                            bottom: height * 0.2,
                            child: Column(
                              key: ValueKey(big),
                              crossAxisAlignment: left ? CrossAxisAlignment.start : CrossAxisAlignment.center,
                              children: [
                                StaggeredWords(
                                  big,
                                  textAlign: left ? TextAlign.start : TextAlign.center,
                                  style: text.headlineMedium?.copyWith(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w700,
                                    height: 1.15,
                                    shadows: const [Shadow(blurRadius: 12, color: Colors.black54)],
                                  ),
                                ),
                                const SizedBox(height: 10),
                                StaggeredWords(
                                  small,
                                  delay: const Duration(milliseconds: 350),
                                  step: const Duration(milliseconds: 40),
                                  textAlign: left ? TextAlign.start : TextAlign.center,
                                  style: text.bodyLarge?.copyWith(
                                    color: Colors.white.withValues(alpha: 0.9),
                                    shadows: const [Shadow(blurRadius: 8, color: Colors.black54)],
                                  ),
                                ),
                              ],
                            ),
                          ),
                      if (p < 0.03)
                        Positioned(
                          bottom: 40 + inset.bottom,
                          left: 0,
                          right: 0,
                          child: IgnorePointer(
                            child: Column(
                              children: [
                                Text('Scroll to enter', style: text.labelLarge?.copyWith(color: Colors.white)),
                                const SizedBox(height: 6),
                                const Icon(Icons.keyboard_double_arrow_up_rounded, color: Colors.white70),
                              ],
                            ),
                          ),
                        ),
                      if (p < 0.999)
                        Positioned(
                          right: 16,
                          bottom: 24 + inset.bottom,
                          child: OutlinedButton(
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size(48, 44),
                              foregroundColor: Colors.white,
                              backgroundColor: Colors.black38,
                              side: const BorderSide(color: Colors.white54),
                            ),
                            onPressed: _skip,
                            child: Text(atEnd ? 'Enter' : 'Skip intro'),
                          ),
                        ),
                      if (widget.menu case final menu?) Positioned(top: inset.top + 4, left: 4, child: menu),
                      Positioned(
                        top: inset.top,
                        left: 0,
                        right: 0,
                        child: LinearProgressIndicator(value: p, minHeight: 3, color: const Color(0xFFF59E0B), backgroundColor: Colors.white12),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
