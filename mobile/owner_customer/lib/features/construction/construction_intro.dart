import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

/// The construction website's opening ("Scroll to enter"): a walk along the palm-lined path,
/// through the entrance doors, to the Kalai Constructions logo in the lobby, with the same
/// four lines appearing word by word (public/mnm/kalai-scroll-intro, src/components/mnm/ScrollIntro.tsx).
///
/// On the website the visitor's scrolling moves the film. Here it plays by itself and follows
/// the finger: drag up to move forward, down to go back. "Skip intro" ends it at once.
class ConstructionIntro extends StatefulWidget {
  const ConstructionIntro({super.key, required this.onDone});
  final VoidCallback onDone;

  /// Shown once each time the app is opened, so returning to Construction goes straight in.
  static bool shownThisLaunch = false;

  static const frameCount = 67;
  static String frame(int i) => 'assets/intro/f${(i + 1).toString().padLeft(3, '0')}.webp';
  static const ending = 'assets/intro/ending.webp';

  @override
  State<ConstructionIntro> createState() => _ConstructionIntroState();
}

class _ConstructionIntroState extends State<ConstructionIntro> with SingleTickerProviderStateMixin {
  // The website reaches the logo wall at 81.2% of the scroll (scroll-intro.js `HOLD`).
  static const _hold = 0.812;

  // The website's lines and when they show (data-from / data-to).
  static const _lines = [
    (0.0, 0.15, 'Every great place begins with a vision.', 'Yours could begin here.', false),
    (0.18, 0.32, 'We give it a foundation.', 'Planning, permitting and construction, managed by one team.', true),
    (0.345, 0.475, 'Built on trust. Made to last.', 'Durability and safety at every stage.', false),
    (0.5, 0.62, 'Step inside.', 'See what we can build together.', false),
  ];

  late final _play = AnimationController(vsync: this, duration: const Duration(seconds: 11));
  bool _finished = false;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _play.addStatusListener((s) {
      if (s == AnimationStatus.completed) _finish();
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_ready) return;
    _ready = true;
    // Load every frame first so the film plays smoothly, then start.
    Future.wait([
      for (var i = 0; i < ConstructionIntro.frameCount; i++) precacheImage(AssetImage(ConstructionIntro.frame(i)), context),
      precacheImage(const AssetImage(ConstructionIntro.ending), context),
    ]).whenComplete(() {
      if (mounted && !_finished) _play.forward();
    });
  }

  void _finish() {
    if (_finished) return;
    _finished = true;
    ConstructionIntro.shownThisLaunch = true;
    widget.onDone();
  }

  @override
  void dispose() {
    _play.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final size = MediaQuery.sizeOf(context);
    return GestureDetector(
      onVerticalDragStart: (_) => _play.stop(),
      onVerticalDragUpdate: (d) => _play.value = (_play.value - d.primaryDelta! / (size.height * 2.2)).clamp(0.0, 1.0),
      onVerticalDragEnd: (_) {
        if (_play.value >= 0.999) {
          _finish();
        } else {
          _play.forward();
        }
      },
      child: AnimatedBuilder(
        animation: _play,
        builder: (context, _) {
          final p = _play.value;
          final atEnd = p >= _hold;
          final index = ((p / _hold).clamp(0.0, 1.0) * (ConstructionIntro.frameCount - 1)).round();
          return ColoredBox(
            color: Colors.black,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.asset(ConstructionIntro.frame(index), fit: BoxFit.cover, gaplessPlayback: true, semanticLabel: 'A walk to a modern building at sunset'),
                AnimatedOpacity(
                  opacity: atEnd ? 1 : 0,
                  duration: const Duration(milliseconds: 600),
                  child: Image.asset(ConstructionIntro.ending, fit: BoxFit.cover, gaplessPlayback: true, semanticLabel: 'The Kalai Constructions logo in the lobby'),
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
                      bottom: size.height * 0.2,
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
                            style: text.bodyLarge?.copyWith(color: Colors.white.withValues(alpha: 0.9), shadows: const [Shadow(blurRadius: 8, color: Colors.black54)]),
                          ),
                        ],
                      ),
                    ),
                if (p < 0.08)
                  Positioned(
                    bottom: 40 + MediaQuery.paddingOf(context).bottom,
                    left: 0,
                    right: 0,
                    child: Column(children: [
                      Text('Swipe up to enter', style: text.labelLarge?.copyWith(color: Colors.white)),
                      const SizedBox(height: 6),
                      const Icon(Icons.keyboard_double_arrow_up_rounded, color: Colors.white70),
                    ]),
                  ),
                Positioned(
                  right: 16,
                  bottom: 24 + MediaQuery.paddingOf(context).bottom,
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 40),
                      foregroundColor: Colors.white,
                      backgroundColor: Colors.black38,
                      side: const BorderSide(color: Colors.white54),
                    ),
                    onPressed: _finish,
                    child: Text(atEnd ? 'Enter' : 'Skip intro'),
                  ),
                ),
                Positioned(
                  top: MediaQuery.paddingOf(context).top,
                  left: 0,
                  right: 0,
                  child: LinearProgressIndicator(value: p, minHeight: 3, color: const Color(0xFFF59E0B), backgroundColor: Colors.white12),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
