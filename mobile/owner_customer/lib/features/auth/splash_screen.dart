import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import 'brand_logo.dart';

/// Shown while the saved session and the account's role are checked, or when that check fails.
/// The router moves on as soon as the role is known.
class SplashScreen extends ConsumerWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider);
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: KalaiColors.brandGradient),
        child: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: account.hasError ? _Problem(failure: AppFailure.from(account.error!)) : const _AnimatedMark(),
            ),
          ),
        ),
      ),
    );
  }
}

/// The mark grows in with a soft glow, then the name and a thin loading bar fade in.
class _AnimatedMark extends StatefulWidget {
  const _AnimatedMark();

  @override
  State<_AnimatedMark> createState() => _AnimatedMarkState();
}

class _AnimatedMarkState extends State<_AnimatedMark> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100))..forward();
  late final _scale = CurvedAnimation(parent: _controller, curve: const Interval(0, 0.7, curve: Curves.easeOutBack));
  late final _fade = CurvedAnimation(parent: _controller, curve: const Interval(0.45, 1, curve: Curves.easeOut));

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        ScaleTransition(scale: Tween(begin: 0.6, end: 1.0).animate(_scale), child: const KalaiTile(size: 96)),
        const SizedBox(height: 22),
        FadeTransition(
          opacity: _fade,
          child: Column(
            children: [
              Text('Kalai Business', style: text.headlineSmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              Text('Three businesses. One vision.', style: text.bodyMedium?.copyWith(color: Colors.white70)),
              const SizedBox(height: 28),
              const SizedBox(
                width: 120,
                child: ClipRRect(
                  borderRadius: BorderRadius.all(Radius.circular(4)),
                  child: LinearProgressIndicator(minHeight: 3, color: KalaiColors.cyan, backgroundColor: Colors.white24),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Problem extends ConsumerWidget {
  const _Problem({required this.failure});
  final AppFailure failure;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final text = Theme.of(context).textTheme;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const BrandLogo(size: 64),
        const SizedBox(height: 24),
        Text(failure.message, textAlign: TextAlign.center, style: text.titleMedium?.copyWith(color: Colors.white)),
        const SizedBox(height: 24),
        FilledButton.tonal(onPressed: () => ref.invalidate(accountProvider), child: const Text('Try again')),
        const SizedBox(height: 8),
        TextButton(
          onPressed: () => ref.read(authServiceProvider).signOut(),
          child: const Text('Sign out', style: TextStyle(color: Colors.white)),
        ),
      ],
    );
  }
}
