import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import 'customer_providers.dart';
import 'customer_shell.dart' show BookingCard, VehicleCard;
import 'workspace_widgets.dart';

/// "Your travel workspace", as on the website: tabs (overview, book, bookings, track, history,
/// notifications, support), the trip numbers, the active trip and recent bookings, then the
/// vehicles that can be booked.
class TravelWorkspace extends ConsumerWidget {
  const TravelWorkspace({super.key, required this.onOpenBookings});
  final VoidCallback onOpenBookings;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final color = Business.travels.color;
    final bookings = ref.watch(myBookingsProvider);
    final catalog = ref.watch(catalogProvider);
    final all = bookings.value ?? const <Booking>[];
    final activeTrips = [...all.where((b) => b.status.isActive)]..sort((a, b) => a.startsAt.compareTo(b.startsAt));
    final trackable = [...all.where((b) => b.status.isTrackable)]..sort((a, b) => a.startsAt.compareTo(b.startsAt));
    final awaitingPayment = all.where((b) => !b.status.isClosed && b.paymentStatus == PaymentStatus.pending && b.paymentMethod == PaymentMethod.online).length;

    void track() {
      if (trackable.isEmpty) {
        showMessage(context, 'No trip is in progress right now.');
      } else {
        context.push('/customer/booking/${trackable.first.id}/track');
      }
    }

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(catalogProvider);
        ref.invalidate(myBookingsProvider);
        await ref.read(myBookingsProvider.future);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          PageTop(icon: Business.travels.icon, color: color, eyebrow: 'Your travel workspace', title: 'Kalai Travels'),
          const SizedBox(height: 6),
          WorkspaceTabs(color: color, tabs: [
            const WorkspaceTab(Icons.dashboard_outlined, 'Travel overview', null),
            WorkspaceTab(Icons.add_circle_outline, 'Book a vehicle', () => context.push('/customer/book')),
            WorkspaceTab(Icons.receipt_long_outlined, 'My bookings', onOpenBookings),
            WorkspaceTab(Icons.person_pin_circle_outlined, 'Track my trip', track),
            WorkspaceTab(Icons.history_rounded, 'Travel history', () => context.push('/customer/bookings?filter=completed')),
            WorkspaceTab(Icons.notifications_none_rounded, 'Notifications', () => context.push('/notifications')),
            WorkspaceTab(Icons.support_agent_rounded, 'Support', () => context.push('/customer/help')),
          ]),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 100),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Travel overview', style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                          Text('Your trips at a glance.', style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                        ],
                      ),
                    ),
                    FilledButton(
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
                      onPressed: () => context.push('/customer/book'),
                      child: const Text('Book a vehicle'),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                StatGrid(children: [
                  StatCard(icon: Icons.route_outlined, label: 'Total bookings', value: '${all.length}', onTap: onOpenBookings),
                  StatCard(icon: Icons.event_outlined, label: 'Upcoming', value: '${all.where((b) => b.status.isUpcoming).length}', color: KalaiColors.cyan),
                  StatCard(
                    icon: Icons.task_alt_rounded,
                    label: 'Completed',
                    value: '${all.where((b) => b.status == BookingStatus.tripCompleted).length}',
                    color: KalaiColors.success,
                    onTap: () => context.push('/customer/bookings?filter=completed'),
                  ),
                  StatCard(
                    icon: Icons.block_rounded,
                    label: 'Cancelled',
                    value: '${all.where((b) => b.status == BookingStatus.cancelled || b.status == BookingStatus.rejected).length}',
                    color: KalaiColors.danger,
                    onTap: () => context.push('/customer/bookings?filter=cancelled'),
                  ),
                  StatCard(icon: Icons.account_balance_wallet_outlined, label: 'Awaiting payment', value: '$awaitingPayment', color: KalaiColors.warning),
                ]),
                PanelCard(
                  title: 'Active trip',
                  child: activeTrips.isEmpty
                      ? const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('No trip is in progress right now.'))
                      : Padding(padding: const EdgeInsets.only(bottom: 4), child: BookingCard(booking: activeTrips.first, highlight: true)),
                ),
                PanelCard(
                  title: 'Recent bookings',
                  onViewAll: onOpenBookings,
                  child: bookings.when(
                    loading: () => const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
                    error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(myBookingsProvider)),
                    data: (list) => list.isEmpty
                        ? const Padding(
                            padding: EdgeInsets.symmetric(vertical: 12),
                            child: Text("You haven't booked a trip yet. When you do, it will appear here."),
                          )
                        : Column(children: [for (final (i, b) in list.take(5).indexed) BookingRow(booking: b, divider: i > 0)]),
                  ),
                ),
                Text('Our vehicles', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                const SizedBox(height: 10),
                catalog.when(
                  loading: () => const SizedBox(height: 200, child: SkeletonList(count: 2, itemHeight: 120)),
                  error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(catalogProvider)),
                  data: (vehicles) => vehicles.isEmpty
                      ? const EmptyState(icon: Icons.directions_car_outlined, title: 'No vehicles listed yet')
                      : Column(
                          children: [
                            for (final v in vehicles) Padding(padding: const EdgeInsets.only(bottom: 12), child: VehicleCard(vehicle: v)),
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
