import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../duty/duty_tracker.dart';
import 'driver_providers.dart';

class DriverHome extends StatefulWidget {
  const DriverHome({super.key});

  @override
  State<DriverHome> createState() => _DriverHomeState();
}

class _DriverHomeState extends State<DriverHome> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _tab, children: const [TodayTab(), HistoryTab(), DriverProfileTab()]),
      bottomNavigationBar: GlassBar(
        child: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.today_outlined), selectedIcon: Icon(Icons.today), label: 'Today'),
            NavigationDestination(icon: Icon(Icons.history_rounded), label: 'History'),
            NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
          ],
        ),
      ),
    );
  }
}

class TodayTab extends ConsumerWidget {
  const TodayTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trips = ref.watch(driverTripsProvider);
    final me = ref.watch(driverSelfProvider).value;
    return RefreshIndicator(
      onRefresh: () async {
        await ref.read(dutyTrackerProvider.notifier).refresh();
        ref.invalidate(driverTripsProvider);
        await ref.read(driverTripsProvider.future);
      },
      child: CustomScrollView(slivers: [
        SliverToBoxAdapter(
          child: BrandHeader(
            subtitle: 'Kalai Travels Driver',
            title: me == null ? 'Welcome' : 'Hi, ${me.fullName.split(' ').first}',
            child: const DutyPanel(),
          ),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          sliver: SliverToBoxAdapter(
            child: AsyncView(
              value: trips,
              onRetry: () => ref.invalidate(driverTripsProvider),
              loading: const SizedBox(height: 300, child: SkeletonList(count: 3)),
              data: (all) {
                final active = all.where((t) => t.status.isActive).toList();
                final waiting = all.where((t) => t.status == BookingStatus.driverAssigned).toList();
                final upcoming = all.where((t) => t.status == BookingStatus.driverAccepted).toList()
                  ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
                if (active.isEmpty && waiting.isEmpty && upcoming.isEmpty) {
                  return const Padding(
                    padding: EdgeInsets.only(top: 40),
                    child: EmptyState(icon: Icons.event_available_outlined, title: 'No trips assigned', message: 'New trips from Kalai Travels appear here.'),
                  );
                }
                return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  if (active.isNotEmpty) ...[const SectionTitle('Active trip'), for (final t in active) TripCard(trip: t, highlight: true)],
                  if (waiting.isNotEmpty) ...[const SectionTitle('Needs your answer'), for (final t in waiting) TripCard(trip: t)],
                  if (upcoming.isNotEmpty) ...[const SectionTitle('Upcoming'), for (final t in upcoming) TripCard(trip: t)],
                ]);
              },
            ),
          ),
        ),
      ]),
    );
  }
}

/// Start/end duty, with the tracking status always visible.
class DutyPanel extends ConsumerWidget {
  const DutyPanel({super.key});

  Future<void> _start(BuildContext context, WidgetRef ref) async {
    final agreed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        icon: const Icon(Icons.share_location_rounded, size: 36),
        title: const Text('Share your location while on duty'),
        content: const Text(
          'While you are on duty, Kalai Travels Driver sends your location to Kalai Travels, '
          'also when the app is closed or the screen is locked. The owner sees it on the live map, '
          'and a customer sees it only for their own trip, shortly before pickup.\n\n'
          'A notification shows while sharing is on. It stops when you tap End duty.\n\n'
          'On the next screen, allow location. "Allow all the time" keeps tracking reliable.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Not now')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('I agree, start duty')),
        ],
      ),
    );
    if (agreed == true) await ref.read(dutyTrackerProvider.notifier).startDuty();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final duty = ref.watch(dutyTrackerProvider);
    final tracker = ref.read(dutyTrackerProvider.notifier);
    ref.listen(dutyTrackerProvider.select((s) => s.problem), (_, problem) {
      if (problem != null && !problem.isOffline) showMessage(context, problem.message, error: true);
    });

    final on = duty.onDuty;
    final (label, detail, color) = switch (duty.block) {
      TrackingBlock.serviceOff => ('Location is off', 'Turn on location (GPS) to share your position.', KalaiColors.warning),
      TrackingBlock.permissionDenied => ('Location not allowed', 'Allow location for Kalai Travels Driver.', KalaiColors.warning),
      TrackingBlock.permissionForever => ('Location blocked', 'Allow location in the phone settings.', KalaiColors.danger),
      TrackingBlock.notAllowedToWork => ('Account not active', 'Your driver account is not active. Contact the owner.', KalaiColors.danger),
      TrackingBlock.trackingDisabled => ('Tracking switched off', 'The owner has switched location sharing off.', Colors.grey),
      TrackingBlock.none when on && duty.tracking => (
          'On duty · sharing location',
          duty.lastFixAt == null
              ? 'Waiting for GPS…'
              : 'Last fix ${Fmt.ago(duty.lastFixAt)}${duty.lastAccuracy != null ? ' (±${duty.lastAccuracy!.round()} m)' : ''}'
                  '${duty.queued > 1 ? ' · ${duty.queued} waiting to send' : ''}'
                  '${duty.problem?.isOffline == true ? ' · offline, will retry' : ''}',
          KalaiColors.success,
        ),
      TrackingBlock.none when on => ('On duty on another phone', 'Tap Start duty to share from this phone instead.', KalaiColors.warning),
      _ => ('Off duty', 'Start duty to receive trips and share your location.', Colors.white70),
    };

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Icon(on && duty.tracking ? Icons.wifi_tethering_rounded : Icons.wifi_tethering_off_rounded, color: color),
          const SizedBox(width: 10),
          Expanded(child: Text(label, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800))),
        ]),
        const SizedBox(height: 4),
        Text(detail, style: const TextStyle(color: Colors.white70)),
        if (on && duty.tracking && !duty.backgroundAllowed)
          const Padding(
            padding: EdgeInsets.only(top: 6),
            child: Text('Tip: set location to "Allow all the time" for the most reliable tracking.', style: TextStyle(color: Colors.white70, fontSize: 12)),
          ),
        const SizedBox(height: 14),
        if (duty.block == TrackingBlock.serviceOff)
          FilledButton.tonal(onPressed: tracker.openLocationSettings, child: const Text('Open location settings'))
        else if (duty.block == TrackingBlock.permissionForever)
          FilledButton.tonal(onPressed: tracker.openAppSettings, child: const Text('Open app settings'))
        else if (on && duty.tracking)
          OutlinedButton(
            style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54)),
            onPressed: duty.busy
                ? null
                : () async {
                    if (await confirmAction(context, title: 'End duty?', message: 'Location sharing stops.', action: 'End duty')) {
                      await tracker.endDuty();
                    }
                  },
            child: const Text('End duty'),
          )
        else
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: KalaiColors.success, minimumSize: const Size.fromHeight(56)),
            onPressed: duty.busy || duty.block == TrackingBlock.notAllowedToWork || duty.block == TrackingBlock.trackingDisabled
                ? null
                : () => _start(context, ref),
            child: duty.busy
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                : const Text('Start duty', style: TextStyle(fontSize: 18)),
          ),
      ]),
    );
  }
}

class TripCard extends StatelessWidget {
  const TripCard({super.key, required this.trip, this.highlight = false});
  final DriverTrip trip;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/home/trip/${trip.id}'),
          child: Container(
            decoration: highlight ? BoxDecoration(border: Border(left: BorderSide(color: StatusChip.colorOf(trip.status), width: 5))) : null,
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text('${Fmt.date(trip.startsAt)} · ${Fmt.time(trip.startsAt)}', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
                StatusChip(trip.status),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                const Icon(Icons.trip_origin, size: 18, color: KalaiColors.success),
                const SizedBox(width: 8),
                Expanded(child: Text(trip.pickup, style: theme.textTheme.bodyLarge)),
              ]),
              const SizedBox(height: 6),
              Row(children: [
                const Icon(Icons.flag_rounded, size: 18, color: KalaiColors.danger),
                const SizedBox(width: 8),
                Expanded(child: Text(trip.drop, style: theme.textTheme.bodyLarge)),
              ]),
              const SizedBox(height: 8),
              Text(
                '${trip.reference} · ${trip.passengers} pax${trip.registration != null ? ' · ${trip.registration}' : ''}',
                style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

class HistoryTab extends ConsumerWidget {
  const HistoryTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trips = ref.watch(driverTripsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Completed trips')),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(driverTripsProvider);
          await ref.read(driverTripsProvider.future);
        },
        child: AsyncView(
          value: trips,
          onRetry: () => ref.invalidate(driverTripsProvider),
          data: (all) {
            final done = all.where((t) => t.status == BookingStatus.tripCompleted).toList();
            if (done.isEmpty) return ListView(children: const [SizedBox(height: 80), EmptyState(icon: Icons.history, title: 'No completed trips yet')]);
            return ListView(padding: const EdgeInsets.all(16), children: [for (final t in done) TripCard(trip: t)]);
          },
        ),
      ),
    );
  }
}

class DriverProfileTab extends ConsumerWidget {
  const DriverProfileTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(driverSelfProvider);
    final notifications = ref.watch(driverNotificationsProvider);
    final mode = ref.watch(themeModeProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        AsyncView(
          value: me,
          loading: const Skeleton(height: 200),
          onRetry: () => ref.invalidate(driverSelfProvider),
          data: (d) => Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  CircleAvatar(radius: 28, child: Text(d.fullName.isEmpty ? '?' : d.fullName[0].toUpperCase(), style: const TextStyle(fontSize: 22))),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(d.fullName, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                      Pill(label: d.status.label, color: d.status == DriverStatus.active ? KalaiColors.success : KalaiColors.warning),
                    ]),
                  ),
                ]),
                if (d.statusReason != null && d.status != DriverStatus.active) ...[const SizedBox(height: 8), Text(d.statusReason!)],
                const Divider(height: 24),
                InfoRow(icon: Icons.phone_outlined, label: 'Phone', value: d.phone),
                if (d.employeeCode != null) InfoRow(icon: Icons.badge_outlined, label: 'Employee code', value: d.employeeCode!),
                if (d.licenceNumber != null)
                  InfoRow(icon: Icons.credit_card, label: 'Licence', value: '${d.licenceNumber}${d.licenceExpiry != null ? ' · expires ${Fmt.date(d.licenceExpiry)}' : ''}'),
                InfoRow(
                  icon: Icons.directions_car_filled_outlined,
                  label: 'Assigned vehicle',
                  value: d.vehicleName == null ? 'None' : '${d.vehicleName}${d.vehicleRegistration != null ? ' · ${d.vehicleRegistration}' : ''}',
                ),
              ]),
            ),
          ),
        ),
        const SectionTitle('Notifications'),
        notifications.when(
          loading: () => const Skeleton(height: 60),
          error: (e, _) => Text(AppFailure.from(e).message),
          data: (list) => list.isEmpty
              ? const Card(child: ListTile(title: Text('No notifications')))
              : Card(
                  child: Column(children: [
                    for (final n in list.take(10))
                      ListTile(
                        dense: true,
                        leading: Icon(n.isUnread ? Icons.circle : Icons.circle_outlined, size: 12, color: KalaiColors.violet),
                        title: Text(n.title),
                        subtitle: Text(Fmt.ago(n.createdAt)),
                        onTap: () async {
                          await ref.read(notificationRepositoryProvider).markRead(n.id).catchError((_) {});
                          ref.invalidate(driverNotificationsProvider);
                          final id = n.data['booking_id'] as String?;
                          if (id != null && context.mounted) context.push('/home/trip/$id');
                        },
                      ),
                  ]),
                ),
        ),
        const SectionTitle('Display'),
        Card(
          child: SwitchListTile(
            secondary: const Icon(Icons.dark_mode_outlined),
            title: const Text('Dark theme'),
            value: mode == ThemeMode.dark,
            onChanged: (v) => ref.read(themeModeProvider.notifier).set(v ? ThemeMode.dark : ThemeMode.light),
          ),
        ),
        const SizedBox(height: 24),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
          onPressed: () async {
            final duty = ref.read(dutyTrackerProvider);
            if (duty.tracking) {
              showMessage(context, 'End duty before signing out.', error: true);
              return;
            }
            if (await confirmAction(context, title: 'Sign out?', action: 'Sign out', danger: true)) {
              await ref.read(authServiceProvider).signOut();
            }
          },
          icon: const Icon(Icons.logout),
          label: const Text('Sign out'),
        ),
      ]),
    );
  }
}
