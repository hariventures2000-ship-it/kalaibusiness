import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

import '../common/side_menu.dart';
import '../eco/eco_widgets.dart' show EcoImage;
import 'construction_intro.dart';
import 'construction_providers.dart';

/// Kalai Construction: the same wording, photos, services and contact details as its website
/// (src/lib/mnm/content.ts), plus projects the owner published. Open to everyone; a quotation
/// request needs an account so the customer can follow the answer in the app.
class ConstructionScreen extends ConsumerWidget {
  const ConstructionScreen({super.key});

  // From src/lib/mnm/content.ts (company, slides, about, services, reasons).
  static const phone = '+91 77088 11449';
  static const email = 'support@kalaibusiness.com';
  static const whatsapp = 'https://wa.me/917708811449';
  static const directions = 'https://www.google.com/maps/dir/?api=1&destination=11.2402175,78.1740265';
  static const address = 'Kalai Constructions, Namakkal';

  static const services = [
    (Icons.business_rounded, 'Commercial Construction', 'Commercial spaces that balance functionality, aesthetics, and long-term durability.'),
    (Icons.account_balance_rounded, 'Government Infrastructure', 'From roads and bridges to public facilities, built for durability, safety, and cost-efficiency.'),
    (Icons.factory_rounded, 'Industrial Facilities', 'Warehouses, manufacturing plants, and processing centers engineered for heavy operational demands.'),
    (Icons.holiday_village_rounded, 'Urban & Residential Projects', 'Spaces that are comfortable, safe, and built to last, from single complexes to whole communities.'),
  ];

  static const reasons = ['Quality Construction', 'On-Time Delivery', 'Transparent Pricing', 'Experienced Team', 'Smart Work & Innovation', 'End-to-End Solution'];

  static const highlights = [(35, 'Proven Excellence'), (20, 'Public Works & Infrastructure Contractor')];

  static const strengths = [
    ('Precision Civil Engineering', 'From site surveys to structural design, our engineers combine advanced technology with hands-on experience.'),
    ('Strict Safety & Compliance Standards', "Safety isn't a checkbox for us — it's woven into every phase of our work."),
    ('100% On-Time Project Delivery', 'Projects on or ahead of deadline, without compromising on quality or safety.'),
    ('Sustainable & Eco-Friendly Construction', "Building for today shouldn't mean compromising tomorrow."),
  ];

  static const clients = ['Indian Railways', 'TNPHC', 'NLC', 'PWD', 'CMWSSB', 'ELCOT', 'HR&CE', 'Yokogawa', 'GC'];

  /// Real photographs from the construction website's gallery.
  static const gallery = [
    ('mnm-police', 'C5 Kothavalchavadi Police Station'),
    ('mnm-homes', 'Housing colony from the air'),
    ('mnm-civic', 'Two-storey building on a city road'),
    ('mnm-road', 'Fresh asphalt under the roller'),
    ('mnm-campus', 'Courtyard building from the air'),
    ('mnm-redroof', 'Building with red roofs and concrete yard'),
  ];

  Future<void> _open(BuildContext context, String uri) async {
    final ok = await launchUrl(Uri.parse(uri), mode: LaunchMode.externalApplication).catchError((_) => false);
    if (!ok && context.mounted) showMessage(context, 'Could not open that', error: true);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final signedIn = ref.watch(accountProvider).value != null;
    final projects = ref.watch(constructionProjectsProvider).value ?? const <ConstructionProject>[];
    const amber = Color(0xFFF59E0B);

    return Scaffold(
      body: _IntroScroll(
        menu: menuButton(context, color: Colors.white),
        builder: (controller, intro) => CustomScrollView(
        controller: controller,
        slivers: [
          // The website's walk-in film, scrolled through like on the website.
          SliverToBoxAdapter(child: intro),
          SliverAppBar(
            expandedHeight: 460,
            pinned: true,
            backgroundColor: KalaiColors.navy,
            foregroundColor: Colors.white,
            title: const Text('Kalai Construction'),
            leading: menuButton(context, color: Colors.white),
            flexibleSpace: const FlexibleSpaceBar(background: _HeroSlider()),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 120),
            sliver: SliverList.list(
              children: [
                Text('We build trust with quality', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text(
                  'KALAI CONSTRUCTION delivers high-performance civil engineering, commercial developments, and public infrastructure across Tamil Nadu.',
                  style: theme.textTheme.bodyMedium?.copyWith(height: 1.5),
                ),
                const SectionTitle('Our services'),
                for (final (icon, title, text) in services)
                  Card(
                    child: ListTile(
                      leading: CircleAvatar(backgroundColor: amber.withValues(alpha: 0.15), child: Icon(icon, color: amber)),
                      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text(text),
                    ),
                  ),
                const SectionTitle('Our highlights'),
                Row(
                  children: [
                    for (final (amount, title) in highlights)
                      Expanded(
                        child: Card(
                          color: KalaiColors.navy,
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _CountUp(to: amount, suffix: ' Cr', style: theme.textTheme.headlineMedium?.copyWith(color: amber, fontWeight: FontWeight.w900)),
                                const SizedBox(height: 4),
                                Text(title, style: theme.textTheme.bodySmall?.copyWith(color: Colors.white)),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
                const SectionTitle('Why choose us'),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [for (final r in reasons) Chip(avatar: const Icon(Icons.check_circle, size: 18, color: amber), label: Text(r))],
                ),
                const SizedBox(height: 12),
                for (final (i, (title, text)) in strengths.indexed)
                  Reveal(
                    delay: Duration(milliseconds: 80 * i),
                    child: Card(
                      child: ListTile(
                        leading: CircleAvatar(backgroundColor: amber.withValues(alpha: 0.15), child: Text('${i + 1}', style: const TextStyle(color: amber, fontWeight: FontWeight.w900))),
                        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text(text),
                      ),
                    ),
                  ),
                const SectionTitle('Our clients'),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [for (final c in clients) Chip(avatar: const Icon(Icons.apartment_rounded, size: 16), label: Text(c))],
                ),
                if (projects.isNotEmpty) ...[
                  const SectionTitle('Our projects'),
                  for (final p in projects)
                    Card(
                      clipBehavior: Clip.antiAlias,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (p.images.isNotEmpty) AspectRatio(aspectRatio: 16 / 9, child: EcoImage(p.images.first, radius: 0)),
                          ListTile(
                            title: Text(p.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                            subtitle: Text([p.category, p.location, Fmt.titleCase(p.status)].whereType<String>().join(' · ')),
                          ),
                        ],
                      ),
                    ),
                ],
                const SectionTitle('Our work'),
                SizedBox(
                  height: 170,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: gallery.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 10),
                    itemBuilder: (_, i) => SizedBox(
                      width: 230,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(16),
                              child: Image.asset('assets/images/${gallery[i].$1}.jpg', width: 230, fit: BoxFit.cover, semanticLabel: gallery[i].$2),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(gallery[i].$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Reveal(
                  child: Container(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(24),
                      image: const DecorationImage(image: AssetImage('assets/images/mnm-brickwork.jpg'), fit: BoxFit.cover, opacity: 0.35),
                      color: KalaiColors.navy,
                    ),
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Ready to build your dream project?', style: theme.textTheme.titleLarge?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 6),
                        Text("Let's discuss your project — get a free consultation today.", style: theme.textTheme.bodyMedium?.copyWith(color: Colors.white70)),
                        const SizedBox(height: 12),
                        FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: amber, foregroundColor: KalaiColors.navy),
                          onPressed: () => context.push(signedIn ? '/customer/quotation' : '/login'),
                          child: const Text('Get a free quotation'),
                        ),
                      ],
                    ),
                  ),
                ),
                const SectionTitle('Contact'),
                Card(
                  child: Column(
                    children: [
                      ListTile(leading: const Icon(Icons.call_outlined), title: const Text('Call'), subtitle: const Text(phone), onTap: () => _open(context, 'tel:+917708811449')),
                      ListTile(leading: const Icon(Icons.chat_outlined), title: const Text('WhatsApp'), subtitle: const Text(phone), onTap: () => _open(context, whatsapp)),
                      ListTile(leading: const Icon(Icons.mail_outline), title: const Text('Email'), subtitle: const Text(email), onTap: () => _open(context, 'mailto:$email')),
                      ListTile(leading: const Icon(Icons.place_outlined), title: const Text('Address'), subtitle: const Text(address), onTap: () => _open(context, directions)),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: amber, foregroundColor: KalaiColors.navy, minimumSize: const Size.fromHeight(52)),
            onPressed: () => context.push(signedIn ? '/customer/quotation' : '/login'),
            icon: const Icon(Icons.request_quote_outlined),
            label: Text(signedIn ? 'Request a free quotation' : 'Sign in to request a quotation'),
          ),
        ),
      ),
    );
  }
}

/// Owns the construction page's scroll position, which also drives the opening film, and opens
/// below the film when it was already seen since the app started.
class _IntroScroll extends StatefulWidget {
  const _IntroScroll({required this.builder, this.menu});
  final Widget Function(ScrollController controller, Widget intro) builder;
  final Widget? menu;

  @override
  State<_IntroScroll> createState() => _IntroScrollState();
}

class _IntroScrollState extends State<_IntroScroll> {
  ScrollController? _controller;

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, box) {
      final height = box.maxHeight;
      final controller = _controller ??= ScrollController(
        initialScrollOffset: ConstructionIntro.shownThisLaunch ? ConstructionIntro.heightFor(height) : 0,
      );
      return widget.builder(controller, ConstructionIntro(controller: controller, viewportHeight: height, menu: widget.menu));
    });
  }
}

/// The website's hero slider: three slides that change on their own, each photo slowly zooming
/// while its words rise in, with dots to jump between them.
class _HeroSlider extends StatefulWidget {
  const _HeroSlider();

  @override
  State<_HeroSlider> createState() => _HeroSliderState();
}

class _HeroSliderState extends State<_HeroSlider> with SingleTickerProviderStateMixin {
  // From src/lib/mnm/content.ts `slides`.
  static const _slides = [
    ('assets/images/mnm-homes.jpg', 'We build your dream home',
        'Building with quality and delivering with pride — from concept to handover, KALAI CONSTRUCTION turns your vision into a home you\'ll love for generations.'),
    ('assets/images/mnm-road.jpg', 'Built for generations',
        'From roads and bridges to public facilities, we prioritize durability, safety, and cost-efficiency at every stage.'),
    ('assets/images/mnm-aerial.jpg', 'Your vision. Our foundation.',
        'Our team manages every phase — planning, permitting, and construction — with precision and efficiency.'),
  ];

  late final _zoom = AnimationController(vsync: this, duration: const Duration(seconds: 6))..forward();
  Timer? _timer;
  int _at = 0;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 6), (_) => _show((_at + 1) % _slides.length));
  }

  void _show(int i) {
    if (!mounted) return;
    setState(() => _at = i);
    _zoom.forward(from: 0);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _zoom.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final (image, title, body) = _slides[_at];
    return Stack(
      fit: StackFit.expand,
      children: [
        AnimatedSwitcher(
          duration: const Duration(milliseconds: 900),
          child: AnimatedBuilder(
            key: ValueKey(_at),
            animation: _zoom,
            builder: (_, child) => Transform.scale(scale: 1 + 0.08 * _zoom.value, child: child),
            child: Image.asset(image, fit: BoxFit.cover, width: double.infinity, height: double.infinity),
          ),
        ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0x99000000), Color(0x22000000), Color(0xEE10152C)],
            ),
          ),
        ),
        Positioned(
          left: 20,
          right: 20,
          bottom: 22,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Pill(label: 'Built on trust. Made to last.', color: Color(0xFFF59E0B)),
              const SizedBox(height: 10),
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 600),
                transitionBuilder: (child, a) => FadeTransition(
                  opacity: a,
                  child: SlideTransition(position: Tween(begin: const Offset(0, 0.25), end: Offset.zero).animate(a), child: child),
                ),
                child: Column(
                  key: ValueKey(_at),
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    StaggeredWords(title, style: text.headlineMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w900, height: 1.05)),
                    const SizedBox(height: 8),
                    Text(body, maxLines: 3, style: text.bodyMedium?.copyWith(color: Colors.white.withValues(alpha: 0.85), height: 1.4)),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  for (var i = 0; i < _slides.length; i++)
                    GestureDetector(
                      onTap: () => _show(i),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 300),
                        margin: const EdgeInsets.only(right: 6),
                        width: i == _at ? 26 : 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: i == _at ? const Color(0xFFF59E0B) : Colors.white54,
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A number that counts up when it first appears, as on the website's highlights.
class _CountUp extends StatelessWidget {
  const _CountUp({required this.to, this.suffix = '', this.style});
  final int to;
  final String suffix;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: to.toDouble()),
      duration: const Duration(milliseconds: 1600),
      curve: Curves.easeOutCubic,
      builder: (_, v, _) => Text('${v.round()}$suffix', style: style),
    );
  }
}
