import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import '../duty/duty_tracker.dart';
import 'driver_providers.dart';

/// One trip, with a single large button for the next step. Steps are checked by the database.
class TripDetailScreen extends ConsumerWidget {
  const TripDetailScreen({super.key, required this.tripId});
  final String tripId;

  static String _stepLabel(BookingStatus next) => switch (next) {
        BookingStatus.driverAccepted => 'Accept trip',
        BookingStatus.driverEnRoute => 'Start driving to pickup',
        BookingStatus.driverArrived => 'I have arrived at pickup',
        BookingStatus.tripStarted => 'Start trip',
        BookingStatus.tripCompleted => 'Complete trip',
        _ => next.label,
      };

  Future<void> _step(BuildContext context, WidgetRef ref, DriverTrip trip, BookingStatus next) async {
    final duty = ref.read(dutyTrackerProvider);
    final needsTracking = next == BookingStatus.driverEnRoute || next == BookingStatus.driverArrived || next == BookingStatus.tripStarted;
    if (needsTracking && !duty.tracking) {
      final start = await confirmAction(
        context,
        title: 'Start duty first?',
        message: 'The customer and the owner follow your location during the trip. Start duty to share it.',
        action: 'Start duty',
      );
      if (start) await ref.read(dutyTrackerProvider.notifier).startDuty();
      if (!context.mounted || !ref.read(dutyTrackerProvider).tracking) return;
    }
    if (next == BookingStatus.tripCompleted &&
        !await confirmAction(context, title: 'Complete this trip?', message: 'Confirm the customer has been dropped at the destination.', action: 'Complete')) {
      return;
    }
    if (!context.mounted) return;
    final ok = await runAction(context, () => ref.read(driverRepositoryProvider).updateTrip(trip.id, next), success: next.label);
    if (ok) {
      ref.invalidate(driverTripsProvider);
      // The server sends positions more often during a trip.
      await ref.read(dutyTrackerProvider.notifier).refresh();
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final trips = ref.watch(driverTripsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Trip')),
      body: AsyncView(
        value: trips,
        onRetry: () => ref.invalidate(driverTripsProvider),
        data: (list) {
          final trip = list.where((t) => t.id == tripId).firstOrNull;
          if (trip == null) {
            return const EmptyState(icon: Icons.search_off, title: 'Trip not found', message: 'It may have been reassigned or cancelled.');
          }
          final theme = Theme.of(context);
          final next = trip.nextStep;
          final goingToPickup = trip.status.index <= BookingStatus.driverArrived.index;
          return ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 32), children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(trip.reference, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
                    StatusChip(trip.status),
                  ]),
                  const Divider(height: 24),
                  InfoRow(icon: Icons.event_rounded, label: 'Pickup time', value: '${Fmt.date(trip.startsAt)} · ${Fmt.time(trip.startsAt)}'),
                  InfoRow(icon: Icons.trip_origin, label: 'Pickup', value: trip.pickup),
                  for (final s in trip.stops) InfoRow(icon: Icons.more_vert, label: 'Stop', value: s),
                  InfoRow(icon: Icons.flag_rounded, label: 'Destination', value: trip.drop),
                  // Every trip ends back at the pickup (the same rule the fare is charged on).
                  InfoRow(
                    icon: Icons.keyboard_return_rounded,
                    label: trip.tripType.driverReturnsAlone ? 'Drive back to' : 'Return with the customer to',
                    value: trip.pickup,
                  ),
                  InfoRow(
                    icon: Icons.person_outline,
                    label: 'Customer',
                    value: '${trip.contactName} · ${trip.passengers} passenger${trip.passengers == 1 ? '' : 's'}${trip.luggage != null ? ' · ${trip.luggage} bags' : ''}',
                    trailing: trip.contactPhone == null
                        ? null
                        : IconButton.filledTonal(tooltip: 'Call customer', onPressed: () => callNumber(context, trip.contactPhone), icon: const Icon(Icons.call)),
                  ),
                  if (trip.contactPhone == null && trip.status == BookingStatus.driverAssigned)
                    Text('The customer\'s phone number appears after you accept.', style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor)),
                  if (trip.vehicleName != null)
                    InfoRow(icon: Icons.directions_car_filled_outlined, label: 'Vehicle', value: '${trip.vehicleName}${trip.registration != null ? ' · ${trip.registration}' : ''}'),
                  if (trip.distanceKm != null) InfoRow(icon: Icons.straighten, label: 'Distance', value: '${trip.distanceKm} km'),
                  InfoRow(icon: Icons.payments_outlined, label: 'Payment', value: trip.paymentStatus.label),
                  if (trip.requirements != null && trip.requirements!.isNotEmpty) InfoRow(icon: Icons.notes_rounded, label: 'Notes', value: trip.requirements!),
                ]),
              ),
            ),
            const SizedBox(height: 12),
            if (trip.status != BookingStatus.tripCompleted)
              OutlinedButton.icon(
                onPressed: () => navigateTo(
                  context,
                  point: goingToPickup ? trip.pickupPoint : trip.dropPoint,
                  address: goingToPickup ? trip.pickup : trip.drop,
                ),
                icon: const Icon(Icons.navigation_rounded),
                label: Text(goingToPickup ? 'Navigate to pickup' : 'Navigate to destination'),
              ),
            if (next != null) ...[
              const SizedBox(height: 12),
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(64)),
                onPressed: () => _step(context, ref, trip, next),
                child: Text(_stepLabel(next), style: const TextStyle(fontSize: 18)),
              ),
            ],
            if (trip.status == BookingStatus.driverAssigned) ...[
              const SizedBox(height: 8),
              TextButton(
                style: TextButton.styleFrom(foregroundColor: KalaiColors.danger),
                onPressed: () async {
                  final reason = await askReason(context, title: 'Decline this trip?', action: 'Decline');
                  if (reason == null || !context.mounted) return;
                  final ok = await runAction(context, () => ref.read(driverRepositoryProvider).declineTrip(trip.id, reason), success: 'Trip declined');
                  if (ok) {
                    ref.invalidate(driverTripsProvider);
                    if (context.mounted) Navigator.of(context).pop();
                  }
                },
                child: const Text('Decline trip'),
              ),
            ],
            if (trip.status != BookingStatus.tripCompleted && trip.status != BookingStatus.driverAssigned) ...[
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: () async {
                  final message = await askReason(context, title: 'Report a problem', hint: 'What happened? (breakdown, delay, customer not found…)', action: 'Send');
                  if (message == null || !context.mounted) return;
                  await runAction(context, () => ref.read(driverRepositoryProvider).reportIssue(trip.id, message), success: 'Sent to Kalai Travels');
                },
                icon: const Icon(Icons.report_problem_outlined),
                label: const Text('Report a problem'),
              ),
            ],
          ]);
        },
      ),
    );
  }
}
