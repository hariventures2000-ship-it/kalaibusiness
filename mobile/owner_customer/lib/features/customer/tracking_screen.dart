import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import '../common/map_view.dart';
import 'customer_providers.dart';

/// Live vehicle position for the customer's own trip, as `trip_tracking` allows:
/// from a set time before pickup until the trip ends, and never an old position shown as live.
/// The customer never receives the driver's location history.
class TrackingScreen extends ConsumerWidget {
  const TrackingScreen({super.key, required this.bookingId});
  final String bookingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tracking = ref.watch(customerTrackingProvider(bookingId));
    final details = ref.watch(bookingDetailsProvider(bookingId)).value;
    return Scaffold(
      appBar: AppBar(title: Text(details?.booking.reference ?? 'Track vehicle')),
      body: AsyncView(
        value: tracking,
        onRetry: () => ref.invalidate(customerTrackingProvider(bookingId)),
        data: (t) => _TrackingBody(tracking: t, contact: details?.contact),
      ),
    );
  }
}

class _TrackingBody extends StatelessWidget {
  const _TrackingBody({required this.tracking, this.contact});
  final TripTracking tracking;
  final BookingContact? contact;

  @override
  Widget build(BuildContext context) {
    final t = tracking;
    final location = t.visible ? t.location : null;
    final pins = <MapPin>[
      if (t.pickupPoint != null) MapPin(point: t.pickupPoint!, kind: MapPinKind.pickup, label: 'Pickup'),
      if (t.dropPoint != null) MapPin(point: t.dropPoint!, kind: MapPinKind.drop, label: 'Drop'),
      if (location != null)
        MapPin(point: (location.lat, location.lng), kind: MapPinKind.vehicle, label: contact?.registration ?? 'Vehicle', stale: !t.isFresh),
    ];
    return Stack(
      children: [
        Positioned.fill(child: KalaiMap(pins: pins)),
        Positioned(
          left: 12,
          right: 12,
          bottom: 12,
          child: SafeArea(child: _InfoPanel(tracking: t, contact: contact)),
        ),
      ],
    );
  }
}

class _InfoPanel extends StatelessWidget {
  const _InfoPanel({required this.tracking, this.contact});
  final TripTracking tracking;
  final BookingContact? contact;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final t = tracking;
    final location = t.location;

    final String headline;
    final String detail;
    if (t.ended) {
      headline = 'Trip ${t.status.label.toLowerCase()}';
      detail = 'Live tracking has ended for this trip.';
    } else if (!t.visible) {
      headline = 'Tracking opens soon';
      detail = t.visibleFrom == null
          ? 'You can follow the vehicle once the driver is on the way.'
          : 'You can follow the vehicle from ${Fmt.time(t.visibleFrom)} on ${Fmt.date(t.visibleFrom)}, once the driver is on the way.';
    } else if (location == null) {
      headline = t.status.label;
      detail = 'Waiting for the driver\'s location. This updates automatically.';
    } else {
      headline = t.status.label;
      final near = t.distanceToPickupM != null ? ' · ${Fmt.distance(t.distanceToPickupM)} from pickup' : '';
      detail = t.isFresh ? 'Updated ${Fmt.ago(location.at)}$near' : 'Last known position, ${Fmt.ago(location.at)}$near';
    }

    return Card(
      elevation: 6,
      shadowColor: Colors.black26,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              if (t.visible && location != null && t.isFresh) ...[const _LiveDot(), const SizedBox(width: 8)],
              Expanded(child: Text(headline, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
              StatusChip(t.status),
            ]),
            const SizedBox(height: 4),
            Text(detail, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor)),
            if (contact != null && (contact!.hasDriver || contact!.registration != null)) ...[
              const Divider(height: 24),
              Row(children: [
                CircleAvatar(child: Text((contact!.driverName ?? 'K').substring(0, 1).toUpperCase())),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(contact!.driverName ?? 'Driver', style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text([contact!.vehicleName, contact!.registration].whereType<String>().join(' · '), style: theme.textTheme.bodySmall),
                  ]),
                ),
                if (contact!.driverPhone != null)
                  IconButton.filled(tooltip: 'Call driver', onPressed: () => callNumber(context, contact!.driverPhone), icon: const Icon(Icons.call_rounded)),
              ]),
            ],
            const Divider(height: 24),
            InfoRow(icon: Icons.trip_origin, label: 'Pickup', value: t.pickup),
            InfoRow(icon: Icons.flag_rounded, label: 'Destination', value: t.drop),
          ],
        ),
      ),
    );
  }
}

class _LiveDot extends StatefulWidget {
  const _LiveDot();

  @override
  State<_LiveDot> createState() => _LiveDotState();
}

class _LiveDotState extends State<_LiveDot> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 1))..repeat(reverse: true);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Live',
      child: FadeTransition(
        opacity: Tween(begin: 0.35, end: 1.0).animate(_c),
        child: const Icon(Icons.circle, size: 12, color: KalaiColors.success),
      ),
    );
  }
}
