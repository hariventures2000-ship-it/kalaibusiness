import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/notifications_screen.dart';
import '../common/side_menu.dart';
import '../construction/construction_providers.dart';
import 'customer_providers.dart';
import 'workspace_widgets.dart';

/// The customer's Overview, laid out like the website's dashboard home: greeting with the two
/// main actions, four numbers, the three businesses, recent bookings, enquiries and quotations,
/// and the latest notifications. Everything is the customer's own data from the database.
class CustomerHub extends ConsumerWidget {
  const CustomerHub({super.key, required this.onOpen});

  /// Opens a section of the customer area: 1 bookings, 2 Travels, 3 Eco Plates, 4 Construction.
  final ValueChanged<int> onOpen;

  static String _greeting(DateTime now) => now.hour < 12 ? 'Good morning' : (now.hour < 17 ? 'Good afternoon' : 'Good evening');

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final profile = ref.watch(accountProvider).value?.profile;
    final name = profile?.displayName.split(' ').first ?? '';
    final bookings = ref.watch(myBookingsProvider);
    final enquiries = ref.watch(myEnquiriesProvider);
    final notifications = ref.watch(notificationsProvider);
    final unread = ref.watch(unreadCountProvider).value ?? 0;

    final all = bookings.value ?? const <Booking>[];
    final upcoming = all.where((b) => b.status.isUpcoming).length;
    final active = all.where((b) => b.status.isActive).length;
    final openRequests = (enquiries.value ?? const <Enquiry>[]).where((e) => e.status != 'closed').length;
    final now = DateTime.now();

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(myBookingsProvider);
        ref.invalidate(myEnquiriesProvider);
        ref.invalidate(notificationsProvider);
        ref.invalidate(unreadCountProvider);
        await ref.read(myBookingsProvider.future);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: KalaiColors.brandGradient,
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
            ),
            padding: EdgeInsets.fromLTRB(8, MediaQuery.paddingOf(context).top + 6, 8, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  ?menuButton(context, color: Colors.white),
                  const SizedBox(width: 4),
                  const KalaiMark(size: 24),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text('KALAI AGENCY',
                        style: theme.textTheme.titleSmall?.copyWith(color: Colors.white, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
                  ),
                  const NotificationBell(color: Colors.white),
                ]),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 14, 12, 0),
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 26,
                        backgroundColor: Colors.white.withValues(alpha: 0.2),
                        child: Text(name.isEmpty ? '?' : name.characters.first.toUpperCase(),
                            style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(DateFormat('EEEE, MMMM d, y').format(now), style: theme.textTheme.bodySmall?.copyWith(color: Colors.white70)),
                            StaggeredWords('${_greeting(now)}, $name',
                                style: theme.textTheme.headlineSmall?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 14),
                  child: Text("Here's everything happening across your Kalai Agency account.",
                      style: theme.textTheme.bodyMedium?.copyWith(color: Colors.white.withValues(alpha: 0.85))),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  child: Row(children: [
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: KalaiColors.navy),
                        onPressed: () => context.push('/customer/book'),
                        icon: const Icon(Icons.add_rounded),
                        label: const FittedBox(child: Text('Book a vehicle')),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54)),
                        onPressed: () => context.push('/customer/enquiry/new'),
                        icon: const Icon(Icons.chat_bubble_outline_rounded),
                        label: const FittedBox(child: Text('Send an enquiry')),
                      ),
                    ),
                  ]),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                StatGrid(children: [
                  StatCard(icon: Icons.event_available_outlined, label: 'Upcoming trips', value: '$upcoming', onTap: () => onOpen(1)),
                  StatCard(icon: Icons.near_me_outlined, label: 'Active trips', value: '$active', color: KalaiColors.cyan, onTap: () => onOpen(1)),
                  StatCard(
                    icon: Icons.forum_outlined,
                    label: 'Open requests',
                    value: '$openRequests',
                    color: KalaiColors.success,
                    onTap: () => context.push('/customer/enquiries'),
                  ),
                  StatCard(
                    icon: Icons.notifications_none_rounded,
                    label: 'Unread notifications',
                    value: '$unread',
                    color: KalaiColors.warning,
                    onTap: () => context.push('/notifications'),
                  ),
                ]),
                const SizedBox(height: 8),
                Text('Our businesses', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                const SizedBox(height: 12),
                BusinessCard(
                  business: Business.travels,
                  image: 'assets/images/travel-mountain-road.jpg',
                  text: 'Book vehicles for local trips, outstation journeys and airport transfers, and follow every booking here.',
                  action: 'Explore Travels',
                  onTap: () => onOpen(2),
                ),
                BusinessCard(
                  business: Business.ecoPlates,
                  image: 'assets/images/eco-plate-table.jpg',
                  text: 'Explore eco-friendly plates for homes, events and businesses, and send product enquiries.',
                  action: 'Explore Eco Plates',
                  onTap: () => onOpen(3),
                ),
                BusinessCard(
                  business: Business.construction,
                  image: 'assets/images/mnm-aerial.jpg',
                  text: 'Discuss your building project with our team and request a quotation.',
                  action: 'Explore Construction',
                  onTap: () => onOpen(4),
                ),
                const SizedBox(height: 4),
                PanelCard(
                  title: 'Recent bookings',
                  onViewAll: () => onOpen(1),
                  child: bookings.when(
                    loading: () => const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
                    error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(myBookingsProvider)),
                    data: (list) => list.isEmpty
                        ? const Padding(
                            padding: EdgeInsets.symmetric(vertical: 12),
                            child: Text("You haven't booked a trip yet. When you do, it will appear here."),
                          )
                        : Column(children: [for (final (i, b) in list.take(3).indexed) BookingRow(booking: b, divider: i > 0)]),
                  ),
                ),
                PanelCard(
                  title: 'Enquiries and quotations',
                  onViewAll: () => context.push('/customer/enquiries'),
                  child: enquiries.when(
                    loading: () => const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
                    error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(myEnquiriesProvider)),
                    data: (list) => list.isEmpty
                        ? const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text("You haven't sent any enquiries yet."))
                        : Column(children: [for (final (i, e) in list.take(3).indexed) EnquiryRow(enquiry: e, divider: i > 0)]),
                  ),
                ),
                PanelCard(
                  title: 'Latest notifications',
                  onViewAll: () => context.push('/notifications'),
                  child: notifications.when(
                    loading: () => const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
                    error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(notificationsProvider)),
                    data: (list) => list.isEmpty
                        ? const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('You have no notifications.'))
                        : Column(
                            children: [
                              for (final n in list.take(4))
                                ListTile(
                                  contentPadding: EdgeInsets.zero,
                                  leading: Icon(Icons.circle, size: 10, color: n.isUnread ? KalaiColors.cyan : Colors.transparent),
                                  minLeadingWidth: 10,
                                  title: Text(n.title, style: TextStyle(fontWeight: n.isUnread ? FontWeight.w700 : FontWeight.w400)),
                                  subtitle: Text(Fmt.ago(n.createdAt)),
                                  trailing: n.isUnread
                                      ? TextButton(
                                          onPressed: () async {
                                            await ref.read(notificationRepositoryProvider).markRead(n.id).catchError((_) {});
                                            ref.invalidate(notificationsProvider);
                                            ref.invalidate(unreadCountProvider);
                                          },
                                          child: const Text('Mark as read'),
                                        )
                                      : null,
                                ),
                            ],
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

/// A picture card for one business, like the website's "Our businesses" cards.
class BusinessCard extends StatelessWidget {
  const BusinessCard({super.key, required this.business, required this.image, required this.text, required this.action, required this.onTap});
  final Business business;
  final String image;
  final String text;
  final String action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      margin: const EdgeInsets.only(bottom: 14),
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              height: 150,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Image.asset(image, fit: BoxFit.cover),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [Colors.transparent, Colors.black.withValues(alpha: 0.55)],
                      ),
                    ),
                  ),
                  Positioned(
                    left: 12,
                    bottom: 12,
                    child: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: Colors.white24),
                      ),
                      child: Icon(business.icon, color: business.color, size: 20),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(business.name, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  Text(text, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45, color: theme.colorScheme.onSurfaceVariant)),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 0, 8, 6),
              child: Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: onTap,
                  iconAlignment: IconAlignment.end,
                  icon: Icon(Icons.arrow_forward_rounded, size: 18, color: business.color),
                  label: Text(action, style: TextStyle(color: business.color, fontWeight: FontWeight.w800)),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
