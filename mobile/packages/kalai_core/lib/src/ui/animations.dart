import 'package:flutter/material.dart';

/// A headline whose words rise and fade in one after another, like the website's hero titles
/// (`eco-word`, the construction intro's `<span>` words and the home page headline).
/// Respects the phone's "remove animations" setting.
class StaggeredWords extends StatefulWidget {
  const StaggeredWords(
    this.text, {
    super.key,
    this.style,
    this.delay = Duration.zero,
    this.step = const Duration(milliseconds: 90),
    this.textAlign = TextAlign.start,
  });

  final String text;
  final TextStyle? style;
  final Duration delay;
  final Duration step;
  final TextAlign textAlign;

  @override
  State<StaggeredWords> createState() => _StaggeredWordsState();
}

class _StaggeredWordsState extends State<StaggeredWords> with TickerProviderStateMixin {
  late List<String> _words;
  AnimationController? _controller;

  @override
  void initState() {
    super.initState();
    _setUp();
  }

  @override
  void didUpdateWidget(StaggeredWords old) {
    super.didUpdateWidget(old);
    if (old.text != widget.text) {
      _controller?.dispose();
      _setUp();
    }
  }

  void _setUp() {
    _words = widget.text.split(RegExp(r'(?<=\s)'));
    final perWord = widget.step.inMilliseconds;
    final total = widget.delay.inMilliseconds + perWord * _words.length + 500;
    _controller = AnimationController(
      vsync: this,
      duration: Duration(milliseconds: total),
    )..forward();
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) {
      return Text(widget.text, style: widget.style, textAlign: widget.textAlign);
    }
    final controller = _controller!;
    final totalMs = controller.duration!.inMilliseconds;
    // Screen readers hear the headline once, as one sentence.
    return Semantics(
      label: widget.text,
      excludeSemantics: true,
      child: AnimatedBuilder(
        animation: controller,
        builder: (context, _) {
          final now = controller.value * totalMs;
          return Text.rich(
            TextSpan(
              children: [
                for (final (i, word) in _words.indexed)
                  WidgetSpan(
                    alignment: PlaceholderAlignment.baseline,
                    baseline: TextBaseline.alphabetic,
                    child: Builder(
                      builder: (_) {
                        final start = widget.delay.inMilliseconds + widget.step.inMilliseconds * i;
                        final t = Curves.easeOutCubic.transform(((now - start) / 500).clamp(0.0, 1.0));
                        return Opacity(
                          opacity: t,
                          child: Transform.translate(
                            offset: Offset(0, 14 * (1 - t)),
                            child: Text(word, style: widget.style),
                          ),
                        );
                      },
                    ),
                  ),
              ],
            ),
            textAlign: widget.textAlign,
          );
        },
      ),
    );
  }
}

/// A whole number that counts up from zero when it first appears, like the website's figures.
/// Any non-numeric text (for example "₹1,250") is shown as it is, with a fade.
class CountUpText extends StatelessWidget {
  const CountUpText(this.value, {super.key, this.style, this.duration = const Duration(milliseconds: 1200)});
  final String value;
  final TextStyle? style;
  final Duration duration;

  @override
  Widget build(BuildContext context) {
    final number = int.tryParse(value);
    if (number == null || MediaQuery.disableAnimationsOf(context)) {
      return TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1),
        duration: const Duration(milliseconds: 500),
        builder: (_, t, child) => Opacity(opacity: t, child: child),
        child: Text(value, style: style),
      );
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: number.toDouble()),
      duration: duration,
      curve: Curves.easeOutCubic,
      builder: (_, v, _) => Text('${v.round()}', style: style),
    );
  }
}
