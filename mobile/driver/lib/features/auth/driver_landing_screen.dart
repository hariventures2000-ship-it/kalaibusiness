import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

import 'driver_auth_screens.dart';

/// The driver app's front page before sign-in. Native, not a web view.
///
/// It explains what the app does and, before any permission is asked, exactly when and with whom
/// the phone's location is shared. Everything described here is how the app and the database
/// actually behave. Contact details come from the owner's settings, as on the website.
class DriverLandingScreen extends ConsumerWidget {
  const DriverLandingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final company = ref.watch(companyInfoProvider).value ?? CompanyInfo.empty;
    final theme = Theme.of(context);
    return Scaffold(
      body: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(child: _Hero()),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 28, 20, 0),
            sliver: SliverList.list(
              children: [
                const _Heading(eyebrow: 'Your work day', title: 'Everything for your trips'),
                const _Point(icon: Icons.assignment_outlined, title: 'Trips assigned to you', text: 'Today\'s and upcoming trips the owner gives you, with pickup, drop, time and passengers.'),
                const _Point(icon: Icons.touch_app_outlined, title: 'One button for each step', text: 'Accept, on the way, arrived, start and complete. Every step is saved straight away, and the customer is kept informed.'),
                const _Point(icon: Icons.navigation_outlined, title: 'Navigate and call', text: 'Open directions to the pickup or drop, and call the customer when the trip allows it.'),
                const _Point(icon: Icons.report_gmailerrorred_outlined, title: 'Report a problem', text: 'Tell the owner about a breakdown, delay or other issue from inside the trip.'),
                const SizedBox(height: 30),
                const _Heading(
                  eyebrow: 'Location sharing',
                  title: 'When your location is shared',
                  text: 'Read this before you start. The app asks for location permission only when you start duty.',
                ),
                const _Point(icon: Icons.play_circle_outline, title: 'Only while you are on duty', text: 'Sharing starts when you tap Start duty and agree, and stops when you end duty. Off duty, nothing is shared.'),
                const _Point(icon: Icons.notifications_active_outlined, title: 'Always visible', text: 'While sharing, Android shows a permanent "Kalai Driver: on duty" notification.'),
                const _Point(icon: Icons.visibility_outlined, title: 'Who sees it', text: 'The Kalai Travels owner, and the customer of your current trip from shortly before pickup until the trip ends.'),
                const _Point(icon: Icons.cloud_off_outlined, title: 'Weak signal', text: 'Positions are kept on the phone and sent when the connection returns.'),
                const _Point(icon: Icons.info_outline, title: 'Its limits', text: 'Sharing stops if the app is force-stopped, location is switched off, the phone is turned off, or a battery saver closes the app.'),
                const SizedBox(height: 30),
                const _Heading(eyebrow: 'Support', title: 'Need help?'),
                _Support(company: company),
                const SizedBox(height: 24),
                Text(
                  'Kalai Driver is for drivers registered by Kalai Travels. There is no public sign-up: ask the owner for an account.',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor),
                ),
                SizedBox(height: 24 + MediaQuery.paddingOf(context).bottom),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return SizedBox(
      height: (MediaQuery.sizeOf(context).height * 0.72).clamp(500, 700),
      child: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset('assets/images/travel-driver.jpg', fit: BoxFit.cover, semanticLabel: 'Driver at the wheel of a car at dusk'),
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [KalaiColors.navy.withValues(alpha: 0.5), KalaiColors.plum.withValues(alpha: 0.75), KalaiColors.navy],
                stops: const [0, 0.6, 1],
              ),
            ),
          ),
          Positioned(
            left: 22,
            right: 22,
            bottom: 34,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Reveal(child: KalaiTile(size: 64, gradient: driverTileGradient)),
                const SizedBox(height: 18),
                Reveal(
                  delay: const Duration(milliseconds: 150),
                  child: Text('Kalai Driver', style: text.displaySmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                ),
                const SizedBox(height: 8),
                Reveal(
                  delay: const Duration(milliseconds: 280),
                  child: Text(
                    'Your trips, your duty and your route in one place, for drivers of Kalai Travels.',
                    style: text.bodyLarge?.copyWith(color: Colors.white.withValues(alpha: 0.86), height: 1.45),
                  ),
                ),
                const SizedBox(height: 22),
                Reveal(
                  delay: const Duration(milliseconds: 420),
                  child: SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      onPressed: () => context.push('/login'),
                      icon: const Icon(Icons.login_rounded),
                      label: const Text('Driver sign in'),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading({required this.eyebrow, required this.title, this.text});
  final String eyebrow;
  final String title;
  final String? text;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(eyebrow.toUpperCase(),
              style: theme.textTheme.labelMedium?.copyWith(color: KalaiColors.violet, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(title, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
          if (text != null) ...[
            const SizedBox(height: 6),
            Text(text!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor, height: 1.5)),
          ],
        ],
      ),
    );
  }
}

class _Point extends StatelessWidget {
  const _Point({required this.icon, required this.title, required this.text});
  final IconData icon;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, color: KalaiColors.violet),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 2),
                  Text(text, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor, height: 1.45)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Support extends StatelessWidget {
  const _Support({required this.company});
  final CompanyInfo company;

  @override
  Widget build(BuildContext context) {
    Future<void> open(String? uri) async {
      if (uri == null) return;
      final ok = await launchUrl(Uri.parse(uri), mode: LaunchMode.externalApplication).catchError((_) => false);
      if (!ok && context.mounted) showMessage(context, 'Could not open that', error: true);
    }

    return Card(
      margin: EdgeInsets.zero,
      child: !company.hasAny
          ? const ListTile(leading: Icon(Icons.support_agent_rounded), title: Text('Ask the Kalai Travels owner'))
          : Column(
              children: [
                if (company.phone != null)
                  ListTile(leading: const Icon(Icons.call_outlined), title: const Text('Call the office'), subtitle: Text(company.phone!), onTap: () => open(company.telUri)),
                if (company.whatsapp != null)
                  ListTile(leading: const Icon(Icons.chat_outlined), title: const Text('WhatsApp'), subtitle: Text(company.whatsapp!), onTap: () => open(company.whatsappUri)),
                if (company.email != null)
                  ListTile(leading: const Icon(Icons.mail_outline), title: const Text('Email'), subtitle: Text(company.email!), onTap: () => open(company.mailUri)),
              ],
            ),
    );
  }
}
