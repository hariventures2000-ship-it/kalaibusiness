import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

/// The app's front page for people who are not signed in. Native, not a web view.
///
/// The words come from the website's Kalai Travels page (messages/en.json, `business.kalai-travels`
/// and `travel.track`). Contact details, published services and reviews are read live from the same
/// tables the website uses. When the owner has not filled something in, that part is left out:
/// nothing on this page is invented.
class LandingScreen extends ConsumerWidget {
  const LandingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offerings = ref.watch(travelOfferingsProvider).value ?? const [];
    final reviews = ref.watch(travelReviewsProvider).value ?? const [];
    final company = ref.watch(companyInfoProvider).value ?? CompanyInfo.empty;

    return Scaffold(
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(companyInfoProvider);
          ref.invalidate(travelOfferingsProvider);
          ref.invalidate(travelReviewsProvider);
          await ref.read(companyInfoProvider.future);
        },
        child: CustomScrollView(
          slivers: [
            const SliverToBoxAdapter(child: _Hero()),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(20, 28, 20, 0),
              sliver: SliverList.list(
                children: [
                  const _Intro(),
                  const SizedBox(height: 36),
                  _Services(offerings: offerings),
                  const SizedBox(height: 36),
                  const _Why(),
                  const SizedBox(height: 36),
                  const _HowItWorks(),
                  const SizedBox(height: 36),
                  const _Safety(),
                  if (reviews.isNotEmpty) ...[const SizedBox(height: 36), _Reviews(reviews: reviews)],
                  const SizedBox(height: 36),
                  const _Gallery(),
                  const SizedBox(height: 36),
                  _Contact(company: company),
                  const SizedBox(height: 32),
                ],
              ),
            ),
            const SliverToBoxAdapter(child: _Footer()),
          ],
        ),
      ),
    );
  }
}

const _heroTitle = 'Every journey, well looked after.';
const _heroText = 'Comfortable, reliable travel with people who plan the details so you can enjoy the road.';

class _Hero extends StatelessWidget {
  const _Hero();

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final top = MediaQuery.paddingOf(context).top;
    return SizedBox(
      height: (MediaQuery.sizeOf(context).height * 0.78).clamp(520, 760),
      child: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset('assets/images/travel-backwaters.jpg', fit: BoxFit.cover, semanticLabel: 'Houseboat on palm-lined backwaters'),
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  KalaiColors.navy.withValues(alpha: 0.55),
                  KalaiColors.navy.withValues(alpha: 0.25),
                  KalaiColors.plum.withValues(alpha: 0.85),
                  KalaiColors.navy,
                ],
                stops: const [0, 0.35, 0.78, 1],
              ),
            ),
          ),
          Positioned(
            top: top + 8,
            left: 16,
            right: 8,
            child: Row(
              children: [
                if (Navigator.of(context).canPop())
                  IconButton(
                    tooltip: 'Back',
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(Icons.arrow_back_rounded, color: Colors.white),
                  )
                else
                  const KalaiMark(size: 30),
                const SizedBox(width: 10),
                Text('KALAI TRAVELS', style: text.titleSmall?.copyWith(color: Colors.white, letterSpacing: 1.6, fontWeight: FontWeight.w800)),
                const Spacer(),
                TextButton(onPressed: () => context.push('/login'), child: const Text('Sign in', style: TextStyle(color: Colors.white))),
                const OwnerEntry(),
              ],
            ),
          ),
          Positioned(
            left: 22,
            right: 22,
            bottom: 34,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Reveal(
                  delay: const Duration(milliseconds: 100),
                  child: const Pill(label: 'Kalai Agency · Travel', color: KalaiColors.cyan),
                ),
                const SizedBox(height: 14),
                Reveal(
                  delay: const Duration(milliseconds: 220),
                  child: Text(
                    _heroTitle,
                    style: text.displaySmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800, height: 1.08),
                  ),
                ),
                const SizedBox(height: 12),
                Reveal(
                  delay: const Duration(milliseconds: 360),
                  child: Text(_heroText, style: text.bodyLarge?.copyWith(color: Colors.white.withValues(alpha: 0.86), height: 1.45)),
                ),
                const SizedBox(height: 22),
                Reveal(
                  delay: const Duration(milliseconds: 500),
                  child: Row(
                    children: [
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: () => context.push('/login'),
                          icon: const Icon(Icons.directions_car_filled_rounded),
                          label: const Text('Book a vehicle'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            foregroundColor: Colors.white,
                            side: BorderSide(color: Colors.white.withValues(alpha: 0.6)),
                          ),
                          onPressed: () => context.push('/register'),
                          child: const Text('Create account'),
                        ),
                      ),
                    ],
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

/// The owner's way in: a small, quiet icon, deliberately not styled like the customer buttons.
/// It only opens a sign-in screen. Whether the account really is the owner is decided by the
/// database (`user_roles`), never by this button.
class OwnerEntry extends StatelessWidget {
  const OwnerEntry({super.key});

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Owner',
      visualDensity: VisualDensity.compact,
      onPressed: () => context.push('/owner-login'),
      icon: Icon(Icons.admin_panel_settings_outlined, size: 18, color: Colors.white.withValues(alpha: 0.45)),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.eyebrow, required this.title, this.text, required this.child});
  final String eyebrow;
  final String title;
  final String? text;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Reveal(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(eyebrow.toUpperCase(),
              style: theme.textTheme.labelMedium?.copyWith(color: KalaiColors.violet, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(title, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
          if (text != null) ...[
            const SizedBox(height: 8),
            Text(text!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor, height: 1.5)),
          ],
          const SizedBox(height: 18),
          child,
        ],
      ),
    );
  }
}

class _Intro extends StatelessWidget {
  const _Intro();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return _Section(
      eyebrow: 'Kalai Travels',
      title: 'Travel that feels easy from the first call',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Kalai Travels is the travel division of Kalai Agency. We help individuals, families, and groups get '
            'where they are going in comfort, with clear communication at every step.',
            style: theme.textTheme.bodyLarge?.copyWith(height: 1.55),
          ),
          const SizedBox(height: 10),
          Text(
            'Tell us where you want to go, when, and who is coming along. We will work out the practical details '
            'with you and agree everything before you set off.',
            style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor, height: 1.55),
          ),
          const SizedBox(height: 18),
          ClipRRect(
            borderRadius: BorderRadius.circular(22),
            child: AspectRatio(
              aspectRatio: 16 / 10,
              child: Image.asset('assets/images/travel-driver.jpg', fit: BoxFit.cover, semanticLabel: 'Driver at the wheel of a car at dusk'),
            ),
          ),
        ],
      ),
    );
  }
}

class _Services extends StatelessWidget {
  const _Services({required this.offerings});
  final List<TravelOffering> offerings;

  static const _base = [
    (Icons.alt_route_rounded, 'Local and outstation trips', 'Car travel within the city or across states, planned around your schedule and stops.'),
    (Icons.flight_takeoff_rounded, 'Airport and station transfers', 'Pick-ups and drops arranged around your flight or train time.'),
    (Icons.map_outlined, 'Tour planning', 'Help choosing destinations, routes, and stays for a holiday that suits your pace.'),
    (Icons.groups_2_outlined, 'Family and group travel', 'Suitable vehicles and coordinated plans for larger families, friends, and events.'),
  ];

  @override
  Widget build(BuildContext context) {
    return _Section(
      eyebrow: 'What we offer',
      title: 'Travel services',
      child: Column(
        children: [
          for (final (icon, title, text) in _base) _FeatureCard(icon: icon, title: title, text: text),
          // Services the owner has published in the admin site.
          for (final o in offerings)
            _FeatureCard(icon: Icons.star_outline_rounded, title: o.name, text: o.description ?? '', note: o.priceNote),
        ],
      ),
    );
  }
}

class _FeatureCard extends StatelessWidget {
  const _FeatureCard({required this.icon, required this.title, required this.text, this.note});
  final IconData icon;
  final String title;
  final String text;
  final String? note;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(14),
                gradient: LinearGradient(colors: [KalaiColors.violet.withValues(alpha: 0.18), KalaiColors.cyan.withValues(alpha: 0.18)]),
              ),
              child: Icon(icon, color: KalaiColors.violet),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                  if (text.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(text, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor, height: 1.45)),
                  ],
                  if (note != null) ...[const SizedBox(height: 8), Pill(label: note!, color: KalaiColors.violet)],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Why extends StatelessWidget {
  const _Why();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(gradient: KalaiColors.brandGradient, borderRadius: BorderRadius.circular(26)),
      child: Theme(
        data: KalaiTheme.dark(),
        child: Builder(
          builder: (context) {
            final text = Theme.of(context).textTheme;
            const items = [
              (Icons.health_and_safety_outlined, 'Safety comes first', 'Your safety guides how each journey is planned and carried out.'),
              (Icons.event_note_outlined, 'Plans made around you', 'Dates, stops, and timing are shaped by what your trip needs.'),
              (Icons.forum_outlined, 'Clear communication', 'You know what has been arranged before the journey begins.'),
            ];
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('WHY KALAI TRAVELS', style: text.labelMedium?.copyWith(color: KalaiColors.cyan, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text('Why travel with us', style: text.headlineSmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                const SizedBox(height: 18),
                for (final (icon, title, body) in items)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(icon, color: KalaiColors.cyan),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(title, style: text.titleMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w700)),
                              const SizedBox(height: 2),
                              Text(body, style: text.bodyMedium?.copyWith(color: Colors.white70, height: 1.45)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// The real booking steps, as the app and the website carry them out.
class _HowItWorks extends StatelessWidget {
  const _HowItWorks();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const steps = [
      ('Choose a vehicle', 'See the vehicles available, with seats and fares set by Kalai Travels.'),
      ('Enter your trip', 'Pickup, drop, date and time, and how many are travelling. The fare is calculated before you send it.'),
      ('We confirm', 'Kalai Travels confirms the booking and assigns a driver and vehicle. You get a notification at each step.'),
      ('Pay and travel', 'Pay online where it is offered, then follow your driver live on the day of the trip.'),
    ];
    return _Section(
      eyebrow: 'Booking',
      title: 'How booking works',
      child: Column(
        children: [
          for (var i = 0; i < steps.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CircleAvatar(
                    radius: 17,
                    backgroundColor: KalaiColors.violet,
                    child: Text('${i + 1}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(steps[i].$1, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                        const SizedBox(height: 2),
                        Text(steps[i].$2, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor, height: 1.45)),
                      ],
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

/// How tracking and drivers actually work, from the system's own rules.
class _Safety extends StatelessWidget {
  const _Safety();

  @override
  Widget build(BuildContext context) {
    return const _Section(
      eyebrow: 'Safety and reliability',
      title: 'You always know who is coming',
      child: Column(
        children: [
          _FeatureCard(
            icon: Icons.badge_outlined,
            title: 'Assigned driver and vehicle',
            text: 'Once a driver accepts your trip you see their name, phone number and the vehicle registration in the app.',
          ),
          _FeatureCard(
            icon: Icons.my_location_rounded,
            title: 'Live trip tracking',
            text: 'Your driver\'s live location comes from their phone, for your own trip only, from shortly before pickup '
                'until the trip ends.',
          ),
          _FeatureCard(
            icon: Icons.verified_user_outlined,
            title: 'Checked licences',
            text: 'A driver can only be assigned once their licence has been verified and while it is valid.',
          ),
        ],
      ),
    );
  }
}

class _Reviews extends StatelessWidget {
  const _Reviews({required this.reviews});
  final List<Review> reviews;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return _Section(
      eyebrow: 'Customer reviews',
      title: 'What our customers say',
      child: SizedBox(
        height: 190,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          itemCount: reviews.length,
          separatorBuilder: (_, _) => const SizedBox(width: 12),
          itemBuilder: (context, i) {
            final r = reviews[i];
            return SizedBox(
              width: 280,
              child: Card(
                margin: EdgeInsets.zero,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (r.rating != null)
                        Row(
                          children: [
                            for (var s = 1; s <= 5; s++)
                              Icon(s <= r.rating! ? Icons.star_rounded : Icons.star_outline_rounded, size: 18, color: KalaiColors.warning),
                          ],
                        ),
                      const SizedBox(height: 8),
                      Expanded(
                        child: Text('"${r.text}"', maxLines: 5, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
                      ),
                      Text(r.name, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _Gallery extends StatelessWidget {
  const _Gallery();

  static const _photos = [
    ('travel-mountain-road', 'Open highway leading towards snow-capped mountains'),
    ('travel-taxi', 'Classic yellow taxi on a city street'),
    ('travel-taj-mahal', 'The Taj Mahal reflected in its long pool at dawn'),
    ('travel-coach', 'Touring coach parked below mountains at nightfall'),
  ];

  @override
  Widget build(BuildContext context) {
    return _Section(
      eyebrow: 'Gallery',
      title: 'Where the road takes you',
      text: 'Representative photographs.',
      child: SizedBox(
        height: 150,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          itemCount: _photos.length,
          separatorBuilder: (_, _) => const SizedBox(width: 10),
          itemBuilder: (_, i) => ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: Image.asset('assets/images/${_photos[i].$1}.jpg', width: 220, fit: BoxFit.cover, semanticLabel: _photos[i].$2),
          ),
        ),
      ),
    );
  }
}

class _Contact extends StatelessWidget {
  const _Contact({required this.company});
  final CompanyInfo company;

  Future<void> _open(BuildContext context, String? uri) async {
    if (uri == null) return;
    final ok = await launchUrl(Uri.parse(uri), mode: LaunchMode.externalApplication).catchError((_) => false);
    if (!ok && context.mounted) showMessage(context, 'Could not open that', error: true);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return _Section(
      eyebrow: 'Contact and support',
      title: 'Plan your journey',
      text: 'Share your destination, dates, and number of travellers. We will take it from there.',
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: !company.hasAny
              ? Text(
                  'Contact details will be added soon. Sign in and send us a message from your account.',
                  style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor),
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (company.phone != null)
                      _ContactRow(icon: Icons.call_outlined, label: 'Call', value: company.phone!, onTap: () => _open(context, company.telUri)),
                    if (company.whatsapp != null)
                      _ContactRow(icon: Icons.chat_outlined, label: 'WhatsApp', value: company.whatsapp!, onTap: () => _open(context, company.whatsappUri)),
                    if (company.email != null)
                      _ContactRow(icon: Icons.mail_outline, label: 'Email', value: company.email!, onTap: () => _open(context, company.mailUri)),
                    if (company.address != null)
                      _ContactRow(icon: Icons.place_outlined, label: 'Address', value: company.address!, onTap: () => _open(context, company.directionsUri)),
                    if (company.hours != null) _ContactRow(icon: Icons.schedule_outlined, label: 'Business hours', value: company.hours!),
                  ],
                ),
        ),
      ),
    );
  }
}

class _ContactRow extends StatelessWidget {
  const _ContactRow({required this.icon, required this.label, required this.value, this.onTap});
  final IconData icon;
  final String label;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon, color: KalaiColors.violet),
      title: Text(label),
      subtitle: Text(value),
      trailing: onTap == null ? null : const Icon(Icons.open_in_new_rounded, size: 18),
      onTap: onTap,
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer();

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    Future<void> open(String path) =>
        launchUrl(Uri.parse('${AppConfig.siteUrl}/en$path'), mode: LaunchMode.externalApplication).catchError((_) => false);
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(22, 28, 22, 22 + MediaQuery.paddingOf(context).bottom),
      color: KalaiColors.navy,
      child: Column(
        children: [
          FilledButton(onPressed: () => context.push('/login'), child: const Text('Sign in to book')),
          const SizedBox(height: 18),
          Text(
            'Bringing together travel, eco-friendly products, and construction services under one trusted business group.',
            textAlign: TextAlign.center,
            style: text.bodySmall?.copyWith(color: Colors.white60, height: 1.5),
          ),
          const SizedBox(height: 10),
          Wrap(
            alignment: WrapAlignment.center,
            children: [
              TextButton(onPressed: () => open('/privacy-policy'), child: const Text('Privacy Policy', style: TextStyle(color: Colors.white70))),
              TextButton(onPressed: () => open('/terms'), child: const Text('Terms & Conditions', style: TextStyle(color: Colors.white70))),
            ],
          ),
          Text('© 2026 Kalai Agency. All Rights Reserved.', style: text.labelSmall?.copyWith(color: Colors.white38)),
        ],
      ),
    );
  }
}
