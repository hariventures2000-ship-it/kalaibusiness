import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

/// Shown when the build was made without the Supabase settings (env/dev.json).
class NotConfiguredScreen extends StatelessWidget {
  const NotConfiguredScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: SafeArea(
        child: EmptyState(
          icon: Icons.settings_suggest_outlined,
          title: 'App not configured',
          message: 'Build the app with --dart-define-from-file=env/dev.json so it can reach the Kalai Agency server. '
              'See mobile/README.md.',
        ),
      ),
    );
  }
}
