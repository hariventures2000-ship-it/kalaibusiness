import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import 'landing_screen.dart' show OwnerEntry;

/// The front page for people who are not signed in: Kalai Agency and its three businesses.
/// The words are the website's own (messages/en.json: `hero` and `business.*`).
class AgencyLandingScreen extends StatelessWidget {
  const AgencyLandingScreen({super.key});

  static const _businesses = [
    (
      Business.travels,
      'assets/images/travel-mountain-road.jpg',
      'Every journey, well looked after.',
      'Discover comfortable and reliable travel solutions with Kalai Travels. We focus on making every journey convenient, safe, and memorable through dependable travel services.',
      'Explore Travels',
      '/welcome/travels',
    ),
    (
      Business.ecoPlates,
      'assets/images/eco-plate-table.jpg',
      'Serve well. Waste less.',
      'Choose a more sustainable future with Kalai Eco Plates. We offer eco-friendly plate solutions that encourage responsible consumption and environmentally conscious choices.',
      'Explore Eco Plates',
      '/shop',
    ),
    (
      Business.construction,
      'assets/images/mnm-homes.jpg',
      'Drawn with care. Built to last.',
      'Build your vision with Kalai Construction. We are committed to quality, dependable workmanship, and creating spaces that bring ideas to life.',
      'Explore Construction',
      '/construction',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final top = MediaQuery.paddingOf(context).top;
    return Scaffold(
      backgroundColor: KalaiColors.navy,
      body: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [KalaiColors.navy, KalaiColors.plum],
                ),
              ),
              padding: EdgeInsets.fromLTRB(22, top + 8, 8, 30),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const KalaiMark(size: 30),
                      const SizedBox(width: 10),
                      Text('KALAI AGENCY', style: text.titleSmall?.copyWith(color: Colors.white, letterSpacing: 1.6, fontWeight: FontWeight.w800)),
                      const Spacer(),
                      TextButton(onPressed: () => context.push('/login'), child: const Text('Sign in', style: TextStyle(color: Colors.white))),
                      const OwnerEntry(),
                    ],
                  ),
                  const SizedBox(height: 36),
                  Reveal(
                    delay: const Duration(milliseconds: 120),
                    child: StaggeredWords(
                      'Three businesses. One vision. Infinite possibilities.',
                      step: const Duration(milliseconds: 140),
                      style: text.displaySmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800, height: 1.08),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Padding(
                    padding: const EdgeInsets.only(right: 14),
                    child: Reveal(
                      delay: const Duration(milliseconds: 260),
                      child: Text(
                        'Welcome to Kalai Agency – bringing together travel, sustainable products, and construction services under one trusted name.',
                        style: text.bodyLarge?.copyWith(color: Colors.white.withValues(alpha: 0.86), height: 1.45),
                      ),
                    ),
                  ),
                  const SizedBox(height: 22),
                  Padding(
                    padding: const EdgeInsets.only(right: 14),
                    child: Row(
                      children: [
                        Expanded(child: FilledButton(onPressed: () => context.push('/register'), child: const Text('Create account'))),
                        const SizedBox(width: 12),
                        Expanded(
                          child: OutlinedButton(
                            style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: BorderSide(color: Colors.white.withValues(alpha: 0.6))),
                            onPressed: () => context.push('/login'),
                            child: const Text('Sign in'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
            sliver: SliverList.list(
              children: [
                Text('OUR THREE BUSINESSES',
                    style: text.labelMedium?.copyWith(color: KalaiColors.cyan, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
                const SizedBox(height: 12),
                for (final (i, b) in _businesses.indexed)
                  Reveal(
                    delay: Duration(milliseconds: 120 * i),
                    child: _BusinessPanel(business: b.$1, image: b.$2, title: b.$3, text: b.$4, action: b.$5, onTap: () => context.push(b.$6)),
                  ),
                const SizedBox(height: 8),
                Text(
                  'We believe in delivering quality, reliability, and customer satisfaction through every business we operate.',
                  textAlign: TextAlign.center,
                  style: text.bodyMedium?.copyWith(color: Colors.white70, height: 1.45),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _BusinessPanel extends StatelessWidget {
  const _BusinessPanel({required this.business, required this.image, required this.title, required this.text, required this.action, required this.onTap});
  final Business business;
  final String image;
  final String title;
  final String text;
  final String action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Material(
        color: Colors.white.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(22),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(height: 170, child: Image.asset(image, fit: BoxFit.cover)),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [
                      Icon(business.icon, color: business.color, size: 20),
                      const SizedBox(width: 8),
                      Text(business.name, style: theme.titleMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                    ]),
                    const SizedBox(height: 6),
                    Text(title, style: theme.titleLarge?.copyWith(color: Colors.white, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 6),
                    Text(text, style: theme.bodyMedium?.copyWith(color: Colors.white70, height: 1.45)),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton.icon(
                        onPressed: onTap,
                        iconAlignment: IconAlignment.end,
                        icon: Icon(Icons.arrow_forward_rounded, color: business.color),
                        label: Text(action, style: TextStyle(color: business.color, fontWeight: FontWeight.w700)),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
